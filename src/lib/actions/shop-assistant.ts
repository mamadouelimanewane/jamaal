"use server";

import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { REF_COOKIE } from "@/lib/ref";
import { shopWhatsAppLink } from "@/lib/shop/consultant-shop";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { geminiConfigured, GeminiError } from "@/lib/ai/gemini";
import { runChat, type ChatMessage } from "@/lib/ai/assistant";
import { runShopTool, SHOP_WEB_TOOLS, shopSystemPrompt } from "@/lib/ai/shop-assistant";
import { changeCart, cleanCart, runShopCartTool, withDisplayPrices, type ShopCartContext } from "@/lib/ai/shop-cart";
import { getRateFor } from "@/lib/fx";
import { priceFormatter } from "@/lib/currency";
import type { AssistantCartAction, AssistantOrderInfo } from "@/lib/assistant-client";

export type ShopAssistantResult = { ok: true; text: string; cartActions?: AssistantCartAction[]; order?: AssistantOrderInfo } | { ok: false; error: string };

const CART_TOOLS = new Set(["ajouter_au_panier", "modifier_panier", "voir_panier", "passer_commande"]);

/** Panier lisible par l'assistant, ajouté au dernier message du client (jamais renvoyé au navigateur). */
function withCart(history: ChatMessage[], ctx: ShopCartContext): ChatMessage[] {
  const lines = ctx.cart.length
    ? ctx.cart.map((l) => `- ${l.quantity} × ${l.name ?? "produit"} (${l.volumeLabel}) [produitId ${l.productId}]`).join("\n")
    : "(vide)";
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return history;
  return [...history.slice(0, -1), { ...last, text: `${last.text}\n\n[Panier actuel]\n${lines}\n[/Panier]` }];
}

/** Revendeur dont le visiteur consulte la boutique (/c/<slug>), sinon celui de son lien de parrainage (cookie). */
async function refConsultant(shopSlug?: string): Promise<{ id: string; name: string; city: string; whatsapp: string; onShop: boolean } | null> {
  const fromShop = shopSlug?.trim().toLowerCase().slice(0, 60);
  const slug = fromShop || (await cookies()).get(REF_COOKIE)?.value?.trim().toLowerCase().slice(0, 60);
  if (!slug || !/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  const c = await prisma.consultant
    .findFirst({ where: { slug, active: true, archivedAt: null }, select: { id: true, name: true, shopName: true, city: true, whatsapp: true } })
    .catch(() => null);
  return c ? { id: c.id, name: c.shopName?.trim() || c.name, city: c.city, whatsapp: c.whatsapp, onShop: !!fromShop } : null;
}

const OFFLINE = "La conseillère virtuelle n'est pas disponible pour le moment : écrivez-nous sur WhatsApp, nous vous répondons vite.";

/** Question d'un visiteur à l'assistant de la boutique (public, limité par adresse IP). */
export async function askShopAssistant(history: ChatMessage[], opts: { cart?: unknown; locale?: string; ref?: string } = {}): Promise<ShopAssistantResult> {
  if (!geminiConfigured()) return { ok: false, error: OFFLINE };
  if (!Array.isArray(history) || !history.length || history.length > 40) return { ok: false, error: "Question vide." };

  const ip = clientIpFromHeaders(await headers());
  const [minute, day] = await Promise.all([
    rateLimit(`shop-assistant:${ip}`, { limit: 12, windowMs: 60_000 }),
    rateLimit(`shop-assistant-day:${ip}`, { limit: 150, windowMs: 86_400_000 }),
  ]);
  if (!minute.ok || !day.ok) {
    return { ok: false, error: `Beaucoup de questions d'affilée : réessayez dans ${(minute.ok ? day : minute).retryAfterSec} s, ou écrivez-nous sur WhatsApp.` };
  }

  try {
    let queue: Promise<unknown> = Promise.resolve();
    const reseller = await refConsultant(opts.ref);
    const locale = ["fr", "it", "ar", "en"].includes(opts.locale ?? "") ? (opts.locale as string) : "fr";
    // Versions anglaise et arabe : montants aussi donnés en GMD / MRU, au taux réglé par l'admin.
    const display = locale === "en" || locale === "ar" ? priceFormatter(locale, await getRateFor(locale)) : null;
    const ctx: ShopCartContext = { cart: cleanCart(opts.cart), consultantId: reseller?.id ?? null, locale: locale === "en" ? "en" : "fr", actions: [], order: null };
    async function execTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
      if (!CART_TOOLS.has(name)) return runShopTool(name, args);
      // Les outils d'un même tour partent en parallèle : ceux du panier passent l'un après l'autre.
      const run = queue.then(async () => (name === "ajouter_au_panier" ? { resultat: await changeCart(ctx, "add", args ?? {}) } : (await runShopCartTool(ctx, name, args)) ?? {}));
      queue = run.catch(() => undefined);
      return run;
    }
    const answer = await runChat({
      system: shopSystemPrompt(new Date(), locale, reseller?.onShop ? { name: reseller.name, city: reseller.city, whatsappUrl: shopWhatsAppLink(reseller.whatsapp, "Bonjour, je viens de votre boutique JAMAAL.") } : null),
      tools: SHOP_WEB_TOOLS,
      exec: async (name, args) => {
        const out = await execTool(name, args);
        return display ? withDisplayPrices(out, display) : out;
      },
      history: withCart(history, ctx),
      thinking: "low",
    });
    return { ok: true, text: answer.text, ...(ctx.actions.length ? { cartActions: ctx.actions } : {}), ...(ctx.order ? { order: ctx.order } : {}) };
  } catch (e) {
    console.error("[assistant boutique]", e);
    const timeout = e instanceof Error && e.name === "TimeoutError";
    // Service d'IA injoignable, clé refusée ou autre panne : on oriente vers WhatsApp.
    // La référence (code HTTP de Gemini) aide au diagnostic sans rien révéler.
    const ref = e instanceof GeminiError ? e.message.match(/Gemini (\d{3})/)?.[1] : null;
    return { ok: false, error: timeout ? "La réponse prend trop de temps, réessayez." : `${OFFLINE}${ref ? ` (réf. G${ref})` : ""}` };
  }
}
