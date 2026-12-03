/**
 * Voix de Jamila : synthèse vocale Gemini (voix féminine chaleureuse, en français), renvoyée en WAV.
 * Si la synthèse n'est pas disponible, le navigateur lit la réponse avec la voix du téléphone.
 */
import { GEMINI_BASE_URL } from "./gemini";

export const TTS_VOICE = process.env.TTS_VOICE?.trim() || "Aoede";
const TTS_MODELS = (process.env.TTS_MODEL?.trim() || "gemini-2.5-flash-preview-tts,gemini-2.5-pro-preview-tts").split(",").map((m) => m.trim()).filter(Boolean);

export function ttsConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.GOOGLE_AI_API_KEY) && env.TTS_DISABLED !== "1";
}

/** En-tête WAV pour du PCM 16 bits mono. */
export function pcmToWav(pcm: Uint8Array, sampleRate = 24_000): Uint8Array {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

/** Texte → voix de Jamila (WAV), ou null si indisponible. */
export async function speak(text: string, lang = "fr"): Promise<Uint8Array | null> {
  const key = process.env.GOOGLE_AI_API_KEY;
  if (!key || !text.trim()) return null;
  const style =
    lang === "en" ? "Say warmly and naturally, as a friendly shop adviser:" : lang === "ar" ? "قولي بصوت دافئ وطبيعي، كمستشارة متجر لطيفة:" : "Dis d'une voix chaleureuse, souriante et naturelle, comme une conseillère de boutique à Dakar :";
  for (const model of TTS_MODELS) {
    try {
      const res = await fetch(`${GEMINI_BASE_URL}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${style}\n${text}` }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: TTS_VOICE } } } },
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) {
        console.warn("[voix] synthèse", model, res.status);
        continue;
      }
      const data = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] };
      const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!part?.data) continue;
      const rate = Number(/rate=(\d+)/.exec(part.mimeType ?? "")?.[1]) || 24_000;
      return pcmToWav(new Uint8Array(Buffer.from(part.data, "base64")), rate);
    } catch (e) {
      console.warn("[voix] synthèse", model, e instanceof Error ? e.message : e);
    }
  }
  return null;
}
