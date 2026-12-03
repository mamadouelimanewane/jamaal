import { headers } from "next/headers";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { readMedia, visionConfigured } from "@/lib/ai/gemini";
import { prisma } from "@/lib/prisma";

/**
 * Message vocal à la conseillère du site : l'audio est transcrit (français, wolof, mélange) puis
 * envoyé comme un message écrit. L'audio n'est pas conservé.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 3_000_000;

/** Vocabulaire de la boutique (noms courts des produits), gardé une heure en mémoire. */
let vocab: { at: number; text: string } | null = null;
async function shopVocabulary(): Promise<string> {
  if (vocab && Date.now() - vocab.at < 3_600_000) return vocab.text;
  const rows = await prisma.product.findMany({ select: { name: true }, take: 600 }).catch(() => []);
  const names = new Set<string>();
  for (const r of rows) {
    // « Abyss Parfum homme » → « Abyss » ; « Gel douche à l'Aloe Vera » reste tel quel.
    const short = r.name.replace(/\s+(parfum|eau de parfum|extrait)\b.*$/i, "").trim();
    if (short.length >= 3 && short.length <= 40) names.add(short);
  }
  vocab = { at: Date.now(), text: ["JAMAAL", "Jamila", "Chogan", "Olfazeta", ...names].join(", ") };
  return vocab.text;
}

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
    const text = await readMedia({ data: new Uint8Array(await file.arrayBuffer()), mimeType }, "audio", await shopVocabulary());
    if (!text.trim()) return Response.json({ ok: false, error: "Je n'ai pas bien entendu : pouvez-vous répéter ou écrire ?" });
    return Response.json({ ok: true, text });
  } catch (e) {
    console.error("[assistant boutique] vocal", e);
    return Response.json({ ok: false, error: "Je n'ai pas pu écouter ce vocal : réessayez ou écrivez votre message." });
  }
}
