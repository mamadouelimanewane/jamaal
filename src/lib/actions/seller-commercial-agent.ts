"use server";

import { prisma } from "@/lib/prisma";
import { getReseller } from "@/lib/reseller";
import { generateContent, geminiConfigured } from "@/lib/ai/gemini";
import { draftCommercialMaterial, type CommercialCampaignWorkflow, type CommercialDraftType } from "@/lib/actions/commercial-agent";

const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "").replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "").slice(0, max) : "";

/** Campaign analysis uses only aggregate orders belonging to the authenticated reseller. */
export async function prepareSellerCommercialCampaign(input: { objective: string; city: string; category: string; audience?: string; offer?: string; channel?: string; tone?: string; draftType?: CommercialDraftType; visualStyle?: string }): Promise<CommercialCampaignWorkflow> {
  const me = await getReseller();
  if (!me) throw new Error("Réservé aux vendeurs connectés.");
  const objective = clean(input.objective, 600);
  const city = clean(input.city, 80);
  const category = clean(input.category, 80);
  const audience = clean(input.audience, 240);
  const offer = clean(input.offer, 240);
  const channel = clean(input.channel, 80) || "Facebook, Instagram, TikTok et WhatsApp";
  const tone = clean(input.tone, 80) || "Chaleureux et professionnel";
  const visualStyle = clean(input.visualStyle, 200) || "composition élégante, lumière naturelle et identité chaleureuse";
  const since = new Date(Date.now() - 90 * 86_400_000);
  const orderWhere = { consultantId: me.id, createdAt: { gte: since }, status: { not: "ANNULEE" as const } };
  const [orders, revenue, items, products] = await Promise.all([
    prisma.order.count({ where: orderWhere }),
    prisma.order.aggregate({ where: orderWhere, _sum: { total: true } }),
    prisma.orderItem.groupBy({ by: ["productName"], where: { order: orderWhere }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 6 }),
    prisma.product.findMany({ where: { stock: { gt: 0 }, ...(category ? { OR: [{ name: { contains: category, mode: "insensitive" as const } }, { category: { contains: category, mode: "insensitive" as const } }, { family: { contains: category, mode: "insensitive" as const } }] } : {}) }, select: { name: true, category: true, family: true, publicPrice: true, regularPrice: true, stock: true, shortDescription: true }, orderBy: { stock: "desc" }, take: 12 }),
  ]);
  const soldNames = items.map((row) => row.productName);
  const facts = [
    { label: "Mes commandes sur 90 jours", value: String(orders) },
    { label: "Mon chiffre d’affaires sur 90 jours", value: `${(revenue._sum.total ?? 0).toLocaleString("fr-FR")} FCFA` },
    ...items.map((row) => ({ label: `Produit vendu : ${row.productName}`, value: `${row._sum.quantity ?? 0} unité(s)` })),
    { label: "Produits correspondants disponibles dans le catalogue JAMAAL", value: String(products.length) },
    { label: "Périmètre", value: "Commandes de ce vendeur uniquement · 90 derniers jours" },
  ];
  const analysisBase = {
    title: "Mon diagnostic commercial",
    summary: orders ? `Sur les 90 derniers jours, votre espace compte ${orders} commande(s) pour ${(revenue._sum.total ?? 0).toLocaleString("fr-FR")} FCFA. L’analyse ci-dessous porte uniquement sur votre activité.` : "Vous n’avez pas encore de commande attribuée sur les 90 derniers jours. L’agent peut tout de même vous aider à préparer une campagne à partir du catalogue JAMAAL.",
    recommendations: [
      soldNames.length ? `Commencez par un produit déjà vendu chez vous : ${soldNames.slice(0, 3).join(", ")}.` : "Choisissez une référence disponible dans le catalogue et vérifiez son stock avant de la promouvoir.",
      "Ajoutez votre lien boutique personnel à la publication pour attribuer les visites et les ventes.",
      "Comparez les visites, demandes et commandes après la campagne avant de renouveler l’offre.",
    ],
    facts,
    source: "Commandes attribuées à votre compte et catalogue JAMAAL · 90 jours",
    aiUsed: false,
  };
  let analysis = analysisBase;
  if (geminiConfigured()) {
    try {
      const response = await generateContent({
        system: "Tu es le conseiller commercial personnel d’un vendeur JAMAAL au Sénégal. Utilise uniquement les statistiques agrégées de ses commandes et les produits catalogue fournis. Aucune donnée de client, nom, numéro ou adresse n’est fournie ni à demander. N’invente pas de faits. Sépare observation et conseil. Réponds en JSON strict {summary:string,recommendations:string[]}, en français simple, avec 3 à 5 actions réalisables. Précise que l’analyse concerne ce vendeur et les données JAMAAL disponibles, pas le marché entier.",
        contents: [{ role: "user", parts: [{ text: JSON.stringify({ objectif: objective, zone: city || me.city || "à définir", catégorie: category || "toutes", indicateurs: facts, produitsDisponibles: products.map((p) => ({ nom: p.name, famille: p.family, catégorie: p.category, prix: p.publicPrice ?? p.regularPrice, stock: p.stock })) }) }] }],
        temperature: 0.25, maxOutputTokens: 700, timeoutMs: 18_000, thinking: "minimal", json: true,
      });
      const parsed = JSON.parse(response.parts.map((part) => "text" in part ? part.text : "").join("")) as { summary?: unknown; recommendations?: unknown };
      analysis = { ...analysisBase, summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 1400) : analysisBase.summary, recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 5).map((x) => x.slice(0, 360)) : analysisBase.recommendations, aiUsed: true, source: `${analysisBase.source} + synthèse IA` };
    } catch (error) {
      console.warn("[seller-commercial] Synthèse IA indisponible", error instanceof Error ? error.message : "erreur inconnue");
    }
  }
  const mission = [objective, audience && `Audience visée : ${audience}`, offer && `Offre : ${offer}`].filter(Boolean).join("\n");
  const draft = await draftCommercialMaterial({ type: input.draftType ?? "social_post", objective: [mission, city && `Zone : ${city}`, category && `Catégorie : ${category}`, `Diagnostic vendeur : ${analysis.summary}`, `Conseils : ${analysis.recommendations.join(" ; ")}`, `Lien boutique personnel : ${me.slug ? `/c/${me.slug}` : "à ajouter"}`].filter(Boolean).join("\n"), product: category, channel, tone });
  const visualPrompt = `Support ${channel} pour la boutique de ${me.shopName?.trim() || me.name}, vendeur JAMAAL au Sénégal${city ? `, ${city}` : me.city ? `, ${me.city}` : ""}. ${category ? `Mettre en scène ${category}.` : "Mettre en scène un parfum ou un soin générique du catalogue."} Style : ${visualStyle}. Audience : ${audience || "clients de la boutique"}. ${offer ? `Offre : ${offer}.` : "Intention : faire découvrir la sélection du vendeur."} Sans texte lisible, sans logo inventé ni emballage de marque reproduit.`.slice(0, 1100);
  return { analysis, draft, visualPrompt };
}
