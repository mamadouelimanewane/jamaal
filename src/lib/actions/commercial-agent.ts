"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/actions/auth-guard";
import { getReseller } from "@/lib/reseller";
import { generateContent, geminiConfigured } from "@/lib/ai/gemini";

/** These two tools use only the public catalogue and the caller's typed creative brief. */
async function requireCommercialBriefAccess() {
  try { await requireAdmin("marketing", "read"); return; }
  catch (adminError) { if (await getReseller()) return; throw adminError; }
}

export type CommercialAgentMode = "diagnostic" | "audience" | "market_study" | "products" | "resellers";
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
  market_study: "Étude de marché IA",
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
  if (mode === "market_study") return { title: modeNames[mode], summary: `Étude interne${cityLabel} fondée sur les commandes, les préférences déclarées et le catalogue disponible. Elle décrit les signaux observés chez JAMAAL ; elle ne mesure pas l’ensemble du marché ni les concurrents.`, recommendations: ["Comparer les produits les plus achetés avec les préférences parfum déclarées avant de choisir une mise en avant.", "Vérifier prix et stock du catalogue correspondant, puis bâtir une offre test autour de références réellement disponibles.", "Tester le message et l’offre sur une période courte ; comparer les commandes et le chiffre d’affaires avec les 90 jours précédents.", "Traiter la taille de la base JAMAAL comme un indicateur interne et recueillir des sources externes avant toute estimation du marché total."], facts, source: "Données agrégées JAMAAL et catalogue — 90 derniers jours", aiUsed: false };
  return { title: modeNames[mode], summary: `JAMAAL a enregistré ${nOrders} commandes sur les 90 derniers jours. Voici les indicateurs du catalogue et des ventes pour préparer les prochaines actions.`, recommendations: ["Mettre en avant les produits disponibles et vérifier les stocks avant toute promotion.", "Comparer chaque semaine le volume et le chiffre d’affaires pour repérer les tendances.", "Choisir une action commerciale, puis mesurer les commandes et le panier moyen après la campagne."], facts, source: "Données agrégées JAMAAL — 90 derniers jours", aiUsed: false };
}

export async function runCommercialAgent(raw: CommercialAgentInput): Promise<CommercialAgentResult> {
  await requireAdmin("marketing", "read");
  const mode: CommercialAgentMode = ["diagnostic", "audience", "market_study", "products", "resellers"].includes(raw.mode) ? raw.mode : "diagnostic";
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
  if (mode === "audience" || mode === "market_study") {
    facts.push(...productRows.slice(0, 5).map((row) => ({ label: `Achat client observé : ${row.productName}`, value: `${row._sum.quantity ?? 0} unités sur 90 jours` })));
    facts.push({ label: "Profils Parfum ADN analysés", value: String(profilesWithPreferences) });
    facts.push(...popularPreferences.map(([label, count]) => ({ label: `Préférence parfum déclarée : ${label}`, value: `${count} mention${count > 1 ? "s" : ""}` })));
    facts.push({ label: "Contacts autorisés à démarcher", value: "Non calculable : consentement marketing explicite non structuré" });
    if (mode === "market_study") {
      facts.push({ label: "Références en stock correspondant au filtre", value: String(products.length) });
      const prices = products.map((product) => product.publicPrice ?? product.regularPrice).filter((price): price is number => typeof price === "number" && price > 0);
      if (prices.length) facts.push({ label: "Fourchette de prix du catalogue correspondant", value: `${Math.min(...prices).toLocaleString("fr-FR")}–${Math.max(...prices).toLocaleString("fr-FR")} FCFA` });
      facts.push({ label: "Portée de l’étude", value: "Données JAMAAL uniquement · 90 jours · pas de données concurrentielles" });
    }
  }

  const productContext = products.slice(0, 20).map((p) => ({ nom: p.name, categorie: p.category, famille: p.family, prix: p.publicPrice ?? p.regularPrice, stock: p.stock, description: p.shortDescription, notes: [...p.topNotes, ...p.heartNotes, ...p.baseNotes].slice(0, 8) }));
  const baseline = fallback(mode, { mode, objective, city, category }, facts, products.map((p) => ({ name: p.name, category: p.category, family: p.family, price: p.publicPrice ?? p.regularPrice, stock: p.stock })));
  if (!geminiConfigured()) return baseline;

  try {
    const response = await generateContent({
      system: "Tu es un agent commercial et marketing de JAMAAL au Sénégal. Tu aides l'équipe à décider, sans inventer de faits. Les données fournies sont agrégées et ne contiennent pas de coordonnées personnelles. N'infère jamais âge, sexe, niveau scolaire, religion, origine ou situation sociale. N'identifie personne, ne proposes pas de collecte illicite ni d'envoi sans consentement explicite. Sépare faits et recommandations, formule en français clair et avec des actions concrètes. Réponds en JSON strict avec summary (string) et recommendations (tableau de 3 à 6 strings). Pour une étude de marché, analyse uniquement les signaux internes fournis, distingue observation et hypothèse, propose des tests mesurables, et précise que les concurrents / le marché total ne sont pas couverts s'ils ne sont pas présents dans les données. Pour les conseils produits, ne cite que les produits fournis et leurs faits présents.",
      contents: [{ role: "user", parts: [{ text: JSON.stringify({ mission: modeNames[mode], objectif: objective, zone: city || "Sénégal", catégorie: category || "toutes", indicateurs: facts, produits: mode === "products" || mode === "market_study" ? productContext : undefined }) }] }],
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

export type CommercialDraftType = "prospectus" | "correspondence" | "social_post" | "reseller_pitch" | "strategy_brief";
export async function draftCommercialMaterial(input: { type: CommercialDraftType; objective: string; product: string; channel: string; tone: string }): Promise<{ title: string; content: string; aiUsed: boolean }> {
  await requireCommercialBriefAccess();
  const allowedTypes: CommercialDraftType[] = ["prospectus", "correspondence", "social_post", "reseller_pitch", "strategy_brief"];
  const type = allowedTypes.includes(input.type) ? input.type : "correspondence";
  const objective = cleanText(input.objective, 700);
  const productQuery = cleanText(input.product, 120);
  const channel = cleanText(input.channel, 80) || "à choisir";
  const tone = cleanText(input.tone, 80) || "chaleureux et professionnel";
  const productFilter = productQuery ? { OR: [
    { name: { contains: productQuery, mode: "insensitive" as const } },
    { category: { contains: productQuery, mode: "insensitive" as const } },
    { family: { contains: productQuery, mode: "insensitive" as const } },
  ] } : {};
  const products = await prisma.product.findMany({ where: { stock: { gt: 0 }, ...productFilter }, select: { name: true, category: true, family: true, publicPrice: true, regularPrice: true, stock: true, shortDescription: true, topNotes: true, heartNotes: true, baseNotes: true }, orderBy: { stock: "desc" }, take: 8 });
  const names: Record<CommercialDraftType, string> = { prospectus: "Prospectus / flyer", correspondence: "Correspondance commerciale", social_post: "Publication réseaux sociaux", reseller_pitch: "Argumentaire revendeur", strategy_brief: "Stratégie commerciale" };
  const productLines = products.map((p) => `- ${p.name} | ${p.category}${p.family ? ` | famille ${p.family}` : ""} | prix ${p.publicPrice ?? p.regularPrice ?? "non renseigné"} FCFA | stock ${p.stock} | ${p.shortDescription} | notes ${( [...p.topNotes, ...p.heartNotes, ...p.baseNotes]).slice(0, 8).join(", ")}`).join("\n");
  const fallbackText = type === "strategy_brief"
    ? `OBJECTIF\n${objective || "Développer les ventes JAMAAL dans la zone ciblée."}\n\nCIBLE\nClients et prospects intéressés par les parfums et soins, à préciser selon la zone et les retours observés.\n\nPROPOSITION\nMettre en avant ${productQuery || "une sélection de produits disponibles"} avec des informations vérifiées et un accès direct à la boutique.\n\nPLAN D’ACTION\n1. Choisir une offre et valider prix, stock et conditions.\n2. Préparer un prospectus et une publication adaptés à ${channel}.\n3. Mobiliser les revendeurs concernés avec un argumentaire court.\n4. Mesurer visites, demandes, ajouts au panier et commandes pendant 7 jours.\n5. Ajuster le message selon les résultats.\n\nINDICATEURS\nVisites attribuées, demandes reçues, commandes, chiffre d’affaires et coût par commande si publicité payante.`
    : type === "prospectus"
      ? `JAMAAL — LE PARFUM QUI VOUS RESSEMBLE\n\nDécouvrez notre sélection de parfums et de soins.\n${productQuery ? `À découvrir : ${productQuery}.` : "Des idées parfum et beauté à découvrir dans notre catalogue."}\n\nConseil personnalisé et commande en ligne.\nConsultez le catalogue JAMAAL pour les prix et disponibilités à jour.\n\nScannez le QR code / ouvrez le lien de la boutique : [lien boutique]`
      : type === "social_post"
        ? `✨ Une nouvelle idée parfum vous attend chez JAMAAL.\n${productQuery ? `Découvrez ${productQuery} et demandez conseil à notre équipe.` : "Découvrez notre sélection et trouvez votre prochain parfum coup de cœur."}\n\nCatalogue et commande : [lien boutique]\n#JAMAAL #Parfum #Beauté`
        : type === "reseller_pitch"
          ? `Bonjour,\n\nJAMAAL développe son réseau de revendeurs au Sénégal. Vous pouvez présenter des parfums et soins à votre clientèle, avec un accompagnement et des outils de vente adaptés.\n\nSouhaitez-vous recevoir les conditions de partenariat et découvrir le catalogue ?\n\nÉquipe JAMAAL`
          : `Bonjour,\n\nJe vous écris au nom de JAMAAL au sujet de ${productQuery || "notre sélection de parfums et de soins"}. Nous pouvons vous présenter les produits disponibles et vous conseiller selon votre demande.\n\nSouhaitez-vous recevoir le catalogue ou échanger avec notre équipe ?\n\nBien cordialement,\nÉquipe JAMAAL`;
  if (!geminiConfigured()) return { title: names[type], content: fallbackText, aiUsed: false };
  try {
    const response = await generateContent({
      system: "Tu es le rédacteur commercial de JAMAAL au Sénégal. Produis un texte clair, naturel, convaincant et prêt à relire. Respecte le format choisi et le canal indiqué. N'invente aucun prix, stock, promotion, résultat, garantie ou fait produit. Si les produits transmis sont vides, n'invente pas de références : utilise un emplacement neutre ou un appel vers le catalogue. Ne promets jamais une caractéristique absente des données. N'utilise pas de stéréotypes démographiques. N'écris aucun nom, numéro ou e-mail de client. Pour une stratégie, donne objectif, cible, proposition, étapes concrètes et KPI. Retourne uniquement un JSON strict {\"content\":\"...\"}.",
      contents: [{ role: "user", parts: [{ text: JSON.stringify({ format: names[type], objectif: objective, produitRecherché: productQuery || null, canal: channel, ton: tone, produitsVérifiés: productLines || "Aucun produit correspondant en stock" }) }] }],
      temperature: 0.55, maxOutputTokens: 1200, timeoutMs: 18000, thinking: "minimal", json: true,
    });
    const rawText = response.parts.map((part) => "text" in part ? part.text : "").join("");
    const parsed = JSON.parse(rawText) as { content?: unknown };
    const content = typeof parsed.content === "string" && parsed.content.trim() ? parsed.content.trim().slice(0, 5000) : fallbackText;
    return { title: names[type], content, aiUsed: true };
  } catch (error) {
    console.warn("[agent-commercial] Rédaction IA indisponible, modèle de secours utilisé", error instanceof Error ? error.message : "erreur inconnue");
    return { title: names[type], content: fallbackText, aiUsed: false };
  }
}

export type CommercialCampaignWorkflow = {
  analysis: CommercialAgentResult;
  draft: { title: string; content: string; aiUsed: boolean };
  visualPrompt: string;
};

/** Prépare en une action l'analyse, le texte social et le brief visuel d'une mission commerciale. */
export async function prepareCommercialCampaign(input: { mode: CommercialAgentMode; objective: string; city: string; category: string; audience?: string; offer?: string; channel?: string; tone?: string; draftType?: CommercialDraftType; visualStyle?: string }): Promise<CommercialCampaignWorkflow> {
  await requireAdmin("marketing", "read");
  const objective = cleanText(input.objective, 600);
  const city = cleanText(input.city, 80);
  const category = cleanText(input.category, 80);
  const audience = cleanText(input.audience, 240);
  const offer = cleanText(input.offer, 240);
  const channel = cleanText(input.channel, 80) || "Facebook, Instagram, TikTok et WhatsApp";
  const tone = cleanText(input.tone, 80) || "Chaleureux et professionnel";
  const visualStyle = cleanText(input.visualStyle, 200) || "composition élégante, lumière naturelle, identité chaleureuse et raffinée";
  const type: CommercialDraftType = ["prospectus", "correspondence", "social_post", "reseller_pitch", "strategy_brief"].includes(input.draftType ?? "social_post") ? input.draftType ?? "social_post" : "social_post";
  const mission = [objective, audience && `Audience visée : ${audience}`, offer && `Offre : ${offer}`].filter(Boolean).join("\n");
  const analysis = await runCommercialAgent({ mode: input.mode, objective: mission, city, category });
  const draft = await draftCommercialMaterial({
    type,
    objective: [mission, city && `Zone : ${city}`, category && `Catégorie : ${category}`, `Synthèse du marché : ${analysis.summary}`, `Pistes : ${analysis.recommendations.join(" ; ")}`].filter(Boolean).join("\n"),
    product: category,
    channel,
    tone,
  });
  const visualPrompt = `Support ${channel} pour JAMAAL${city ? ` au Sénégal, ${city}` : " au Sénégal"}. ${category ? `Mettre en scène ${category} ` : "Mettre en scène un parfum ou un soin générique "}dans une ${visualStyle}. Audience : ${audience || "clients et amateurs de parfums"}. ${offer ? `Mise en avant : ${offer}.` : "Mettre le produit et son bénéfice éditorial au premier plan."} Intention : ${objective || analysis.summary}. Sans texte lisible, sans logo inventé ni emballage de marque reproduit.`.slice(0, 1100);
  return { analysis, draft, visualPrompt };
}

export async function refineCommercialVisualBrief(input: { objective: string; audience: string; city: string; product: string; offer: string; channel: string; style: string; currentPrompt: string }): Promise<{ prompt: string; aiUsed: boolean }> {
  await requireCommercialBriefAccess();
  const criteria = {
    objectif: cleanText(input.objective, 500), audience: cleanText(input.audience, 240), zone: cleanText(input.city, 80),
    produit: cleanText(input.product, 120), offre: cleanText(input.offer, 240), canal: cleanText(input.channel, 80),
    style: cleanText(input.style, 200), briefActuel: cleanText(input.currentPrompt, 900),
  };
  const fallbackPrompt = `Créer un support ${criteria.canal || "social"} pour JAMAAL au Sénégal${criteria.zone ? `, ${criteria.zone}` : ""}. ${criteria.produit ? `Mettre en scène ${criteria.produit}.` : "Mettre en scène un parfum ou soin générique."} Audience : ${criteria.audience || "clients et amateurs de parfums"}. ${criteria.offre ? `Offre : ${criteria.offre}.` : "Présenter le produit clairement."} Style : ${criteria.style || "élégant et chaleureux"}. Intention : ${criteria.objectif || "faire découvrir la sélection JAMAAL"}. Sans texte lisible ni emballage de marque reproduit.`.slice(0, 1100);
  if (!geminiConfigured()) return { prompt: fallbackPrompt, aiUsed: false };
  try {
    const response = await generateContent({
      system: "Tu es directeur artistique pour JAMAAL au Sénégal. Améliore le brief visuel pour créer une image ou vidéo commerciale claire, adaptée au canal indiqué. Utilise seulement les critères fournis, n'invente pas de caractéristiques produit, n'ajoute aucun texte lisible, logo ou emballage de marque. Réponds en JSON strict {prompt:string}.",
      contents: [{ role: "user", parts: [{ text: JSON.stringify(criteria) }] }],
      temperature: 0.35, maxOutputTokens: 400, timeoutMs: 18000, thinking: "minimal", json: true,
    });
    const parsed = JSON.parse(response.parts.map((part) => "text" in part ? part.text : "").join("")) as { prompt?: unknown };
    if (typeof parsed.prompt === "string" && parsed.prompt.trim()) return { prompt: cleanText(parsed.prompt, 1100), aiUsed: true };
  } catch (error) {
    console.warn("[agent-commercial] Aide visuelle IA indisponible, brief de secours utilisé", error instanceof Error ? error.message : "erreur inconnue");
  }
  return { prompt: fallbackPrompt, aiUsed: false };
}

export type CommercialCampaignListItem = { id: string; title: string; status: string; createdAt: string; sentAt: string | null; total: number; sent: number; failed: number };
export type CommercialCampaignReport = {
  campaign: CommercialCampaignListItem;
  period: { start: string; end: string };
  messages: { sent: number; delivered: number; read: number; failed: number; simulated: number };
  context: { orders: number; revenue: number; visitsByChannel: { channel: string; visits: number }[] };
  summary: string;
  recommendations: string[];
  aiUsed: boolean;
};

/** Historique des campagnes, sans exposer les destinataires. */
export async function listCommercialCampaigns(): Promise<CommercialCampaignListItem[]> {
  await requireAdmin("marketing", "read");
  const rows = await prisma.whatsAppCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 60, select: { id: true, title: true, status: true, createdAt: true, sentAt: true, total: true, sent: true, failed: true } });
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString(), sentAt: row.sentAt?.toISOString() ?? null }));
}

/** Bilan d'une campagne WhatsApp et recommandations basées sur ses résultats observés. */
export async function getCommercialCampaignReport(id: string): Promise<CommercialCampaignReport> {
  await requireAdmin("marketing", "read");
  const safeId = cleanText(id, 80);
  const row = await prisma.whatsAppCampaign.findUnique({ where: { id: safeId }, select: { id: true, title: true, status: true, createdAt: true, sentAt: true, total: true, sent: true, failed: true } });
  if (!row) throw new Error("Cette campagne n’existe plus.");
  const [messageCounts, messageWindow] = await Promise.all([
    prisma.whatsAppMessage.groupBy({ by: ["status"], where: { campaignId: safeId, direction: "OUT" }, _count: { _all: true } }),
    prisma.whatsAppMessage.aggregate({ where: { campaignId: safeId, direction: "OUT" }, _min: { createdAt: true }, _max: { createdAt: true } }),
  ]);
  const count = (status: string) => messageCounts.find((item) => item.status === status)?._count._all ?? 0;
  const start = messageWindow._min.createdAt ?? row.createdAt;
  const end = messageWindow._max.createdAt ?? row.sentAt ?? new Date();
  const [orders, visits] = await Promise.all([
    prisma.order.aggregate({ where: { createdAt: { gte: start, lte: end }, status: { not: "ANNULEE" } }, _count: { _all: true }, _sum: { total: true } }),
    prisma.shopEvent.groupBy({ by: ["source"], where: { kind: "visite", createdAt: { gte: start, lte: end }, source: { in: ["facebook", "instagram", "tiktok", "whatsapp", "snapchat"] } }, _count: { _all: true } }),
  ]);
  const messages = { sent: row.sent, delivered: count("LIVRE"), read: count("LU"), failed: row.failed || count("ECHEC"), simulated: count("SIMULE") };
  const context = { orders: orders._count._all, revenue: orders._sum.total ?? 0, visitsByChannel: visits.map((item) => ({ channel: item.source ?? "autre", visits: item._count._all })) };
  const campaign: CommercialCampaignListItem = { ...row, createdAt: row.createdAt.toISOString(), sentAt: row.sentAt?.toISOString() ?? null };
  const fallbackSummary = `${messages.sent} message(s) comptabilisé(s), ${messages.delivered} livré(s), ${messages.read} lu(s) et ${messages.failed} en échec. Sur la même période, JAMAAL a enregistré ${context.orders} commande(s) pour ${context.revenue.toLocaleString("fr-FR")} FCFA. Ces ventes et visites sont des indicateurs de période, pas une attribution à cette campagne.`;
  const fallbackRecommendations = [
    messages.failed > 0 ? `Examiner les ${messages.failed} échec(s) dans le journal WhatsApp avant toute relance.` : "Vérifier la qualité des livraisons dans le journal WhatsApp.",
    messages.sent > 0 && messages.read / messages.sent < 0.25 ? "Tester un objet, un premier message ou un horaire différent sur une petite audience autorisée." : "Conserver le message qui a obtenu des lectures, puis tester une variante sur un petit groupe autorisé.",
    "Comparer les commandes et visites avec une période de référence de même durée avant de conclure à un effet de campagne.",
    "Pour mesurer les ventes attribuées, utiliser un lien de campagne traçable ou un code dédié dans la prochaine campagne.",
  ];
  let summary = fallbackSummary;
  let recommendations = fallbackRecommendations;
  let aiUsed = false;
  if (geminiConfigured()) {
    try {
      const response = await generateContent({
        system: "Tu es l'analyste marketing JAMAAL. Fais un bilan prudent à partir des seuls chiffres agrégés fournis. Ne présente pas les commandes ou visites de la période comme causées par la campagne : aucune attribution individuelle n'est fournie. N'invente aucun benchmark. Donne une synthèse et 3 à 5 recommandations concrètes, mesurables et respectueuses du consentement. Réponds en JSON strict : {summary:string,recommendations:string[]}.",
        contents: [{ role: "user", parts: [{ text: JSON.stringify({ titreCampagne: row.title, statut: row.status, période: { début: start.toISOString(), fin: end.toISOString() }, messages, indicateursAgrégésSurLaPériode: context }) }] }],
        temperature: 0.2, maxOutputTokens: 800, timeoutMs: 18000, thinking: "minimal", json: true,
      });
      const parsed = JSON.parse(response.parts.map((part) => "text" in part ? part.text : "").join("")) as { summary?: unknown; recommendations?: unknown };
      if (typeof parsed.summary === "string" && parsed.summary.trim()) summary = parsed.summary.trim().slice(0, 1600);
      if (Array.isArray(parsed.recommendations)) {
        const proposed = parsed.recommendations.filter((item): item is string => typeof item === "string" && !!item.trim()).slice(0, 5).map((item) => item.trim().slice(0, 400));
        if (proposed.length) recommendations = proposed;
      }
      aiUsed = true;
    } catch (error) {
      console.warn("[agent-commercial] Bilan IA indisponible, recommandations de secours utilisées", error instanceof Error ? error.message : "erreur inconnue");
    }
  }
  return { campaign, period: { start: start.toISOString(), end: end.toISOString() }, messages, context, summary, recommendations, aiUsed };
}

export type CommercialMediaAsset = { id: string; title: string; url: string; kind: "image" | "video"; createdAt: string };

/** Médias du kit marketing disponibles pour les associer au brouillon de campagne. */
export async function listCommercialMediaAssets(): Promise<CommercialMediaAsset[]> {
  let sellerId: string | null = null;
  try { await requireAdmin("marketing", "write"); }
  catch (adminError) { const reseller = await getReseller(); if (!reseller) throw adminError; sellerId = reseller.id; }
  if (sellerId) {
    const rows = await prisma.setting.findMany({ where: { key: { startsWith: `seller_commercial_asset_${sellerId}_` } }, orderBy: { key: "desc" }, take: 80 });
    return rows.flatMap((row) => {
      try {
        const asset = JSON.parse(row.value) as CommercialMediaAsset;
        return asset.id && asset.title && /^https:\/\//.test(asset.url) && (asset.kind === "image" || asset.kind === "video") ? [asset] : [];
      } catch { return []; }
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const rows = await prisma.marketingAsset.findMany({ orderBy: { createdAt: "desc" }, take: 80, select: { id: true, title: true, fileUrl: true, category: true, createdAt: true } });
  return rows.flatMap((row) => {
    const kind = /vidéo|video/i.test(`${row.category} ${row.fileUrl}`) ? "video" : /\.(mp4|mov|webm)(?:\?|$)/i.test(row.fileUrl) ? "video" : "image";
    if (!/^https:\/\//i.test(row.fileUrl)) return [];
    return [{ id: row.id, title: row.title, url: row.fileUrl, kind, createdAt: row.createdAt.toISOString() }];
  });
}
