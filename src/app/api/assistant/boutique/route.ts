import { askShopAssistant } from "@/lib/actions/shop-assistant";

/**
 * Conseillère du site, appelée en fetch plutôt qu'en action serveur : une adresse fixe continue
 * de répondre après un redéploiement (une page ouverte avant le déploiement gardait un
 * identifiant d'action périmé → « Connexion perdue »).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { history?: unknown; cart?: unknown; locale?: unknown; ref?: unknown } | null;
  try {
    return Response.json(await askShopAssistant(Array.isArray(body?.history) ? body.history : [], { cart: body?.cart, locale: typeof body?.locale === "string" ? body.locale : "fr", ref: typeof body?.ref === "string" ? body.ref : undefined }));
  } catch (e) {
    console.error("[assistant boutique] route", e);
    return Response.json({ ok: false, error: "Une erreur est survenue, réessayez." });
  }
}
