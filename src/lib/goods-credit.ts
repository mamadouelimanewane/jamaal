/**
 * Crédits de marchandises des revendeurs.
 * L'admin confie des marchandises à crédit (Admin › Crédits revendeurs). Chaque vente du revendeur payée à JAMAAL
 * (en ligne, « Paiement reçu » ou espèces encaissées par le livreur) est défalquée automatiquement de ce qu'il doit,
 * en commençant par le crédit le plus ancien. Une vente annulée rend son montant au crédit.
 */
import { COLLECT_REF_PREFIX } from "./special-terms";
import type { GoodsCreditStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/currency";

export type CreditItem = { productId?: string | null; name: string; qty: number; unitPrice: number; /** Format confié (« 30 ml »), facultatif. */ format?: string | null };

export const CREDIT_STATUS_LABELS: Record<GoodsCreditStatus, string> = { EN_COURS: "En cours", SOLDE: "Soldé", ANNULE: "Annulé" };
export const ENTRY_LABELS: Record<string, string> = {
  VENTE: "Vente défalquée",
  VERSEMENT: "Versement",
  ANNULATION_VENTE: "Vente annulée (rendue au crédit)",
  ANNULATION_CREDIT: "Crédit annulé",
  AJUSTEMENT: "Crédit modifié",
};

/**
 * Nouveau solde après modification du montant confié : le déjà remboursé ne change pas.
 * Renvoie une erreur si le montant passe sous ce qui a déjà été remboursé.
 */
export function adjustedCredit(c: { amount: number; repaid: number; balance: number }, newAmount: number): { balance: number; delta: number } | { error: string } {
  if (!Number.isInteger(newAmount) || newAmount < 100) return { error: "Le montant confié doit être d'au moins 100 F." };
  if (newAmount > 100_000_000) return { error: "Montant trop élevé." };
  if (newAmount < c.repaid) return { error: `Le montant ne peut pas être inférieur à ce qui est déjà remboursé (${c.repaid.toLocaleString("fr-FR")} F).` };
  const balance = newAmount - c.repaid;
  return { balance, delta: balance - c.balance };
}

export function parseItems(v: unknown): CreditItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => x as Partial<CreditItem>)
    .filter((x) => x && typeof x.name === "string" && x.name.trim())
    .map((x) => ({
      productId: x.productId || null,
      name: String(x.name).slice(0, 120),
      qty: Math.max(0, Math.round(Number(x.qty) || 0)),
      unitPrice: Math.max(0, Math.round(Number(x.unitPrice) || 0)),
      ...(typeof x.format === "string" && x.format.trim() ? { format: x.format.trim().slice(0, 60) } : {}),
    }));
}

type OrderForCredit = { total: number; deliveryFee: number; items: { productId: string | null; price: number; quantity: number; volumeLabel?: string | null }[] };

/** « 70 ml », « 70ml », « 70 ML » : même format. */
const normFormat = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\s+/g, "");

/** La ligne de commande correspond-elle à un produit confié (et à son format, s'il est précisé) ? */
function lineMatches(items: CreditItem[], line: OrderForCredit["items"][number]) {
  return items.some((i) => i.productId && i.productId === line.productId && (!i.format || normFormat(i.format) === normFormat(line.volumeLabel)));
}
type CreditForAlloc = { id: string; balance: number; items: CreditItem[] };

function consumedForSale(items: CreditItem[], orderItems: OrderForCredit["items"], amount: number): CreditItem[] {
  let left = Math.max(0, amount);
  const used: CreditItem[] = [];
  for (const creditItem of items) {
    if (left <= 0 || !creditItem.productId || creditItem.qty <= 0) continue;
    for (const line of orderItems) {
      if (left <= 0 || !lineMatches([creditItem], line) || line.price <= 0) continue;
      const qty = Math.min(creditItem.qty - used.filter((x) => x.productId === creditItem.productId && normFormat(x.format) === normFormat(creditItem.format)).reduce((s, x) => s + x.qty, 0), Math.ceil(left / line.price));
      if (qty <= 0) continue;
      const take = Math.min(left, qty * line.price);
      const previous = used.find((x) => x.productId === creditItem.productId && normFormat(x.format) === normFormat(creditItem.format));
      if (previous) previous.qty += qty;
      else used.push({ ...creditItem, qty });
      left = Math.max(0, left - take);
    }
  }
  return used;
}

function applyItemQuantities(items: CreditItem[], changes: CreditItem[], direction: 1 | -1): CreditItem[] {
  const next = items.map((x) => ({ ...x }));
  for (const change of changes) {
    const i = next.findIndex((x) => (x.productId ?? null) === (change.productId ?? null) && normFormat(x.format) === normFormat(change.format));
    if (i < 0 && direction > 0) next.push({ ...change });
    else if (i >= 0) next[i] = { ...next[i], qty: Math.max(0, next[i].qty + direction * change.qty) };
  }
  return next.filter((x) => x.qty > 0);
}

/** Montant de la vente (hors livraison). */
export const saleAmount = (o: OrderForCredit) => Math.max(0, o.total - (o.deliveryFee ?? 0));

/**
 * Répartit une vente sur les crédits en cours, du plus ancien au plus récent.
 * Un crédit qui liste des produits n'est remboursé que par la vente de ces produits ; sans liste, par toute la vente.
 */
export function allocateSale(order: OrderForCredit, credits: CreditForAlloc[]): { creditId: string; amount: number }[] {
  let left = saleAmount(order);
  const out: { creditId: string; amount: number }[] = [];
  for (const c of credits) {
    if (left <= 0) break;
    if (c.balance <= 0) continue;
    const listed = c.items.some((i) => i.productId);
    const eligible = listed
      ? Math.min(left, c.items.reduce((sum, creditItem) => sum + order.items.filter((l) => lineMatches([creditItem], l)).reduce((v, l) => v + l.price * Math.min(l.quantity, creditItem.qty), 0), 0))
      : left;
    const take = Math.min(c.balance, eligible);
    if (take > 0) {
      out.push({ creditId: c.id, amount: take });
      left -= take;
    }
  }
  return out;
}

/** CM-2026-0001 */
export async function nextReference(tx: Prisma.TransactionClient = prisma) {
  const year = new Date().getFullYear();
  const last = await tx.goodsCredit.findFirst({ where: { reference: { startsWith: `CM-${year}-` } }, orderBy: { reference: "desc" }, select: { reference: true } });
  const n = last ? Number(last.reference.split("-")[2]) + 1 : 1;
  return `CM-${year}-${String(n).padStart(4, "0")}`;
}

async function notifyReseller(consultantId: string, title: string, message: string, orderId?: string | null) {
  const user = await prisma.user.findFirst({ where: { consultantId }, select: { id: true } });
  if (!user) return;
  await prisma.notification.create({ data: { userId: user.id, title, message, ...(orderId ? { orderId } : {}) } }).catch(() => {});
}

/** Dette totale d'un revendeur (crédits en cours). */
export async function resellerDebt(consultantId: string) {
  const a = await prisma.goodsCredit.aggregate({ where: { consultantId, status: "EN_COURS" }, _sum: { balance: true } });
  return a._sum.balance ?? 0;
}

/**
 * Une vente fait-elle baisser le crédit marchandises du revendeur ?
 * Oui si elle est payée à JAMAAL, ou encaissée par le revendeur lui-même (la somme passe alors en « espèces à
 * reverser » dans son wallet : la dette change de forme, elle ne compte pas deux fois). Non si elle est payée avec le
 * solde de son wallet (achat pour lui-même), pas encore payée, ou annulée.
 */
export function countsForCredit(o: { paymentStatus: string; status: string; paymentMethod: string | null; paymentRef: string | null }) {
  if (o.paymentStatus !== "PAYE" || o.status === "ANNULEE") return false;
  if (o.paymentMethod === "WALLET") return (o.paymentRef ?? "").startsWith(COLLECT_REF_PREFIX);
  return true;
}

/** Défalque une vente des crédits du revendeur (voir countsForCredit) ; sans effet si déjà défalquée. */
export async function deductFromGoodsCreditForOrder(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { consultantId: true, paymentStatus: true, paymentMethod: true, paymentRef: true, status: true, total: true, deliveryFee: true, items: { select: { productId: true, price: true, quantity: true, volumeLabel: true } } },
  });
  if (!order?.consultantId || !countsForCredit(order)) return [];
  const consultantId = order.consultantId;
  const events = await prisma.goodsCreditDeduction.findMany({ where: { orderId, kind: { in: ["VENTE", "ANNULATION_VENTE"] } }, orderBy: { createdAt: "asc" }, select: { id: true, creditId: true, kind: true, note: true } });
  const reversed = new Set(events.filter((e) => e.kind === "ANNULATION_VENTE" && e.note?.startsWith("annulation:")).map((e) => e.note!.slice("annulation:".length)));
  const legacyReversals = new Map<string, number>();
  for (const e of events) if (e.kind === "ANNULATION_VENTE" && !e.note?.startsWith("annulation:")) legacyReversals.set(e.creditId, (legacyReversals.get(e.creditId) ?? 0) + 1);
  const saleCounts = new Map<string, number>();
  const activeCreditIds = new Set<string>();
  for (const e of events) {
    if (e.kind !== "VENTE") continue;
    const count = saleCounts.get(e.creditId) ?? 0;
    saleCounts.set(e.creditId, count + 1);
    if (!reversed.has(e.id) && count >= (legacyReversals.get(e.creditId) ?? 0)) activeCreditIds.add(e.creditId);
  }
  const credits = await prisma.goodsCredit.findMany({
    where: { consultantId, status: "EN_COURS", balance: { gt: 0 }, id: { notIn: [...activeCreditIds] } },
    orderBy: { createdAt: "asc" },
    select: { id: true, balance: true, items: true, reference: true },
  });
  if (!credits.length) return [];
  const plan = allocateSale(order, credits.map((c) => ({ id: c.id, balance: c.balance, items: parseItems(c.items) })));
  const applied: { reference: string; amount: number; balanceAfter: number }[] = [];
  for (const p of plan) {
    try {
      const r = await prisma.$transaction(async (tx) => {
        const c = await tx.goodsCredit.findUnique({ where: { id: p.creditId }, select: { balance: true, status: true, reference: true, items: true } });
        if (!c || c.status !== "EN_COURS" || c.balance <= 0) return null;
        const amount = Math.min(p.amount, c.balance);
        const after = c.balance - amount;
        const items = parseItems(c.items);
        const consumed = consumedForSale(items, order.items, amount);
        const remainingItems = applyItemQuantities(items, consumed, -1);
        await tx.goodsCreditDeduction.create({ data: { creditId: p.creditId, kind: "VENTE", orderId, amount, balanceBefore: c.balance, balanceAfter: after, note: `auto-sale:${JSON.stringify(consumed)}` } });
        await tx.goodsCredit.update({ where: { id: p.creditId }, data: { balance: after, repaid: { increment: amount }, items: remainingItems as Prisma.InputJsonValue, ...(after === 0 ? { status: "SOLDE", closedAt: new Date() } : {}) } });
        return { reference: c.reference, amount, balanceAfter: after };
      });
      if (r) applied.push(r);
    } catch (e) {
      // Défalcation déjà faite par un appel concurrent (index unique) : rien à faire.
      if ((e as { code?: string })?.code !== "P2002") throw e;
    }
  }
  if (applied.length) {
    const total = applied.reduce((s, a) => s + a.amount, 0);
    const debt = await resellerDebt(consultantId);
    await notifyReseller(
      consultantId,
      "Crédit marchandises : vente défalquée",
      `${formatPrice(total)} de votre vente (commande ${orderId.slice(-8).toUpperCase()}) ont été défalqués de votre crédit. Reste dû : ${formatPrice(debt)}.${applied.some((a) => a.balanceAfter === 0) ? " Un crédit est soldé." : ""}`,
      orderId,
    );
  }
  return applied;
}

/** Vente annulée : les montants défalqués reviennent sur les crédits concernés. */
export async function reverseGoodsCreditForOrder(orderId: string) {
  const sales = await prisma.goodsCreditDeduction.findMany({ where: { orderId, kind: "VENTE" }, orderBy: { createdAt: "asc" } });
  if (!sales.length) return 0;
  const reversals = await prisma.goodsCreditDeduction.findMany({ where: { orderId, kind: "ANNULATION_VENTE" }, orderBy: { createdAt: "asc" }, select: { creditId: true, note: true } });
  const reversed = new Set(reversals.filter((r) => r.note?.startsWith("annulation:")).map((r) => r.note!.slice("annulation:".length)));
  const legacyCount = new Map<string, number>();
  for (const r of reversals) if (!r.note?.startsWith("annulation:")) legacyCount.set(r.creditId, (legacyCount.get(r.creditId) ?? 0) + 1);
  const seen = new Map<string, number>();
  const active = sales.filter((s) => {
    const n = seen.get(s.creditId) ?? 0;
    seen.set(s.creditId, n + 1);
    return !reversed.has(s.id) && n >= (legacyCount.get(s.creditId) ?? 0);
  });
  let total = 0;
  for (const s of active) {
    await prisma.$transaction(async (tx) => {
      const c = await tx.goodsCredit.findUnique({ where: { id: s.creditId }, select: { balance: true, status: true, items: true } });
      if (!c) return;
      const after = c.balance + s.amount;
      let restore: CreditItem[] = [];
      if (s.note?.startsWith("auto-sale:")) {
        try { restore = parseItems(JSON.parse(s.note.slice("auto-sale:".length))); } catch { restore = []; }
      }
      const items = applyItemQuantities(parseItems(c.items), restore, 1);
      await tx.goodsCreditDeduction.create({ data: { creditId: s.creditId, kind: "ANNULATION_VENTE", orderId, amount: -s.amount, balanceBefore: c.balance, balanceAfter: after, note: `annulation:${s.id}` } });
      await tx.goodsCredit.update({ where: { id: s.creditId }, data: { balance: after, repaid: { decrement: s.amount }, items: items as Prisma.InputJsonValue, ...(c.status === "SOLDE" ? { status: "EN_COURS", closedAt: null } : {}) } });
    });
    total += s.amount;
  }
  return total;
}

/** Après correction d'un produit, annule l'ancienne répartition puis recalcule la vente corrigée. */
export async function reconcileGoodsCreditForOrder(orderId: string) {
  await reverseGoodsCreditForOrder(orderId);
  return deductFromGoodsCreditForOrder(orderId);
}

/** Défalcation sans jamais bloquer un paiement ou une annulation. */
export async function safeDeduct(orderId: string) {
  await deductFromGoodsCreditForOrder(orderId).catch((e) => console.error("[crédit marchandises] défalcation", orderId, e));
}
export async function safeReverse(orderId: string) {
  await reverseGoodsCreditForOrder(orderId).catch((e) => console.error("[crédit marchandises] annulation", orderId, e));
}

export { notifyReseller as notifyResellerOfCredit };
