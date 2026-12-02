/**
 * Mapping centralisé des 10 modèles officiels Meta (approuvés dans KwingoChat, langue "fr")
 * pour tous les envois automatiques JAMAAL hors fenêtre de 24 h.
 */
import type { WhatsAppKind } from "./index";

export const META_AUTO_TEMPLATES = {
  SUIVI_COMMANDE: "jamaal_suivi_commande",
  PAIEMENT_ECHEANCE: "jamaal_paiement_echeance",
  AVOIR_CLIENT: "jamaal_avoir_client",
  CARTE_CADEAU: "jamaal_carte_cadeau",
  ALERTE_CONSULTANT: "jamaal_alerte_consultant",
  ALERTE_EQUIPE: "jamaal_alerte_equipe",
  RELANCE_CLIENT: "jamaal_relance_client",
  ANNIVERSAIRE: "jamaal_anniversaire",
  DEMANDE_AVIS: "jamaal_demande_avis",
  KIT_MATIN: "jamaal_kit_matin",
} as const;

/** Bascule automatiquement un modèle jamaal_* français vers son équivalent anglais jamaal_*_en pour les numéros gambiens (+220). */
export function localizeAutoTemplate(
  templateName: string,
  templateLanguage: string,
  recipientPhone: string,
): { templateName: string; templateLanguage: string } {
  const digits = recipientPhone.replace(/\D/g, "");
  const isGambian = digits.startsWith("220") && digits.length >= 10;
  if (
    isGambian &&
    templateName.startsWith("jamaal_") &&
    !templateName.endsWith("_en") &&
    templateLanguage.toLowerCase().startsWith("fr")
  ) {
    return { templateName: `${templateName}_en`, templateLanguage: "en" };
  }
  return { templateName, templateLanguage };
}

export type AutoTemplateBinding = {
  template: string;
  templateLanguage: string;
  templateVars: string[];
};

const SITE_FALLBACK = "https://www.jamaal.sn";

/** Nettoie une variable pour Meta (pas de sauts de ligne, tabulations ni 4+ espaces consécutifs). */
export function cleanTemplateVar(raw: string | number | null | undefined, maxLen = 280, fallback = "—"): string {
  const s = String(raw ?? "")
    .replace(/[\r\n\t]+/g, " · ")
    .replace(/ {4,}/g, "   ")
    .replace(/\s+·\s+·\s+/g, " · ")
    .trim();
  return (s || fallback).slice(0, maxLen);
}

function extractFirstUrl(text: string, ctaUrl?: string | null, fallback = SITE_FALLBACK): string {
  if (ctaUrl && /^https?:\/\//i.test(ctaUrl)) return ctaUrl.trim();
  const m = text.match(/https?:\/\/[^\s)]+/i);
  return m ? m[0].replace(/[.,;!?]+$/, "") : fallback;
}

function extractOrderRef(text: string): string {
  const m = text.match(/n°\s*([A-Z0-9-]{4,16})/i) || text.match(/commande\s+([A-Z0-9-]{6,16})/i);
  return m ? m[1].toUpperCase() : "JAMAAL";
}

function extractAmount(text: string): string {
  const m = text.match(/(\d[\d\s\u00A0\u202F]*\s*(?:FCFA|F\b|GMD|D))/i);
  return m ? cleanTemplateVar(m[1], 40) : "voir détail";
}

function extractFirstName(recipientName?: string | null, text?: string): string {
  const clean = (recipientName ?? "").trim();
  if (clean && !clean.startsWith("+")) return clean.split(/\s+/)[0] || "Client";
  if (text) {
    const m = text.match(/(?:Bonjour|Merci|Joyeux anniversaire)\s+([A-ZÀ-ÿa-z][A-Za-zÀ-ÿ'-]{1,24})/i);
    if (m && !/^(pour|votre|la|le|les|un|une)$/i.test(m[1])) return m[1];
  }
  return "Client";
}

function stripUrlsAndStop(text: string): string {
  return text
    .replace(/https?:\/\/[^\s)]+/gi, "")
    .replace(/\(?\s*Répondez\s+STOP[^)]*\)?\.?/gi, "")
    .replace(/\(?\s*Répondez\s+«\s*stop kit\s*»[^)]*\)?\.?/gi, "")
    .trim();
}

/**
 * Résout automatiquement le modèle Meta officiel et ses variables {{1}}..{{n}}
 * pour tout message automatique JAMAAL qui n'a pas fourni de template explicite.
 */
export function resolveAutoTemplate(opts: {
  kind: WhatsAppKind;
  text: string;
  recipientName?: string | null;
  cta?: { label: string; url: string } | null;
}): AutoTemplateBinding | null {
  const { kind, text, recipientName, cta } = opts;

  // Les réponses bot / conseiller dans la fenêtre 24h et les campagnes explicites gèrent leur propre mode
  if (kind === "bot" || kind === "conseiller" || kind === "campagne") {
    return null;
  }

  const firstName = extractFirstName(recipientName, text);
  const url = extractFirstUrl(text, cta?.url);
  const summary = cleanTemplateVar(stripUrlsAndStop(text), 320, "Notification JAMAAL Luxury");

  if (kind === "team" || kind === "resume") {
    const today = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Africa/Dakar" });
    const title = kind === "resume" ? `Résumé du ${today}` : `Alerte du ${today}`;
    return {
      template: META_AUTO_TEMPLATES.ALERTE_EQUIPE,
      templateLanguage: "fr",
      templateVars: [title, summary, `${SITE_FALLBACK}/admin`],
    };
  }

  if (kind === "reseller" || kind === "livreur") {
    const lines = stripUrlsAndStop(text)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const headline = cleanTemplateVar(lines[0] ?? summary, 160);
    const details = cleanTemplateVar(lines.slice(1).join(" · ") || "Consultez votre espace pour le détail complet", 260);
    return {
      template: META_AUTO_TEMPLATES.ALERTE_CONSULTANT,
      templateLanguage: "fr",
      templateVars: [firstName, headline, details, extractFirstUrl(text, cta?.url, `${SITE_FALLBACK}/admin`)],
    };
  }

  if (kind === "kit") {
    const prodMatch = text.match(/Produit du jour\s*:\s*\*?([^*\n.]+)\*?/i);
    const product = cleanTemplateVar(prodMatch?.[1] ?? "Sélection du jour JAMAAL Luxury", 120);
    return {
      template: META_AUTO_TEMPLATES.KIT_MATIN,
      templateLanguage: "fr",
      templateVars: [firstName, product, extractFirstUrl(text, cta?.url, `${SITE_FALLBACK}/admin/kit-marketing`)],
    };
  }

  if (kind === "avis") {
    const prodMatch = text.match(/reçu\s+\*?([^*\n:]+?)\*?\s+il y a/i);
    const product = cleanTemplateVar(prodMatch?.[1] ?? "vos produits JAMAAL Luxury", 120);
    return {
      template: META_AUTO_TEMPLATES.DEMANDE_AVIS,
      templateLanguage: "fr",
      templateVars: [firstName, product, url],
    };
  }

  if (kind === "relance") {
    if (/anniversaire/i.test(text)) {
      const codeMatch = text.match(/code\s+\*?([A-Z0-9-]{4,24})\*?/i);
      const code = cleanTemplateVar(codeMatch?.[1] ?? "JAMAAL10", 30);
      return {
        template: META_AUTO_TEMPLATES.ANNIVERSAIRE,
        templateLanguage: "fr",
        templateVars: [firstName, code, "15", extractFirstUrl(text, cta?.url, `${SITE_FALLBACK}/collections`)],
      };
    }
    return {
      template: META_AUTO_TEMPLATES.RELANCE_CLIENT,
      templateLanguage: "fr",
      templateVars: [firstName, summary, extractFirstUrl(text, cta?.url, `${SITE_FALLBACK}/collections`), "L'équipe JAMAAL Luxury"],
    };
  }

  if (kind === "suivi") {
    const orderRef = extractOrderRef(text);
    const isPayment = /paiement|échéance|echeance|acompte|payer|wave|orange money/i.test(text);
    if (isPayment) {
      return {
        template: META_AUTO_TEMPLATES.PAIEMENT_ECHEANCE,
        templateLanguage: "fr",
        templateVars: [firstName, orderRef, extractAmount(text), summary, url],
      };
    }
    return {
      template: META_AUTO_TEMPLATES.SUIVI_COMMANDE,
      templateLanguage: "fr",
      templateVars: [firstName, orderRef, summary, url],
    };
  }

  // kind === "client" ou "test"
  return {
    template: META_AUTO_TEMPLATES.SUIVI_COMMANDE,
    templateLanguage: "fr",
    templateVars: [firstName, extractOrderRef(text), summary, url],
  };
}

export interface MetaApprovedTemplate {
  id: string;
  title: string;
  templateName: string;
  language: string;
  category: string;
  text: string;
  rawBody?: string;
  isMetaApproved: true;
  paramCount?: number;
  exampleParams?: string[];
}

/**
 * Formate le corps d'un modèle Meta en remplaçant {{1}} par {prenom}
 * et {{2}}, {{3}}... par leurs valeurs d'exemple Meta pour un aperçu lisible.
 */
export function formatMetaTemplateBody(rawBody: string, examples: string[]): string {
  return rawBody
    .replace(/\{\{(\d+)\}\}/g, (_match, idxStr) => {
      const idx = Number(idxStr) - 1;
      if (idx === 0) return "{prenom}";
      return (examples[idx] ?? "").trim() || `Info ${idx + 1}`;
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

type RawMetaComponent = {
  type?: string;
  text?: string;
  example?: { body_text?: string[][] | string[] };
};

type RawKwingoTemplate = {
  id?: string;
  name?: string;
  template_name?: string;
  templateName?: string;
  language?: string | { code?: string };
  category?: string;
  status?: string;
  body_text?: string;
  body?: string;
  content?: string;
  text?: string;
  header_text?: string;
  components?: RawMetaComponent[] | string;
  example_params?: string[];
  examples?: string[];
};

/**
 * Extrait et normalise les modèles Meta APPROVED depuis la réponse JSON de KwingoChat
 * (tolérant aux formats `{ data: [...] }`, `{ data: { templates: [...] } }`, `{ templates: [...] }` ou `[...]`).
 */
export function parseKwingoTemplatesPayload(json: unknown): {
  templates: MetaApprovedTemplate[];
  rawCount: number;
} {
  let list: unknown[] = [];
  if (Array.isArray(json)) {
    list = json;
  } else if (json && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    if (Array.isArray(obj.data)) {
      list = obj.data;
    } else if (Array.isArray(obj.templates)) {
      list = obj.templates;
    } else if (obj.data && typeof obj.data === "object") {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.templates)) list = inner.templates;
      else if (Array.isArray(inner.data)) list = inner.data;
    }
  }

  const results: MetaApprovedTemplate[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const t = item as RawKwingoTemplate;
    const name = (t.name ?? t.template_name ?? t.templateName ?? "").trim();
    if (!name) continue;
    if (t.status && t.status.trim().toUpperCase() !== "APPROVED") continue;

    let components: RawMetaComponent[] | null = null;
    if (Array.isArray(t.components)) {
      components = t.components;
    } else if (typeof t.components === "string" && t.components.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(t.components);
        if (Array.isArray(parsed)) components = parsed as RawMetaComponent[];
      } catch {
        components = null;
      }
    }

    const bodyText = (t.body_text ?? t.body ?? t.content ?? t.text ?? "").trim();
    if (!components && !bodyText && !t.category) continue;

    const rawLang =
      typeof t.language === "string"
        ? t.language
        : t.language && typeof t.language === "object"
          ? t.language.code
          : undefined;
    const language = (rawLang ?? "").trim() || "fr";

    const key = `${name}:${language}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const bodyComp = components?.find((c) => (c.type ?? "").toUpperCase() === "BODY") ?? null;
    const rawBody = bodyText || bodyComp?.text || `Bonjour {{1}}, message de JAMAAL Luxury.`;

    const rawExamples = bodyComp?.example?.body_text;
    const examples = Array.isArray(rawExamples)
      ? (Array.isArray(rawExamples[0]) ? rawExamples[0] : rawExamples).map((v) => String(v).trim())
      : Array.isArray(t.example_params)
        ? t.example_params.map((v) => String(v).trim())
        : Array.isArray(t.examples)
          ? t.examples.map((v) => String(v).trim())
          : [];

    const matches = rawBody.match(/\{\{\d+\}\}/g) ?? [];
    const category = (t.category ?? "").trim().toUpperCase() || "UTILITY";

    results.push({
      id: `meta:${name}:${language}`,
      title: `${name} · ${category} (${language})`,
      templateName: name,
      language,
      category,
      text: formatMetaTemplateBody(rawBody, examples),
      rawBody,
      isMetaApproved: true,
      paramCount: matches.length,
      exampleParams: examples,
    });
  }

  return { templates: results, rawCount: list.length };
}

/**
 * Résout le modèle Meta à envoyer hors fenêtre 24 h (pur, testé).
 * - Préfère toujours une correspondance exacte dans les modèles approuvés synchronisés.
 * - Ne remplace JAMAIS un modèle explicitement demandé (ex. `jamaal_suivi_commande`) par un autre
 *   modèle sans rapport ni par `hello_world` (en_US) si la synchro est vide/indisponible.
 */
export function resolveKwingoTemplateSelection(opts: {
  requestedName?: string;
  requestedLanguage?: string;
  isWindowOpen: boolean;
  approvedList: MetaApprovedTemplate[];
}): {
  wantsTemplate: boolean;
  templateName?: string;
  language: string;
  matchedTemplate: MetaApprovedTemplate | null;
} {
  const reqName = opts.requestedName?.trim();
  const reqLang = opts.requestedLanguage?.trim() || "fr";

  if (reqName) {
    const exactMatch =
      opts.approvedList.find(
        (t) =>
          t.templateName.toLowerCase() === reqName.toLowerCase() &&
          t.language.toLowerCase() === reqLang.toLowerCase(),
      ) ?? opts.approvedList.find((t) => t.templateName.toLowerCase() === reqName.toLowerCase());

    if (exactMatch) {
      return {
        wantsTemplate: true,
        templateName: exactMatch.templateName,
        language: exactMatch.language,
        matchedTemplate: exactMatch,
      };
    }

    if (opts.approvedList.length > 0 && opts.isWindowOpen) {
      // Modèle absent de la liste approuvée mais fenêtre 24 h ouverte : envoi en texte libre.
      return {
        wantsTemplate: false,
        templateName: reqName,
        language: reqLang,
        matchedTemplate: null,
      };
    }

    // Fenêtre fermée ou synchro vide : envoyer tel quel le modèle demandé (et remonter la vraie erreur Meta si non approuvé).
    return {
      wantsTemplate: true,
      templateName: reqName,
      language: reqLang,
      matchedTemplate: null,
    };
  }

  // Aucun modèle demandé (ex. repli après rejet « fenêtre 24 h fermée ») : choisir un vrai modèle français approuvé.
  const realApproved = opts.approvedList.filter((t) => t.templateName.toLowerCase() !== "hello_world");
  const fallbackMeta = realApproved.find((t) => t.language.toLowerCase().startsWith("fr")) ?? realApproved[0] ?? null;
  if (fallbackMeta) {
    return {
      wantsTemplate: true,
      templateName: fallbackMeta.templateName,
      language: fallbackMeta.language,
      matchedTemplate: fallbackMeta,
    };
  }

  return {
    wantsTemplate: false,
    templateName: undefined,
    language: reqLang,
    matchedTemplate: null,
  };
}
