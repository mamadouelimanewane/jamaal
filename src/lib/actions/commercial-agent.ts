"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/actions/auth-guard";
import { generateContent, geminiConfigured } from "@/lib/ai/gemini";

export type CommercialAgentMode = "diagnostic" | "audience" | "products" | "resellers";
export type CommercialAgentInput = { mode: CommercialAgentMode; objective: string; city?: string; category?: string };
export type CommercialAgentResult = {
  title: string;
  summary: string;
  recommendations: string[];
  facts: { label: string; value: string }[];
  source: string;
  aiUsed: boolean;
};

const modeNames: Record<CommercialAgentMode, string> = {
  diagnostic: "Diagnostic commercial",
  audience: "Profil de marché",
  products: "Conseil catalogue",
  resellers: "Développement du réseau revendeur",
};

function cleanText(value: unknown, max: number) {
  return typeof value === "string"
    ? value.trim().replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[e-mail retiré]").replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[numéro retiré]").slice(0, max)
    : "";
}

function fallback(mode: CommercialAgentMode, input: CommercialAgentInput, facts: CommercialAgentResult["facts"], products: { name: string; category: string; family: string | null; price: number | null; stock: number }[]): CommercialAgentResult {
  const cityLabel = input.city ? ` pour ${input.city}` : "";
  if (mode === "products") {
    const available = products.filter((p) => p.stock > 0).slice(0, 5);
    return { title: modeNames[mode], summary: available.length ? `Voici les produits du catalogue${cityLabel} correspondant à votre recherche.` : "Aucun produit disponible ne correspond encore à ces critères. Élargissez la famille ou la catégorie.", recommendations: available.map((p) => `${p.name}${p.family ? ` — famille ${p.family}` : ""}${p.price ? ` — ${p.price.toLocaleString("fr-FR")} FCFA` : ""} — stock ${p.stock}`), facts, source: "Catalogue JAMAAL", aiUsed: false };
  }
  const nOrders = facts.find((f) => f.label === "Commandes sur 90 jours")?.value ?? "0";
  if (mode === "resellers") return { title: modeNames[mode], summary: `L’état actuel du réseau${cityLabel} est présenté ci-dessous. Utilisez ces indicateurs pour prioriser une campagne de recrutement validée par l’équipe.`, recommendations: ["Commencer par les zones où le réseau actif est le moins représenté.", "Présenter le modèle de rémunération et les conditions de démarrage avant l’inscription.", "Faire relire les messages et qualifier chaque candidature par un responsable."], facts, source: "Données agrégées du réseau JAMAAL", aiUsed: false };
  if (mode === "audience") return { title: modeNames[mode], summary: `Aperçu de marché${cityLabel}. Le volume de clients affiché est statistique : aucune identité ni coordonnée n’est incluse dans cette analyse.`, recommendations: ["Affiner ce profil avec une zone, une catégorie et un objectif commercial mesurable.", "Les données actuelles ne prouvent pas le consentement à recevoir des offres : aucune liste de contacts ne peut être constituée pour un envoi.", "Tester le positionnement sur une petite campagne après validation humaine et mise en place d’un registre de consentement."], facts, source: "Données agrégées JAMAAL — 90 derniers jours", aiUsed: false };
  return { title: modeNames[mode], summary: `JAMAAL a enregistré ${nOrders} commandes sur les 90 derniers jours. Voici les indicateurs du catalogue et des ventes pour préparer les prochaines actions.`, recommendations: ["Mettre en avant les produits disponibles et vérifier les stocks avant toute promotion.", "Comparer chaque semaine le volume et le chiffre d’affaires pour repérer les tendances.", "Choisir une action commerciale, puis mesurer les commandes et le panier moyen après la campagne."], facts, source: "Données agrégées JAMAAL — 90 derniers jours", aiUsed: false };
}

export async function runCommercialAgent(raw: CommercialAgentInput): Promise<CommercialAgentResult> {
  await requireAdmin("marketing", "read");
  const mode: CommercialAgentMode = ["diagnostic", "audience", "products", "resellers"].includes(raw.mode) ? raw.mode : "diagnostic";
  const objective = cleanText(raw.objective, 600);
  const city = cleanText(raw.city, 80);
  const category = cleanText(raw.category, 80);
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  const orderCityWhere = city ? { address: { contains: city, mode: "insensitive" as const } } : {};
  const applicationCityWhere = city ? { city: { contains: city, mode: "insensitive" as const } } : {};
  const customerCityWhere = city ? { address: { contains: city, mode: "insensitive" as const } } : {};
  const [orders, revenue, productRows, consultantRows, totalCustomers, activeCustomers90, applicationsByStatus, recentApplications, scentRows, products] = await Promise.all([
    prisma.order.count({ where: { ...orderCityWhere, createdAt: { gte: since }, status: { not: "ANNULEE" } } }),
    prisma.order.aggregate({ where: { ...orderCityWhere, createdAt: { gte: since }, status: { not: "ANNULEE" } }, _sum: { total: true } }),
    prisma.orderItem.groupBy({ by: ["productName"], where: { order: { ...orderCityWhere, createdAt: { gte: since }, status: { not: "ANNULEE" } } }, _sum: { quantity: true, price: true }, orderBy: { _sum: { quantity: "desc" } }, take: 8 }),
    prisma.consultant.groupBy({ by: ["city"], where: { active: true, archivedAt: null }, _count: { _all: true }, orderBy: { _count: { city: "desc" } }, take: 40 }),
    prisma.customer.count({ where: customerCityWhere }),
    prisma.customer.count({ where: { ...customerCityWhere, orders: { some: { createdAt: { gte: since }, status: { not: "ANNULEE" } } } } }),
    prisma.consultantApplication.groupBy({ by: ["status"], where: applicationCityWhere, _count: { _all: true } }),
    prisma.consultantApplication.count({ where: { ...applicationCityWhere, createdAt: { gte: since } } }),
    prisma.customer.findMany({ where: customerCityWhere, select: { scentProfile: true } }),
    prisma.product.findMany({ where: { stock: { gt: 0 }, ...(category ? { category: { contains: category, mode: "insensitive" } } : {}) }, select: { name: true, category: true, family: true, regularPrice: true, publicPrice: true, stock: true, shortDescription: true, topNotes: true, heartNotes: true, baseNotes: true }, orderBy: { stock: "desc" }, take: 60 }),
  ]);

  const consultantCount = consultantRows.reduce((sum, row) => sum + row._count._all, 0);
  const selectedCity = city ? consultantRows.find((row) => row.city.toLocaleLowerCase("fr") === city.toLocaleLowerCase("fr")) : null;
  const preferenceCounts = new Map<string, number>();
  let profilesWithPreferences = 0;
  for (const row of scentRows) {
    if (!row.scentProfile || typeof row.scentProfile !== "object" || Array.isArray(row.scentProfile)) continue;
    const profile = row.scentProfile as { families?: unknown; notes?: unknown };
    const values = [...(Array.isArray(profile.families) ? profile.families : []), ...(Array.isArray(profile.notes) ? profile.notes : [])];
    if (values.length) profilesWithPreferences++;
    for (const value of values) {
      if (typeof value !== "string") continue;
      const label = value.trim().slice(0, 60);
      if (label) preferenceCounts.set(label, (preferenceCounts.get(label) ?? 0) + 1);
    }
  }
  const popularPreferences = [...preferenceCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const facts: CommercialAgentResult["facts"] = [
    { label: "Commandes sur 90 jours", value: String(orders) },
    { label: "Chiffre d’affaires sur 90 jours", value: `${(revenue._sum.total ?? 0).toLocaleString("fr-FR")} FCFA` },
    { label: city ? `Clients avec adresse mentionnant ${city}` : "Clients dans la base (statistique)", value: String(totalCustomers) },
    { label: "Clients ayant acheté sur 90 jours", value: String(activeCustomers90) },
    { label: "Clients sans commande sur 90 jours", value: String(Math.max(0, totalCustomers - activeCustomers90)) },
    { label: city ? `Revendeurs actifs à ${city}` : "Revendeurs actifs", value: String(selectedCity?._count._all ?? (city ? 0 : consultantCount)) },
    { label: "Candidatures revendeur reçues sur 90 jours", value: String(recentApplications) },
  ];
  if (mode === "diagnostic") facts.push(...productRows.slice(0, 5).map((row) => ({ label: `Produit le plus vendu : ${row.productName}`, value: `${row._sum.quantity ?? 0} unités` })));
  if (mode === "resellers") facts.push(...consultantRows.slice(0, 8).map((row) => ({ label: row.city || "Zone non renseignée", value: `${row._count._all} revendeurs actifs` })));
  if (mode === "resellers") facts.push(...applicationsByStatus.map((row) => ({ label: `Candidatures ${row.status.toLocaleLowerCase("fr")}`, value: String(row._count._all) })));
  if (mode === "audience") {
    facts.push(...productRows.slice(0, 5).map((row) => ({ label: `Achat client observé : ${row.productName}`, value: `${row._sum.quantity ?? 0} unités sur 90 jours` })));
    facts.push({ label: "Profils Parfum ADN analysés", value: String(profilesWithPreferences) });
    facts.push(...popularPreferences.map(([label, count]) => ({ label: `Préférence parfum déclarée : ${label}`, value: `${count} mention${count > 1 ? "s" : ""}` })));
    facts.push({ label: "Contacts autorisés à démarcher", value: "Non calculable : consentement marketing explicite non structuré" });
  }

  const productContext = products.slice(0, 20).map((p) => ({ nom: p.name, categorie: p.category, famille: p.family, prix: p.publicPrice ?? p.regularPrice, stock: p.stock, description: p.shortDescription, notes: [...p.topNotes, ...p.heartNotes, ...p.baseNotes].slice(0, 8) }));
  const baseline = fallback(mode, { mode, objective, city, category }, facts, products.map((p) => ({ name: p.name, category: p.category, family: p.family, price: p.publicPrice ?? p.regularPrice, stock: p.stock })));
  if (!geminiConfigured()) return baseline;

  try {
    const response = await generateContent({
      system: "Tu es un agent commercial et marketing de JAMAAL au Sénégal. Tu aides l'équipe à décider, sans inventer de faits. Les données fournies sont agrégées et ne contiennent pas de coordonnées personnelles. N'infère jamais âge, sexe, niveau scolaire, religion, origine ou situation sociale. N'identifie personne, ne proposes pas de collecte illicite ni d'envoi sans consentement explicite. Sépare faits et recommandations, formule en français clair et avec des actions concrètes. Réponds en JSON strict avec summary (string) et recommendations (tableau de 3 à 6 strings). Pour les conseils produits, ne cite que les produits fournis et leurs faits présents.",
      contents: [{ role: "user", parts: [{ text: JSON.stringify({ mission: modeNames[mode], objectif: objective, zone: city || "Sénégal", catégorie: category || "toutes", indicateurs: facts, produits: mode === "products" ? productContext : undefined }) }] }],
      temperature: 0.25, maxOutputTokens: 900, timeoutMs: 18000, thinking: "minimal", json: true,
    });
    const rawText = response.parts.map((p) => "text" in p ? p.text : "").join("");
    const parsed = JSON.parse(rawText) as { summary?: unknown; recommendations?: unknown };
    const recommendations = Array.isArray(parsed.recommendations) ? parsed.recommendations.filter((v): v is string => typeof v === "string").slice(0, 6) : [];
    return { ...baseline, summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 1400) : baseline.summary, recommendations: recommendations.length ? recommendations.map((v) => v.slice(0, 360)) : baseline.recommendations, aiUsed: true, source: `${baseline.source} + synthèse IA` };
  } catch (error) {
    console.warn("[agent-commercial] Synthèse IA indisponible, réponse de secours utilisée", error instanceof Error ? error.message : "erreur inconnue");
    return baseline;
  }
}

export type CommercialProfile = { id: string; name: string; mode: CommercialAgentMode; objective: string; city: string; category: string; updatedAt: string };
const profileKey = "commercial_agent_profile_";

export async function listCommercialProfiles(): Promise<CommercialProfile[]> {
  await requireAdmin("marketing", "read");
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: profileKey } }, orderBy: { key: "asc" } });
  return rows.flatMap(({ key, value }) => {
    try { return [{ ...(JSON.parse(value) as Omit<CommercialProfile, "id">), id: key.slice(profileKey.length) }]; }
    catch { return []; }
  });
}

export async function saveCommercialProfile(input: Omit<CommercialProfile, "id" | "updatedAt">): Promise<CommercialProfile> {
  await requireAdmin("marketing", "write");
  const id = crypto.randomUUID();
  const profile: CommercialProfile = { id, name: cleanText(input.name, 80) || "Nouveau profil", mode: ["diagnostic", "audience", "products", "resellers"].includes(input.mode) ? input.mode : "audience", objective: cleanText(input.objective, 600), city: cleanText(input.city, 80), category: cleanText(input.category, 80), updatedAt: new Date().toISOString() };
  await prisma.setting.create({ data: { key: `${profileKey}${id}`, value: JSON.stringify(profile) } });
  return profile;
}

export type InternalCommercialContact = {
  kind: "client" | "revendeur" | "candidature";
  name: string;
  phone: string;
  city: string;
  detail: string;
  updatedAt: string;
};

/** Données nominatives remises seulement à un admin ayant le module CRM correspondant. */
export async function listInternalCommercialContacts(input: { kind: "clients" | "network"; city?: string; category?: string; days?: number }): Promise<InternalCommercialContact[]> {
  await requireAdmin(input.kind === "clients" ? "clients" : "revendeurs", "read");
  const city = cleanText(input.city, 80);
  const category = cleanText(input.category, 80);
  const days = typeof input.days === "number" && Number.isFinite(input.days) ? Math.max(1, Math.min(365, Math.floor(input.days))) : 180;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  if (input.kind === "clients") {
    const customers = await prisma.customer.findMany({
      where: { whatsappOptOut: false, ...(city ? { address: { contains: city, mode: "insensitive" } } : {}), orders: { some: { status: { not: "ANNULEE" }, createdAt: { gte: since } } } },
      select: {
        name: true,
        phone: true,
        address: true,
        orders: {
          where: { status: { not: "ANNULEE" }, createdAt: { gte: since } },
          orderBy: { createdAt: "desc" },
          take: 12,
          select: {
            createdAt: true,
            items: { select: { productName: true, quantity: true, product: { select: { category: true, family: true } } } },
          },
        },
      },
      orderBy: { updatedAt: "desc" }, take: 1500,
    });
    return customers.flatMap((customer) => {
      const items = customer.orders.flatMap((order) => order.items);
      const matching = category ? items.filter((item) => `${item.productName} ${item.product?.category ?? ""} ${item.product?.family ?? ""}`.toLocaleLowerCase("fr").includes(category.toLocaleLowerCase("fr"))) : items;
      if (category && matching.length === 0) return [];
      const products = [...new Set(matching.map((item) => item.productName))].slice(0, 3);
      const lastOrder = customer.orders[0]?.createdAt;
      return [{ kind: "client" as const, name: customer.name, phone: customer.phone, city: customer.address ?? "", detail: `${customer.orders.length} commande(s) récente(s)${products.length ? ` · achats : ${products.join(", ")}` : ""}${category ? ` · correspond à « ${category} »` : ""}`, updatedAt: (lastOrder ?? new Date()).toISOString() }];
    });
  }

  const cityFilter = city ? { city: { contains: city, mode: "insensitive" as const } } : {};
  const [resellers, applications] = await Promise.all([
    prisma.consultant.findMany({ where: { active: true, archivedAt: null, ...cityFilter }, select: { name: true, whatsapp: true, city: true, rank: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1000 }),
    prisma.consultantApplication.findMany({ where: { status: "NOUVELLE", ...cityFilter }, select: { name: true, phone: true, city: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1000 }),
  ]);
  return [
    ...applications.map((row) => ({ kind: "candidature" as const, name: row.name, phone: row.phone, city: row.city, detail: "Candidature revendeur à examiner", updatedAt: row.createdAt.toISOString() })),
    ...resellers.map((row) => ({ kind: "revendeur" as const, name: row.name, phone: row.whatsapp, city: row.city, detail: row.rank ? `Revendeur actif · ${row.rank}` : "Revendeur actif", updatedAt: row.createdAt.toISOString() })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
