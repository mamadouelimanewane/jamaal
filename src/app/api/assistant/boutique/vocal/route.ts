import { headers } from "next/headers";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { readMedia, visionConfigured } from "@/lib/ai/gemini";

/**
 * Message vocal à la conseillère du site : l'audio est transcrit (français, wolof, mélange) puis
 * envoyé comme un message écrit. L'audio n'est pas conservé.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 3_000_000;

/**
 * Noms propres à bien orthographier. Liste courte volontairement : une longue liste de produits
 * embrouille la transcription (essai : message réduit à un seul nom, deux fois plus lent).
 * Les noms de produits mal entendus sont rattrapés par la recherche du catalogue.
 */
const VOCABULARY = "JAMAAL (nom de la boutique, prononcé « Djamal »), Jamila (la conseillère), Chogan, Olfazeta";

export async function POST(req: Request) {
  if (!visionConfigured()) return Response.json({ ok: false, error: "Le vocal n'est pas disponible pour le moment : écrivez votre message." });
  const ip = clientIpFromHeaders(await headers());
  const [minute, day] = await Promise.all([
    rateLimit(`shop-vocal:${ip}`, { limit: 6, windowMs: 60_000 }),
    rateLimit(`shop-vocal-day:${ip}`, { limit: 60, windowMs: 86_400_000 }),
  ]);
  if (!minute.ok || !day.ok) return Response.json({ ok: false, error: "Beaucoup de vocaux d'affilée : patientez un instant." });

  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob) || file.size < 1000) return Response.json({ ok: false, error: "Vocal vide : parlez un peu plus longtemps." });
  if (file.size > MAX_BYTES) return Response.json({ ok: false, error: "Vocal trop long : une minute au plus." });
  const mimeType = (file.type || "audio/webm").split(";")[0];
  if (!mimeType.startsWith("audio/")) return Response.json({ ok: false, error: "Format audio non pris en charge." });

  try {
    const text = await readMedia({ data: new Uint8Array(await file.arrayBuffer()), mimeType }, "audio", VOCABULARY);
    if (!text.trim()) return Response.json({ ok: false, error: "Je n'ai pas bien entendu : pouvez-vous répéter ou écrire ?" });
    return Response.json({ ok: true, text });
  } catch (e) {
    console.error("[assistant boutique] vocal", e);
    return Response.json({ ok: false, error: "Je n'ai pas pu écouter ce vocal : réessayez ou écrivez votre message." });
  }
}
