"use server";

import { put } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/actions/auth-guard";
import { getReseller } from "@/lib/reseller";
import { generateImage, generateVideo } from "@/lib/ai/gemini";

const sellerAssetPrefix = "seller_commercial_asset_";
async function mediaOwnerId() {
  try { await requireAdmin("marketing", "write"); return null; }
  catch (adminError) { const reseller = await getReseller(); if (reseller) return reseller.id; throw adminError; }
}
async function saveSellerAsset(consultantId: string, asset: { title: string; url: string; kind: "image" | "video" }) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await prisma.setting.create({ data: { key: `${sellerAssetPrefix}${consultantId}_${Date.now()}_${id}`, value: JSON.stringify({ ...asset, id, createdAt }) } });
}

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "").replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "").slice(0, max) : "";
}

async function productContext(query: string) {
  if (!query) return "";
  const products = await prisma.product.findMany({
    where: { stock: { gt: 0 }, OR: [{ name: { contains: query, mode: "insensitive" } }, { category: { contains: query, mode: "insensitive" } }, { family: { contains: query, mode: "insensitive" } }] },
    select: { name: true, category: true, family: true, shortDescription: true }, take: 5,
  });
  return products.length ? `Références catalogue vérifiées : ${products.map((p) => [p.name, p.category, p.family, p.shortDescription].filter(Boolean).join(" — ")).join("; ")}.` : `Recherche catalogue : ${query}. Aucune référence exacte en stock n'a été trouvée.`;
}

export async function generateCommercialVisual(input: { kind: "image" | "video"; prompt: string; product: string; aspectRatio: "1:1" | "9:16" | "16:9"; duration?: number }): Promise<{ ok: true; asset: { title: string; url: string; kind: "image" | "video" } } | { ok: false; error: string }> {
  try {
    const consultantId = await mediaOwnerId();
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Le stockage des médias n’est pas configuré. Ajoutez BLOB_READ_WRITE_TOKEN dans les variables Vercel.");
    const prompt = clean(input.prompt, 1200);
    if (prompt.length < 12) throw new Error("Décrivez le visuel en au moins 12 caractères.");
    const product = clean(input.product, 120);
    const context = await productContext(product);
    const ratio = input.aspectRatio === "16:9" ? "16:9" : input.aspectRatio === "1:1" ? "1:1" : "9:16";
    const brief = `Créer un visuel publicitaire original pour JAMAAL, boutique sénégalaise de parfums et cosmétiques. Description : ${prompt}. ${context} Style soigné, lumière élégante, composition lisible et adaptée au canal social. Ne pas inventer de texte, de marque ni d'emballage exact ; si le produit réel est montré, le rendu est une illustration conceptuelle et doit être vérifié avant publication.`;
    const generated = input.kind === "image"
      ? await generateImage(`${brief} Format ${ratio}.`)
      : await generateVideo(`${brief} Format ${ratio}, plan fluide, mouvement sobre, sans texte incrusté.`, { aspectRatio: ratio === "16:9" ? "16:9" : "9:16", duration: input.duration });
    const extension = input.kind === "image" ? (generated.mimeType.includes("webp") ? "webp" : "png") : "mp4";
    const title = `${input.kind === "image" ? "Visuel" : "Vidéo"} IA — ${product || prompt.slice(0, 55)}`.slice(0, 120);
    const mediaBuffer = new Uint8Array(generated.data).buffer as ArrayBuffer;
    const blob = await put(`kit-marketing/ia-${Date.now()}.${extension}`, new Blob([mediaBuffer], { type: generated.mimeType }), { access: "public", addRandomSuffix: true, contentType: generated.mimeType });
    if (consultantId) await saveSellerAsset(consultantId, { title, url: blob.url, kind: input.kind });
    else await prisma.marketingAsset.create({ data: { title, fileUrl: blob.url, category: input.kind === "image" ? "Visuel IA" : "Vidéo IA", caption: prompt.slice(0, 1000) } });
    return { ok: true, asset: { title, url: blob.url, kind: input.kind } };
  } catch (cause) {
    console.error("[commercial-media] generation failed", cause);
    const message = cause instanceof Error ? cause.message : "Erreur inconnue";
    const safe = /^(Non authentifié|Réservé à l'équipe JAMAAL|Réservé aux administrateurs|Réservé aux vendeurs connectés|Votre compte n'est pas encore rattaché|Session invalide : reconnectez-vous\.|Compte suspendu : contactez l'administrateur\.|Vos droits ont changé : reconnectez-vous\.|Accès refusé : votre profil n'autorise pas cette opération\.|Le stockage des médias n’est pas configuré|Génération d'images indisponible|Génération vidéo indisponible|Décrivez le visuel|Image non générée|Génération vidéo refusée)/.test(message);
    return { ok: false, error: safe ? message.slice(0, 500) : "La génération a échoué côté serveur. Vérifiez les droits administrateur, le connecteur Gemini, le stockage Blob et les journaux Vercel." };
  }
}

/** Enregistre dans le kit marketing une image ou vidéo déjà envoyée directement depuis le navigateur. */
export async function registerCommercialUpload(input: { url: string; filename: string; kind: "image" | "video" }): Promise<{ title: string; url: string; kind: "image" | "video" }> {
  const consultantId = await mediaOwnerId();
  const url = typeof input.url === "string" ? input.url.trim().slice(0, 1000) : "";
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("Adresse du fichier téléversé invalide."); }
  const validPath = consultantId ? parsed.pathname.startsWith("/boutiques/") : parsed.pathname.startsWith("/kit-marketing/");
  if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".public.blob.vercel-storage.com") || !validPath) throw new Error("Le fichier ne vient pas de votre espace de téléversement.");
  const filename = clean(input.filename, 100);
  const kind = input.kind === "video" ? "video" : "image";
  const path = decodeURIComponent(parsed.pathname).toLowerCase();
  if (kind === "video" ? !/\.(mp4|mov|webm)$/.test(path) : !/\.(jpe?g|png|webp|avif)$/.test(path)) throw new Error("Le format du fichier ne correspond pas au type sélectionné.");
  const title = `${kind === "image" ? "Image" : "Vidéo"} importée — ${filename || "support commercial"}`.slice(0, 120);
  if (consultantId) {
    await saveSellerAsset(consultantId, { title, url, kind });
  }
  else await prisma.marketingAsset.create({ data: { title, fileUrl: url, category: kind === "image" ? "Image importée" : "Vidéo importée", caption: "Fichier téléversé depuis le studio commercial." } });
  return { title, url, kind };
}
