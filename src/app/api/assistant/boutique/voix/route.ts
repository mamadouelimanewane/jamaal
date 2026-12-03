import { headers } from "next/headers";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { speak, ttsConfigured } from "@/lib/ai/tts";

/** Voix de Jamila : lit une réponse de la conseillère (WAV). 204 si indisponible : le navigateur lit alors lui-même. */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!ttsConfigured()) return new Response(null, { status: 204 });
  const ip = clientIpFromHeaders(await headers());
  const [minute, day] = await Promise.all([
    rateLimit(`shop-voix:${ip}`, { limit: 12, windowMs: 60_000 }),
    rateLimit(`shop-voix-day:${ip}`, { limit: 200, windowMs: 86_400_000 }),
  ]);
  if (!minute.ok || !day.ok) return new Response(null, { status: 204 });
  const body = (await req.json().catch(() => null)) as { text?: unknown; lang?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 1200) : "";
  if (!text) return new Response(null, { status: 204 });
  const wav = await speak(text, typeof body?.lang === "string" ? body.lang : "fr");
  if (!wav) return new Response(null, { status: 204 });
  return new Response(Buffer.from(wav), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
}
