import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { WHATSAPP_CONTACTS } from "@/lib/contact";
import { canonicalizePhone, normalizePhone } from "@/lib/phone";
import { sendViaMeta, type RichOptions } from "./meta";
import { sendViaTwilio } from "./twilio";
import { getKwingoConnection, sendViaKwingoConnection } from "./kwingo-bridge";
import { localizeAutoTemplate, resolveAutoTemplate } from "./auto-templates";

/**
 * Envoi de messages WhatsApp (niveau 2). Le prestataire est choisi par WHATSAPP_PROVIDER
 * (« meta » = API Cloud de Meta / 360dialog, « twilio »). Sans configuration, les messages sont
 * SIMULÉS : ils sont enregistrés dans le journal mais rien n'est envoyé.
 */
export type WhatsAppKind = "team" | "reseller" | "test" | "client" | "bot" | "relance" | "avis" | "resume" | "suivi" | "livreur" | "kit" | "campagne" | "conseiller";

export interface SendResult {
  status: "SIMULE" | "ENVOYE" | "ECHEC";
  providerId?: string;
  error?: string;
}

export { normalizePhone };

export function whatsappConfig() {
  const provider = (process.env.WHATSAPP_PROVIDER ?? "").toLowerCase();
  const metaReady = !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  const twilioReady = !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM);
  const active = provider === "meta" ? metaReady : provider === "twilio" ? twilioReady : false;
  return {
    provider: provider || "aucun",
    active,
    template: process.env.WHATSAPP_TEMPLATE_NAME ?? "",
    webhookReady: !!(process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_APP_SECRET),
  };
}

/** Vrai si la passerelle API Cloud KwingoChat est connectée OU si Meta/Twilio direct est configuré. */
export async function isWhatsAppReady(): Promise<boolean> {
  if (whatsappConfig().active) return true;
  const kwingo = await getKwingoConnection().catch(() => null);
  return Boolean(kwingo?.connected);
}

/**
 * Envoie (ou simule) un message et l'enregistre dans le journal. Ne lève jamais d'erreur.
 * Options riches (boutons, bouton lien, image) : rendues par Meta ; avec Twilio, le lien est
 * ajouté au texte. Le numéro est mis au format international (77… → 22177…).
 */
export async function sendWhatsApp(
  opts: {
    to: string;
    text: string;
    kind: WhatsAppKind;
    campaignId?: string;
    templateLanguage?: string;
    recipientName?: string | null;
  } & RichOptions,
): Promise<SendResult> {
  const to = canonicalizePhone(opts.to);
  const body = opts.text.slice(0, 1500);
  const rich: RichOptions = { free: opts.free, template: opts.template, templateVars: opts.templateVars, buttons: opts.buttons, cta: opts.cta, imageUrl: opts.imageUrl };
  let result: SendResult;

  try {
    const cfg = whatsappConfig();
    if (!to || to.length < 8) {
      result = { status: "ECHEC", error: "Numéro invalide" };
    } else {
      // Déterminer automatiquement si la fenêtre de 24 h est ouverte pour ce destinataire
      let windowOpen = opts.free === true;
      if (opts.free === undefined) {
        const recentInbound = await prisma.whatsAppMessage
          .findFirst({
            where: {
              toNumber: to,
              direction: "IN",
              createdAt: { gte: new Date(Date.now() - 86_400_000) },
            },
            select: { id: true },
          })
          .catch(() => null);
        windowOpen = Boolean(recentInbound);
      }

      // Associer automatiquement le modèle Meta officiel correspondant (et ses variables {{1}}..{{n}})
      // lorsqu'aucun modèle explicite n'a été passé et que la fenêtre 24 h est fermée.
      const autoTpl =
        !opts.template
          ? resolveAutoTemplate({
              kind: opts.kind,
              text: body,
              recipientName: opts.recipientName,
              cta: opts.cta,
            })
          : null;

      const effectiveFree = opts.free !== undefined ? opts.free : windowOpen;
      const baseTemplate = opts.template || autoTpl?.template || process.env.WHATSAPP_TEMPLATE_NAME || "jamaal_suivi_commande";
      const baseLanguage = opts.templateLanguage || autoTpl?.templateLanguage || "fr";
      // Pour les campagnes explicites, respecter strictement le modèle choisi ; pour les envois auto jamaal_*, basculer en anglais si numéro gambien (+220)
      const localized = opts.campaignId
        ? { templateName: baseTemplate, templateLanguage: baseLanguage }
        : localizeAutoTemplate(baseTemplate, baseLanguage, to);
      const effectiveTemplate = localized.templateName;
      const effectiveLanguage = localized.templateLanguage;
      const effectiveVars = opts.templateVars?.length ? opts.templateVars : autoTpl?.templateVars;

      // 1. Priorité à la passerelle API Cloud KwingoChat (compte Jamaal Luxury +221 71 180 09 09) si connectée
      const kwingo = await sendViaKwingoConnection({
        to,
        text: opts.cta ? `${body}\n${opts.cta.label} : ${opts.cta.url}` : body,
        free: effectiveFree,
        windowOpen,
        recipientName: opts.recipientName,
        templateName: effectiveTemplate,
        templateLanguage: effectiveLanguage,
        templateVars: effectiveVars,
      });
      if (kwingo) {
        result = kwingo.ok
          ? { status: kwingo.simulated ? "SIMULE" : "ENVOYE", providerId: kwingo.providerId }
          : { status: "ECHEC", error: kwingo.error };
      } else if (cfg.active) {
        result =
          cfg.provider === "meta"
            ? await sendViaMeta(to, body, rich)
            : await sendViaTwilio(to, opts.cta ? `${body}\n${opts.cta.label} : ${opts.cta.url}` : body);
      } else {
        result = { status: "SIMULE" };
      }
    }
  } catch (error) {
    result = { status: "ECHEC", error: error instanceof Error ? error.message.slice(0, 300) : "Erreur inconnue" };
  }

  // Le journal garde le texte tel que lu par le client (boutons et lien compris).
  const logged = [body, opts.buttons?.length ? `[${opts.buttons.join("] [")}]` : "", opts.cta ? `${opts.cta.label} : ${opts.cta.url}` : "", opts.imageUrl ? `[image] ${opts.imageUrl}` : ""].filter(Boolean).join("\n").slice(0, 2000);
  try {
    await prisma.whatsAppMessage.create({
      data: {
        direction: "OUT",
        toNumber: to || opts.to.slice(0, 30),
        kind: opts.kind,
        body: logged,
        status: result.status,
        providerId: result.providerId ?? null,
        error: result.error ?? null,
        campaignId: opts.campaignId ?? null,
      },
    });
    if (to) await touchThread(to);
  } catch (error) {
    console.error("[whatsapp] journal indisponible", error);
  }
  return result;
}

/** Met à jour la conversation de ce numéro (boîte de réception), en excluant le numéro Business émetteur lui-même. */
export async function touchThread(phone: string, opts: { name?: string | null; inbound?: boolean } = {}) {
  if (phone.replace(/\D/g, "").slice(-9) === "711800909") return;
  const now = new Date();
  await prisma.whatsAppThread
    .upsert({
      where: { phone },
      create: { phone, name: opts.name ?? null, lastMessageAt: now },
      update: { lastMessageAt: now, ...(opts.name ? { name: opts.name } : {}) },
    })
    .catch(() => {});
}

/** Programme l'envoi APRÈS la réponse à l'utilisateur : une commande ou un formulaire ne ralentit jamais. */
function later(task: () => Promise<unknown>) {
  try {
    after(task);
  } catch {
    void task().catch(() => {});
  }
}

/**
 * Retourne la liste dédoublonnée des administrateurs actifs ayant un numéro mobile renseigné,
 * en excluant strictement le numéro Business de l'API Cloud (+221 71 180 09 09).
 */
export async function adminWhatsAppRecipients(): Promise<{ phone: string; name: string | null }[]> {
  const businessTails = new Set([
    "711800909",
    ...WHATSAPP_CONTACTS.map((c) => c.number.replace(/\D/g, "").slice(-9)),
  ]);
  const targets = new Map<string, { phone: string; name: string | null }>();

  const admins = await prisma.user
    .findMany({
      where: { role: "ADMIN", active: true, phone: { not: null } },
      select: { phone: true, name: true },
      take: 25,
    })
    .catch(() => []);

  for (const a of admins) {
    if (!a.phone) continue;
    const p = canonicalizePhone(a.phone);
    const tail = p.replace(/\D/g, "").slice(-9);
    if (p.length >= 8 && tail.length >= 7 && !businessTails.has(tail)) {
      targets.set(tail, { phone: p, name: a.name ?? null });
    }
  }

  const envAdmins = (process.env.WHATSAPP_ADMIN_NUMBERS ?? process.env.ADMIN_WHATSAPP_NUMBERS ?? "")
    .split(/[,;\s]+/)
    .map((s) => canonicalizePhone(s))
    .filter((p) => p.length >= 8);
  for (const p of envAdmins) {
    const tail = p.replace(/\D/g, "").slice(-9);
    if (tail.length >= 7 && !businessTails.has(tail) && !targets.has(tail)) {
      targets.set(tail, { phone: p, name: null });
    }
  }

  return Array.from(targets.values());
}

/** Prévient l'équipe (numéros des administrateurs actifs, jamais le numéro Business émetteur +221 71 180 09 09 lui-même). */
export function notifyTeamWhatsApp(text: string) {
  later(async () => {
    const recipients = await adminWhatsAppRecipients();
    for (const r of recipients) {
      await sendWhatsApp({ to: r.phone, recipientName: r.name, text, kind: "team" });
    }
  });
}

/** Prévient un consultant sur son WhatsApp (si son numéro est renseigné). */
export function notifyResellerWhatsApp(consultantId: string, text: string) {
  later(async () => {
    const c = await prisma.consultant.findUnique({ where: { id: consultantId }, select: { whatsapp: true, active: true } });
    if (c?.active && c.whatsapp) await sendWhatsApp({ to: c.whatsapp, text, kind: "reseller" });
  });
}
