/**
 * Assistant d'achat du site : il voit le panier du visiteur, le remplit ou le modifie à sa demande,
 * chiffre un panier ou une sélection (remises, frais de livraison, total exact) et passe la commande
 * après un « oui » explicite. Le paiement se fait ensuite sur la page de commande (Wave, Orange Money…).
 *
 * Le panier vit dans le navigateur : il est envoyé avec la question, mis à jour ici au fil des outils
 * (copie de travail), et les changements sont renvoyés au navigateur qui les applique.
 * Prix, stock, remises et frais sont toujours recalculés côté serveur.
 */
import { prisma } from "@/lib/prisma";
import { getBusinessModel } from "@/lib/business-model-store";
import { quoteDelivery } from "@/lib/delivery";
import { geocodeFuzzy } from "@/lib/geocode";
import { getCartPrices, previewCartDiscounts } from "@/lib/actions/cart";
import { placeOrder, type CheckoutItem } from "@/lib/orders/place-order";
import type { AssistantCartAction } from "@/lib/assistant-client";
import { isUnsoldFormat } from "@/lib/price-from";
import type { GeminiFunctionDeclaration } from "./gemini";

type Args = Record<string, unknown>;
const str = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const qty = (v: unknown, def = 1) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(20, Math.max(0, Math.round(n))) : def;
};

/** Ligne du panier telle que le navigateur l'envoie (les prix ne sont jamais repris du navigateur). */
export type AssistantCartLine = { productId: string; volumeLabel: string; quantity: number; name?: string };

/** Commande créée pendant la conversation (bouton « Payer ma commande »). */
export type AssistantOrder = { id: string; numero: string; total: number };

export interface ShopCartContext {
  /** Copie de travail du panier, mise à jour par les outils pendant le tour. */
  cart: AssistantCartLine[];
  consultantId: string | null;
  /** Version du site : « en » (Gambie) = remise par un revendeur uniquement. */
  locale: string;
  actions: AssistantCartAction[];
  order: AssistantOrder | null;
  /** Clé de limitation des commandes (défaut : adresse IP de la requête). */
  rateKey?: string;
}

/** Nettoie le panier reçu du navigateur. */
export function cleanCart(raw: unknown): AssistantCartLine[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantCartLine[] = [];
  for (const r of raw.slice(0, 30)) {
    const o = (r ?? {}) as Record<string, unknown>;
    const productId = str(o.productId, 160);
    const volumeLabel = str(o.volumeLabel, 60);
    const quantity = qty(o.quantity, 0);
    if (!productId || !volumeLabel || quantity <= 0) continue;
    const same = out.find((l) => l.productId === productId && l.volumeLabel === volumeLabel);
    if (same) same.quantity = Math.min(20, same.quantity + quantity);
    else out.push({ productId, volumeLabel, quantity, name: str(o.name, 120) || undefined });
  }
  return out;
}

/** Applique un changement au panier (ajout, quantité fixée, retrait). Fonction pure. */
export function applyCartOp(cart: AssistantCartLine[], op: "add" | "set" | "remove", line: AssistantCartLine): AssistantCartLine[] {
  const same = (l: AssistantCartLine) => l.productId === line.productId && l.volumeLabel === line.volumeLabel;
  const existing = cart.find(same);
  if (op === "remove" || (op === "set" && line.quantity <= 0)) return cart.filter((l) => !same(l));
  if (!existing) return [...cart, { ...line }];
  return cart.map((l) => (same(l) ? { ...l, quantity: Math.min(20, op === "add" ? l.quantity + line.quantity : line.quantity) } : l));
}

export const SHOP_CART_TOOLS: GeminiFunctionDeclaration[] = [
  {
    name: "modifier_panier",
    description:
      "Change la quantité d'un article déjà dans le panier, ou le retire (quantite = 0). À appeler seulement à la demande claire du client. Le panier du site est mis à jour aussitôt.",
    parameters: {
      type: "object",
      properties: {
        produitId: { type: "string", description: "Identifiant du produit (donné par voir_panier ou rechercher_produits)" },
        format: { type: "string", description: "Format exact de la ligne du panier" },
        quantite: { type: "integer", description: "Nouvelle quantité (0 = retirer l'article)" },
      },
      required: ["produitId", "format", "quantite"],
    },
  },
  {
    name: "voir_panier",
    description:
      "Contenu et valeur exacte du panier du client, ou d'une sélection proposée (paramètre articles) : prix actuels, disponibilité, remise d'offre, code promo, frais de livraison selon l'adresse, total à payer. À utiliser avant d'annoncer un montant : ne calcule jamais un total toi-même.",
    parameters: {
      type: "object",
      properties: {
        articles: {
          type: "array",
          description: "Sélection à chiffrer AVANT de l'ajouter (composition d'un panier selon un budget). Laisser vide pour chiffrer le panier actuel.",
          items: {
            type: "object",
            properties: {
              produitId: { type: "string" },
              format: { type: "string" },
              quantite: { type: "integer" },
            },
            required: ["produitId", "format"],
          },
        },
        remise: { type: "string", enum: ["LIVRAISON", "RETRAIT"], description: "LIVRAISON à domicile ou RETRAIT (remis par le revendeur), si le client l'a dit" },
        adresse: { type: "string", description: "Quartier et repère, pour calculer les frais de livraison" },
        codePromo: { type: "string", description: "Code promo, carte cadeau ou avoir (AV-…) donné par le client" },
      },
    },
  },
  {
    name: "passer_commande",
    description:
      "Passe la commande du panier actuel et renvoie son numéro, son total et le lien de paiement. À n'appeler QU'APRÈS : voir_panier avec le mode de remise, un récapitulatif (articles, total exact, frais, mode de remise, conditions de vente /cgv) et un « oui » explicite du client.",
    parameters: {
      type: "object",
      properties: {
        nom: { type: "string", description: "Prénom et nom du client" },
        telephone: { type: "string", description: "Téléphone (WhatsApp de préférence) du client" },
        remise: { type: "string", enum: ["LIVRAISON", "RETRAIT"] },
        adresse: { type: "string", description: "Quartier et repère (obligatoire pour une livraison)" },
        codePromo: { type: "string", description: "Code promo, carte cadeau ou avoir, s'il y en a un" },
        confirme: { type: "boolean", description: "true seulement si le client a dit oui au récapitulatif et accepte les conditions de vente" },
      },
      required: ["nom", "telephone", "remise", "confirme"],
    },
  },
];

type ProductInfo = { id: string; slug: string; name: string; volumes: unknown; regularPrice: number | null; colorFrom: string; colorTo: string; stock: number; variants: { volumeLabel: string; stock: number }[] };

async function loadProducts(ids: string[]): Promise<Map<string, ProductInfo>> {
  const rows = ids.length
    ? await prisma.product.findMany({
        where: { id: { in: [...new Set(ids)] } },
        select: { id: true, slug: true, name: true, volumes: true, regularPrice: true, colorFrom: true, colorTo: true, stock: true, variants: { select: { volumeLabel: true, stock: true } } },
      })
    : [];
  return new Map(rows.map((p) => [p.id, p]));
}

/**
 * Produit désigné par l'IA : identifiant attendu, mais elle donne parfois le code Chogan, le lien
 * (/produits/slug), le slug ou le nom. Renvoie l'identifiant, ou null.
 */
export async function resolveProductRef(ref: string): Promise<string | null> {
  const r = ref.trim().replace(/^\/?produits\//, "").slice(0, 160);
  if (!r) return null;
  const byId = await prisma.product.findUnique({ where: { id: r }, select: { id: true } });
  if (byId) return byId.id;
  const other = await prisma.product.findFirst({
    where: { OR: [{ slug: r }, { choganCode: { equals: r, mode: "insensitive" } }, { name: { equals: r, mode: "insensitive" } }] },
    select: { id: true },
  });
  return other?.id ?? null;
}

async function resolveLines(lines: AssistantCartLine[]): Promise<AssistantCartLine[]> {
  return Promise.all(lines.map(async (l) => ({ ...l, productId: (await resolveProductRef(l.productId)) ?? l.productId })));
}

const stockOf = (p: ProductInfo, format: string) => (p.variants.length ? p.variants.find((v) => v.volumeLabel === format)?.stock ?? 0 : p.stock);

/** Ajout ou modification d'une ligne, validés sur le catalogue ; le panier de travail est mis à jour. */
export async function changeCart(ctx: ShopCartContext, op: "add" | "set", args: Args): Promise<Record<string, unknown>> {
  const ref = str(args.produitId, 160);
  const format = str(args.format, 60);
  const quantity = qty(args.quantite, op === "add" ? 1 : 0);
  if (!ref || !format) return { erreur: "Précisez le produit et le format exacts." };
  const productId = (await resolveProductRef(ref)) ?? ref;
  if (isUnsoldFormat(format)) return { erreur: `Le format « ${format} » n'est pas vendu sur le site : proposez un autre format (30 ml, 70 ml…).` };
  if (ctx.actions.length >= 10) return { erreur: "Trop de changements d'un coup : invitez le client à vérifier son panier." };
  const inCart = ctx.cart.find((l) => l.productId === productId && l.volumeLabel === format);
  if (op === "set" && quantity <= 0) {
    if (!inCart) return { erreur: "Cet article n'est pas dans le panier." };
    ctx.cart = applyCartOp(ctx.cart, "remove", inCart);
    ctx.actions.push({ op: "remove", item: { productId, slug: "", name: inCart.name ?? "", volumeLabel: format, price: 0, colorFrom: "", colorTo: "" }, quantity: 0 });
    return { message: `${inCart.name ?? "Article"} (${format}) retiré du panier.`, panier: await summarize(ctx.cart) };
  }
  if (quantity <= 0) return { erreur: "Quantité invalide." };
  const product = (await loadProducts([productId])).get(productId);
  if (!product) return { erreur: "Ce produit n'existe plus dans le catalogue. Relancez la recherche." };
  const [price] = await getCartPrices([{ productId, volumeLabel: format }]);
  if (!price?.price) return { erreur: "Ce format ou son prix a changé. Faites une nouvelle recherche du produit." };
  const stock = stockOf(product, format);
  const finalQty = op === "add" ? (inCart?.quantity ?? 0) + quantity : quantity;
  if (stock <= 0) return { erreur: `${product.name} (${format}) est en cours de commande : il se réserve depuis sa fiche.`, lien: `/produits/${product.slug}` };
  if (finalQty > stock) return { erreur: `Quantité non disponible pour ${product.name} (${format}) : ${stock <= 3 ? `il en reste ${stock}` : "choisissez une quantité inférieure"}.` };
  ctx.cart = applyCartOp(ctx.cart, op, { productId, volumeLabel: format, quantity, name: product.name });
  ctx.actions.push({
    op,
    item: { productId, slug: product.slug, name: product.name, volumeLabel: format, price: price.price, colorFrom: product.colorFrom, colorTo: product.colorTo },
    quantity,
  });
  return { message: `${product.name} (${format}) : ${finalQty} dans le panier, ${price.price} FCFA l'unité.`, panier: await summarize(ctx.cart) };
}

/** Lignes chiffrées au prix du serveur. */
async function priceLines(lines: AssistantCartLine[]) {
  const [prices, products] = await Promise.all([getCartPrices(lines), loadProducts(lines.map((l) => l.productId))]);
  return lines.map((l, i) => {
    const p = products.get(l.productId);
    const price = prices[i]?.price ?? null;
    const stock = p ? stockOf(p, l.volumeLabel) : 0;
    return {
      produitId: l.productId,
      produit: p?.name ?? l.name ?? l.productId,
      format: l.volumeLabel,
      quantite: l.quantity,
      prixUnitaire: price,
      sousTotal: price ? price * l.quantity : 0,
      disponible: !!price && stock >= l.quantity && !isUnsoldFormat(l.volumeLabel),
      disponibilite: !p ? "produit introuvable : vérifie l'identifiant avec rechercher_produits" : !price ? "format introuvable pour ce produit : vérifie le format exact" : isUnsoldFormat(l.volumeLabel) ? "format non vendu sur le site" : stock <= 0 ? "en cours de commande (à réserver depuis la fiche)" : stock < l.quantity ? `il n'en reste que ${stock}` : "en stock",
      lien: p ? `/produits/${p.slug}` : null,
    };
  });
}

async function summarize(cart: AssistantCartLine[]) {
  const lines = await priceLines(cart);
  return { articles: lines.map((l) => `${l.quantite} × ${l.produit} (${l.format}) · ${l.sousTotal} FCFA`), totalProduits: lines.reduce((s, l) => s + l.sousTotal, 0) };
}

/** Valeur exacte d'un panier ou d'une sélection : produits, remises, livraison, total. */
export async function quoteCart(ctx: ShopCartContext, args: Args) {
  const selection = Array.isArray(args.articles) && args.articles.length
    ? cleanCart((args.articles as Args[]).map((a) => ({ productId: a.produitId, volumeLabel: a.format, quantity: a.quantite ?? 1 })))
    : null;
  const lines = selection ? await resolveLines(selection) : ctx.cart;
  if (!lines.length) return { panierVide: true, message: "Le panier est vide." };
  const priced = await priceLines(lines);
  const products = priced.reduce((s, l) => s + l.sousTotal, 0);
  const code = str(args.codePromo, 40);
  const discounts = await previewCartDiscounts(
    priced.filter((l) => l.prixUnitaire).map((l) => ({ productId: l.produitId, volumeLabel: l.format, price: l.prixUnitaire!, quantity: l.quantite })),
    code,
    { consultantId: ctx.consultantId }
  );
  const offer = discounts.offer?.discount ?? 0;
  const codeOk = discounts.code && !("error" in discounts.code) ? discounts.code : null;
  const remise = ctx.locale === "en" ? "RETRAIT" : str(args.remise) === "LIVRAISON" ? "LIVRAISON" : str(args.remise) === "RETRAIT" ? "RETRAIT" : "";
  let delivery: Record<string, unknown> = { mode: remise || "à choisir (livraison à domicile ou remise par le revendeur)" };
  let fee = 0;
  if (remise === "LIVRAISON") {
    const address = str(args.adresse, 300);
    if (!address) delivery = { mode: "LIVRAISON", frais: "à calculer : demande le quartier et un repère" };
    else {
      const point = await geocodeFuzzy(address).catch(() => null);
      if (!point) delivery = { mode: "LIVRAISON", frais: "adresse introuvable : demande un quartier plus précis" };
      else {
        const quote = quoteDelivery(point, products, await getBusinessModel());
        if (!quote.ok) delivery = { mode: "LIVRAISON", erreur: quote.error };
        else {
          fee = quote.fee;
          delivery = { mode: "LIVRAISON", lieuTrouve: point.label, distanceKm: quote.distanceKm, frais: quote.fee, offerte: quote.free };
        }
      }
    }
  } else if (remise === "RETRAIT") delivery = { mode: "RETRAIT", frais: 0 };
  const codeDiscount = codeOk ? Math.min(codeOk.discount, products - offer) : 0;
  // Carte cadeau ou avoir : le solde restant couvre aussi la livraison ; le montant exact s'affiche sur la commande.
  const balanceCode = !!codeOk && /carte cadeau|avoir/.test(codeOk.label);
  const total = Math.max(0, products - offer - codeDiscount + fee);
  return {
    selectionProposee: !!selection,
    lignes: priced,
    totalProduits: products,
    remiseOffre: discounts.offer,
    codePromo: discounts.code ? ("error" in discounts.code ? { erreur: discounts.code.error } : { code: discounts.code.code, remise: codeDiscount, detail: discounts.code.label }) : null,
    livraison: delivery,
    totalAPayer: total,
    totalDefinitif: remise === "RETRAIT" || (remise === "LIVRAISON" && typeof delivery.frais === "number" && !(balanceCode && fee > 0)),
    ...(balanceCode && fee > 0 ? { noteCode: "Le solde restant de la carte cadeau ou de l'avoir peut aussi couvrir la livraison : le total exact s'affiche sur la commande." } : {}),
    articlesIndisponibles: priced.filter((l) => !l.disponible).map((l) => `${l.produit} (${l.format}) : ${l.disponibilite}`),
  };
}

/** Commande du panier, après confirmation. */
export async function orderCart(ctx: ShopCartContext, args: Args) {
  if (ctx.order) return { erreur: `La commande ${ctx.order.numero} vient déjà d'être passée.`, lienPaiement: `/commande/${ctx.order.id}` };
  if (args.confirme !== true) return { erreur: "Le client n'a pas confirmé : fais le récapitulatif avec voir_panier et demande « Je valide la commande ? »." };
  if (!ctx.cart.length) return { erreur: "Le panier est vide." };
  const name = str(args.nom, 120);
  const phone = str(args.telephone, 30);
  if (name.length < 2) return { erreur: "Demande le prénom et le nom du client." };
  if (phone.replace(/\D/g, "").length < 8) return { erreur: "Demande un numéro de téléphone valide (WhatsApp de préférence)." };
  const mode = ctx.locale === "en" ? "RETRAIT" : str(args.remise) === "LIVRAISON" ? "LIVRAISON" : "RETRAIT";
  const address = str(args.adresse, 300);

  const priced = await priceLines(ctx.cart);
  const missing = priced.filter((l) => !l.disponible);
  if (missing.length) return { erreur: `Articles à retirer ou à réserver d'abord : ${missing.map((l) => `${l.produit} (${l.format}) : ${l.disponibilite}`).join(" ; ")}.` };
  const items: CheckoutItem[] = priced.map((l) => ({ productId: l.produitId, productName: l.produit, volumeLabel: l.format, price: l.prixUnitaire!, quantity: l.quantite }));

  let delivery: Parameters<typeof placeOrder>[6] = { mode: "RETRAIT" };
  if (mode === "LIVRAISON") {
    if (!address) return { erreur: "Demande le quartier et un repère pour le livreur." };
    const point = await geocodeFuzzy(address).catch(() => null);
    if (!point) return { erreur: "Adresse introuvable : demande un quartier plus précis, ou propose la remise par le revendeur." };
    delivery = { mode: "LIVRAISON", lat: point.lat, lng: point.lng, approx: true, place: point.label };
  }

  try {
    const id = await placeOrder(
      { name, phone, address: address || undefined },
      items,
      ctx.consultantId,
      true,
      false,
      "",
      delivery,
      false,
      { couponCode: str(args.codePromo, 40), channel: "Conseillère IA du site", ...(ctx.rateKey ? { rateKey: ctx.rateKey } : {}) }
    );
    const order = await prisma.order.findUnique({ where: { id }, select: { total: true, deliveryFee: true, discountAmount: true, offerTitle: true, consultant: { select: { name: true } } } });
    ctx.order = { id, numero: id.slice(-8).toUpperCase(), total: order?.total ?? 0 };
    ctx.cart = [];
    return {
      commandeCreee: true,
      numero: ctx.order.numero,
      total: order?.total,
      fraisLivraison: order?.deliveryFee || 0,
      remise: order?.discountAmount ? { detail: order.offerTitle, montant: order.discountAmount } : null,
      revendeur: order?.consultant?.name ?? null,
      livraison: mode === "LIVRAISON" ? "Position estimée à partir de l'adresse : le livreur appelle le client pour le repère." : "Remise par le revendeur JAMAAL, qui contacte le client.",
      lienPaiement: `/commande/${id}`,
      lienSuivi: `/suivi/${id}`,
    };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : "Commande impossible pour le moment." };
  }
}

export async function runShopCartTool(ctx: ShopCartContext, name: string, args: Args): Promise<Record<string, unknown> | null> {
  try {
    if (name === "modifier_panier") return { resultat: await changeCart(ctx, "set", args ?? {}) };
    if (name === "voir_panier") return { resultat: await quoteCart(ctx, args ?? {}) };
    if (name === "passer_commande") return { resultat: await orderCart(ctx, args ?? {}) };
    return null;
  } catch (e) {
    console.error("[assistant boutique] panier", name, e);
    return { erreur: "opération impossible pour le moment" };
  }
}

const MONEY_KEYS = new Set(["prix", "prixUnitaire", "sousTotal", "totalProduits", "totalAPayer", "frais", "total", "montant", "remise", "fraisLivraison", "prixDuCoffret"]);

/**
 * Version anglaise (GMD) ou arabe (MRU) : ajoute à côté de chaque montant en FCFA son affichage dans
 * la monnaie du visiteur (« prixAffiche »), calculé ici et non par l'IA.
 */
export function withDisplayPrices<T>(value: T, format: (xof: number) => string): T {
  if (Array.isArray(value)) return value.map((v) => withDisplayPrices(v, format)) as T;
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = withDisplayPrices(v, format);
    if (MONEY_KEYS.has(k) && typeof v === "number" && Number.isFinite(v)) out[`${k}Affiche`] = format(v);
  }
  return out as T;
}
