"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/actions/auth-guard";
import { generateContent, geminiConfigured } from "@/lib/ai/gemini";

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "community";
export type SocialProspect = {
  id: string;
  platform: SocialPlatform;
  name: string;
  handle: string;
  profileUrl: string;
  city: string;
  niche: string;
  audienceSize: number;
  averageViews: number;
  engagementRate: number;
  notes: string;
  status: "A_ETUDIER" | "A_CONTACTER" | "CONTACTE" | "PARTENAIRE" | "ECARTE";
  score: number;
  scoreReasons: string[];
  updatedAt: string;
};

const prefix = "social_prospect_";
const platforms: SocialPlatform[] = ["instagram", "tiktok", "facebook", "community"];
const statuses: SocialProspect["status"][] = ["A_ETUDIER", "A_CONTACTER", "CONTACTE", "PARTENAIRE", "ECARTE"];
const safeText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[e-mail retiré]").replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[numéro retiré]").slice(0, max) : "");
const safeCount = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0;

function scoreProspect(input: Pick<SocialProspect, "platform" | "city" | "niche" | "audienceSize" | "averageViews" | "engagementRate">) {
  let score = 0;
  const reasons: string[] = [];
  if (/sénégal|senegal|dakar|thiès|thies|saint-louis|kaolack|ziguinchor|touba|diourbel/i.test(input.city)) { score += 20; reasons.push("Zone Sénégal renseignée (+20)"); }
  if (input.niche.trim()) { score += 20; reasons.push("Thématique de contenu renseignée (+20)"); }
  const size = input.audienceSize;
  if (size >= 1_000 && size <= 100_000) { score += 20; reasons.push("Taille d’audience compatible avec un partenariat ciblé (+20)"); }
  else if (size > 100_000) { score += 12; reasons.push("Grande portée potentielle (+12)"); }
  else if (size > 0) { score += 8; reasons.push("Audience de proximité à développer (+8)"); }
  if (input.averageViews > 0 && input.audienceSize > 0) {
    const rate = input.averageViews / input.audienceSize;
    const pts = Math.min(20, Math.round(rate * 30)); score += pts;
    reasons.push(`Vues observées / audience : ${Math.round(rate * 100)} % (+${pts})`);
  }
  if (input.engagementRate > 0) {
    const pts = Math.min(20, Math.round(input.engagementRate * 3)); score += pts;
    reasons.push(`Engagement public saisi : ${input.engagementRate} % (+${pts})`);
  }
  if (input.platform === "community") reasons.push("Communauté : vérifier la pertinence et les règles de publication avant approche");
  return { score: Math.min(score, 100), reasons };
}

function validProfileUrl(platform: SocialPlatform, value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const hostMatches = platform === "instagram" ? host === "instagram.com" : platform === "tiktok" ? host === "tiktok.com" : host === "facebook.com" || host === "fb.com";
    return hostMatches && url.pathname.length > 1;
  } catch { return false; }
}

export async function listSocialProspects(): Promise<SocialProspect[]> {
  await requireAdmin("marketing", "read");
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: prefix } } });
  const candidates = rows.flatMap(({ value }) => {
    try { const candidate = JSON.parse(value) as SocialProspect; return [candidate]; }
    catch { return []; }
  });
  return candidates.sort((a, b) => b.score - a.score || b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSocialVisitSummary(): Promise<{ source: string; visits: number }[]> {
  await requireAdmin("marketing", "read");
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const rows = await prisma.shopEvent.groupBy({ by: ["source"], where: { kind: "visite", source: { in: ["facebook", "instagram", "tiktok", "whatsapp"] }, createdAt: { gte: since } }, _count: { _all: true } });
  return rows.map(({ source, _count }) => ({ source: source ?? "autre", visits: _count._all }));
}

export async function saveSocialProspect(raw: Omit<SocialProspect, "id" | "score" | "scoreReasons" | "updatedAt">): Promise<SocialProspect> {
  await requireAdmin("marketing", "write");
  const platform = platforms.includes(raw.platform) ? raw.platform : "instagram";
  const profileUrl = safeText(raw.profileUrl, 400);
  if (!validProfileUrl(platform, profileUrl)) throw new Error("Collez le lien public du profil ou de la communauté, correspondant au réseau choisi.");
  const metrics = {
    platform,
    city: safeText(raw.city, 80),
    niche: safeText(raw.niche, 120),
    audienceSize: safeCount(raw.audienceSize, 100_000_000),
    averageViews: safeCount(raw.averageViews, 1_000_000_000),
    engagementRate: Math.min(100, Math.max(0, Number.isFinite(raw.engagementRate) ? raw.engagementRate : 0)),
  };
  const scored = scoreProspect(metrics);
  const candidate: SocialProspect = {
    id: crypto.randomUUID(), ...metrics,
    name: safeText(raw.name, 100) || safeText(raw.handle, 100) || new URL(profileUrl).hostname,
    handle: safeText(raw.handle, 100), profileUrl,
    notes: safeText(raw.notes, 800), status: "A_ETUDIER",
    score: scored.score, scoreReasons: scored.reasons, updatedAt: new Date().toISOString(),
  };
  await prisma.setting.create({ data: { key: `${prefix}${candidate.id}`, value: JSON.stringify(candidate) } });
  return candidate;
}

export async function updateSocialProspectStatus(id: string, status: SocialProspect["status"]) {
  await requireAdmin("marketing", "write");
  const safeId = safeText(id, 60);
  if (!/^[\w-]+$/.test(safeId) || !statuses.includes(status)) throw new Error("Statut ou prospect invalide.");
  const key = `${prefix}${safeId}`;
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) throw new Error("Ce prospect n’existe plus.");
  const candidate = JSON.parse(row.value) as SocialProspect;
  const updated = { ...candidate, status, updatedAt: new Date().toISOString() };
  await prisma.setting.update({ where: { key }, data: { value: JSON.stringify(updated) } });
  return updated;
}

export type SocialStrategyChannel = "all" | SocialPlatform | "whatsapp" | "snapchat";
export type SocialStrategy = { summary: string; audience: string; offer: string; contentIdeas: string[]; actions: string[]; kpis: string[]; budgetGuidance: string; source: string; aiUsed: boolean };

export async function proposeSocialStrategy(raw: { channel: SocialStrategyChannel; objective: string; city: string; budget: number }): Promise<SocialStrategy> {
  await requireAdmin("marketing", "read");
  const channels: SocialStrategyChannel[] = ["all", "instagram", "tiktok", "facebook", "whatsapp", "snapchat", "community"];
  const channel = channels.includes(raw.channel) ? raw.channel : "all";
  const objective = safeText(raw.objective, 500);
  const city = safeText(raw.city, 80);
  const budget = safeCount(raw.budget, 50_000_000);
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const candidateWhere = channel === "all" ? { key: { startsWith: prefix } } : { key: { startsWith: prefix }, value: { contains: `"platform":"${channel}"` } };
  const [visits, topProducts, activeResellers, newApplications, candidateRows] = await Promise.all([
    prisma.shopEvent.groupBy({ by: ["source"], where: { kind: "visite", source: { in: ["facebook", "instagram", "tiktok", "whatsapp", "snapchat"] }, createdAt: { gte: since } }, _count: { _all: true } }),
    prisma.orderItem.groupBy({ by: ["productName"], where: { order: { createdAt: { gte: since }, status: { not: "ANNULEE" } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 6 }),
    prisma.consultant.count({ where: { active: true, archivedAt: null } }),
    prisma.consultantApplication.count({ where: { createdAt: { gte: since } } }),
    prisma.setting.findMany({ where: candidateWhere, select: { key: true } }),
  ]);
  const selectedVisits = channel === "all" ? visits : visits.filter((row) => row.source === channel);
  const metrics = {
    reseau: channel,
    zone: city || "Sénégal",
    objectif: objective || "Développer les ventes JAMAAL et les demandes de partenariat",
    budgetFCFA: budget || null,
    visitesBoutiques90j: selectedVisits.map((row) => ({ reseau: row.source, visites: row._count._all })),
    produitsLesPlusCommandes90j: topProducts.map((row) => ({ produit: row.productName, unites: row._sum.quantity ?? 0 })),
    revendeursActifs: activeResellers,
    candidaturesRevendeur90j: newApplications,
    profilsInfluenceursDejaSuivis: candidateRows.length,
  };
  const fallback: SocialStrategy = {
    summary: `Plan de travail ${channel === "all" ? "multicanal" : `pour ${channel}`} en ${city || "au Sénégal"}, à ajuster avec les résultats des premières publications.`,
    audience: "Clients et prospects intéressés par les parfums, les soins et les conseils beauté dans la zone choisie. Ajuster le message d’après les achats observés et les réponses réelles, sans inférer de caractéristiques personnelles.",
    offer: objective || "Mettre en avant une sélection claire de produits disponibles avec les prix et le lien direct vers la boutique JAMAAL.",
    contentIdeas: ["Vidéo courte : une recommandation parfum selon une occasion ou une famille olfactive.", "Carrousel : trois produits, leurs notes principales, prix et disponibilité.", "Témoignage ou démonstration par un revendeur, avec accord préalable."],
    actions: ["Choisir un produit réellement en stock et une offre vérifiée.", "Préparer une création par format adapté au réseau sélectionné et une page d’arrivée traçable.", "Publier, répondre aux commentaires, puis comparer visites et commandes après 7 jours.", "Si le résultat est concluant, proposer aux revendeurs actifs de relayer le contenu."],
    kpis: ["Visites boutique attribuées au réseau", "Ajouts au panier et commandes", "Chiffre d’affaires et panier moyen", "Coût par visite ou commande si campagne payante"],
    budgetGuidance: budget ? `Budget indiqué : ${budget.toLocaleString("fr-FR")} FCFA. Commencer par un test limité, mesurer le coût par commande, puis réallouer selon les résultats.` : "Aucun budget renseigné. Commencer par du contenu organique ; fixer un plafond de test avant toute publicité payante.",
    source: "Indicateurs agrégés JAMAAL — 90 derniers jours", aiUsed: false,
  };
  if (!geminiConfigured()) return fallback;
  try {
    const response = await generateContent({
      system: "Tu es le conseiller commercial et marketing de JAMAAL au Sénégal. À partir des seuls indicateurs agrégés fournis, propose une stratégie testable et réaliste. N'invente aucun chiffre, résultat, fonctionnalité de réseau, accès API ou disponibilité produit. Ne déduis aucune caractéristique personnelle ou sensible. Précise les hypothèses, recommande une validation humaine et n'envoie rien. Réponds en JSON strict : summary, audience, offer, contentIdeas (3 strings), actions (3 à 6 strings), kpis (3 à 5 strings), budgetGuidance. Les conseils doivent couvrir le parcours commercial de la découverte à la commande, et s'adapter au réseau demandé.",
      contents: [{ role: "user", parts: [{ text: JSON.stringify(metrics) }] }],
      temperature: 0.3, maxOutputTokens: 1200, timeoutMs: 18000, thinking: "minimal", json: true,
    });
    const text = response.parts.map((part) => "text" in part ? part.text : "").join("");
    const parsed = JSON.parse(text) as Partial<SocialStrategy>;
    const strings = (value: unknown, max: number, length = 320) => Array.isArray(value) ? value.filter((v): v is string => typeof v === "string").slice(0, max).map((v) => v.slice(0, length)) : [];
    return {
      ...fallback,
      summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 1200) : fallback.summary,
      audience: typeof parsed.audience === "string" ? parsed.audience.slice(0, 500) : fallback.audience,
      offer: typeof parsed.offer === "string" ? parsed.offer.slice(0, 500) : fallback.offer,
      contentIdeas: strings(parsed.contentIdeas, 5),
      actions: strings(parsed.actions, 6),
      kpis: strings(parsed.kpis, 5),
      budgetGuidance: typeof parsed.budgetGuidance === "string" ? parsed.budgetGuidance.slice(0, 500) : fallback.budgetGuidance,
      source: `${fallback.source} + synthèse IA`, aiUsed: true,
    };
  } catch (error) {
    console.warn("[veille-sociale] Conseils IA indisponibles, stratégie de secours utilisée", error instanceof Error ? error.message : "erreur inconnue");
    return fallback;
  }
}
