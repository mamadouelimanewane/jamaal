"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "./auth-guard";
import { logActivity } from "@/lib/activity-log";
import { formatPrice } from "@/lib/currency";
import { adjustedCredit, nextReference, notifyResellerOfCredit, parseItems, resellerDebt } from "@/lib/goods-credit";

export type GoodsCreditState = { ok: boolean; error?: string; message?: string; id?: string };

const money = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[\s. ]/g, "").replace(",", ".")) || 0);
function refresh(id?: string) {
  revalidatePath("/admin/credits-revendeurs");
  if (id) revalidatePath(`/admin/credits-revendeurs/${id}`);
  revalidatePath("/admin/mes-credits");
}

/** Octroi d'un crédit de marchandises à un revendeur. */
export async function grantGoodsCredit(_prev: GoodsCreditState, fd: FormData): Promise<GoodsCreditState> {
  const session = await requireAdmin("revendeurs");
  const consultantId = String(fd.get("consultantId") ?? "");
  const consultant = consultantId ? await prisma.consultant.findUnique({ where: { id: consultantId }, select: { id: true, name: true } }) : null;
  if (!consultant) return { ok: false, error: "Choisissez le revendeur." };

  let items = [] as ReturnType<typeof parseItems>;
  try {
    items = parseItems(JSON.parse(String(fd.get("items") ?? "[]")));
  } catch {
    items = [];
  }
  const itemsTotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const amount = money(fd.get("amount")) || itemsTotal;
  if (amount < 100) return { ok: false, error: "Indiquez le montant des marchandises confiées (au moins 100 F), ou ajoutez les produits." };
  if (amount > 100_000_000) return { ok: false, error: "Montant trop élevé." };
  const dueRaw = String(fd.get("dueDate") ?? "");
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? new Date(`${dueRaw}T23:59:00`) : null;
  const notes = String(fd.get("notes") ?? "").trim().slice(0, 500) || null;

  let created: { id: string; reference: string } | null = null;
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    try {
      created = await prisma.$transaction(async (tx) => {
        const reference = await nextReference(tx);
        return tx.goodsCredit.create({ data: { reference, consultantId, amount, balance: amount, items, dueDate, notes, createdById: session.user?.id ?? null }, select: { id: true, reference: true } });
      });
    } catch (e) {
      if ((e as { code?: string })?.code !== "P2002") throw e;
    }
  }
  if (!created) return { ok: false, error: "Réessayez : la référence n'a pas pu être attribuée." };
  await logActivity(session, `Crédit marchandises ${created.reference} : ${formatPrice(amount)} à ${consultant.name}`, "GoodsCredit", created.id);
  const debt = await resellerDebt(consultantId);
  await notifyResellerOfCredit(
    consultantId,
    "Crédit marchandises accordé",
    `JAMAAL vous a confié ${formatPrice(amount)} de marchandises à crédit (${created.reference}). Vos ventes payées seront défalquées automatiquement. Total dû : ${formatPrice(debt)}.`,
  );
  refresh(created.id);
  return { ok: true, id: created.id, message: `${created.reference} accordé : ${formatPrice(amount)} à ${consultant.name}.` };
}

/** Versement direct du revendeur (espèces à l'agence, Wave…) sur un crédit. */
export async function repayGoodsCredit(_prev: GoodsCreditState, fd: FormData): Promise<GoodsCreditState> {
  const session = await requireAdmin("revendeurs");
  const id = String(fd.get("creditId") ?? "");
  const amount = money(fd.get("amount"));
  const note = String(fd.get("note") ?? "").trim().slice(0, 200) || null;
  if (amount <= 0) return { ok: false, error: "Indiquez le montant versé." };
  const r = await prisma.$transaction(async (tx) => {
    const c = await tx.goodsCredit.findUnique({ where: { id }, select: { balance: true, status: true, reference: true, consultantId: true } });
    if (!c) return { error: "Crédit introuvable." };
    if (c.status !== "EN_COURS") return { error: "Ce crédit n'est plus en cours." };
    if (amount > c.balance) return { error: `Le versement dépasse le reste dû (${formatPrice(c.balance)}).` };
    const after = c.balance - amount;
    await tx.goodsCreditDeduction.create({ data: { creditId: id, kind: "VERSEMENT", amount, balanceBefore: c.balance, balanceAfter: after, note, createdById: session.user?.id ?? null } });
    await tx.goodsCredit.update({ where: { id }, data: { balance: after, repaid: { increment: amount }, ...(after === 0 ? { status: "SOLDE", closedAt: new Date() } : {}) } });
    return { reference: c.reference, consultantId: c.consultantId, after };
  });
  if ("error" in r) return { ok: false, error: r.error };
  await logActivity(session, `Versement ${formatPrice(amount)} sur ${r.reference}`, "GoodsCredit", id);
  await notifyResellerOfCredit(r.consultantId, "Crédit marchandises : versement reçu", `Versement de ${formatPrice(amount)} enregistré sur ${r.reference}. Reste dû sur ce crédit : ${formatPrice(r.after)}.`);
  refresh(id);
  return { ok: true, message: `Versement enregistré. Reste dû : ${formatPrice(r.after)}.` };
}

/** Défalcation manuelle d'articles vendus ou remis, depuis la fiche admin du crédit. */
export async function deductGoodsCreditManually(_prev: GoodsCreditState, fd: FormData): Promise<GoodsCreditState> {
  const session = await requireAdmin("revendeurs");
  const id = String(fd.get("creditId") ?? "");
  const itemIndex = Math.floor(Number(fd.get("itemIndex")));
  const quantity = Math.floor(Number(fd.get("quantity")));
  const note = String(fd.get("note") ?? "").trim().slice(0, 200);
  if (!Number.isInteger(itemIndex) || itemIndex < 0 || !Number.isInteger(quantity) || quantity <= 0) return { ok: false, error: "Choisissez un produit et une quantité valide." };
  const result = await prisma.$transaction(async (tx) => {
    const c = await tx.goodsCredit.findUnique({ where: { id }, select: { balance: true, status: true, items: true, reference: true, consultantId: true } });
    if (!c) return { error: "Crédit introuvable." };
    if (c.status !== "EN_COURS") return { error: "Ce crédit n'est plus en cours." };
    const items = parseItems(c.items);
    const item = items[itemIndex];
    if (!item || quantity > item.qty) return { error: "La quantité demandée dépasse le stock restant sur ce crédit." };
    const amount = Math.min(c.balance, item.unitPrice * quantity);
    if (amount <= 0) return { error: "Ce crédit n'a plus de solde à défalquer." };
    const before = c.balance;
    const after = before - amount;
    const next = items.map((x, i) => i === itemIndex ? { ...x, qty: x.qty - quantity } : x).filter((x) => x.qty > 0);
    await tx.goodsCreditDeduction.create({ data: { creditId: id, kind: "VENTE", amount, balanceBefore: before, balanceAfter: after, createdById: session.user?.id ?? null, note: `Vente manuelle · ${item.name} ×${quantity}${note ? ` · ${note}` : ""}` } });
    await tx.goodsCredit.update({ where: { id }, data: { balance: after, repaid: { increment: amount }, items: next as import("@prisma/client").Prisma.InputJsonValue, ...(after === 0 ? { status: "SOLDE", closedAt: new Date() } : {}) } });
    return { reference: c.reference, consultantId: c.consultantId, amount, after, productName: item.name };
  });
  if ("error" in result) return { ok: false, error: result.error };
  await logActivity(session, `Défalqué manuellement ${result.productName} ×${quantity} (${formatPrice(result.amount)}) sur ${result.reference}`, "GoodsCredit", id);
  await notifyResellerOfCredit(result.consultantId, "Crédit marchandises mis à jour", `${quantity} × ${result.productName} : ${formatPrice(result.amount)} défalqués de ${result.reference}. Reste dû : ${formatPrice(result.after)}.`);
  refresh(id);
  return { ok: true, message: `${quantity} article(s) défalqué(s) · ${formatPrice(result.amount)} retirés du solde.` };
}

/** Annulation d'un crédit (marchandises rendues, erreur de saisie). */
export async function cancelGoodsCredit(_prev: GoodsCreditState, fd: FormData): Promise<GoodsCreditState> {
  const session = await requireAdmin("revendeurs");
  const id = String(fd.get("creditId") ?? "");
  const note = String(fd.get("note") ?? "").trim().slice(0, 200);
  if (note.length < 3) return { ok: false, error: "Indiquez le motif (ex. marchandises rendues)." };
  const r = await prisma.$transaction(async (tx) => {
    const c = await tx.goodsCredit.findUnique({ where: { id }, select: { balance: true, status: true, reference: true, consultantId: true } });
    if (!c) return { error: "Crédit introuvable." };
    if (c.status !== "EN_COURS") return { error: "Ce crédit n'est plus en cours." };
    await tx.goodsCreditDeduction.create({ data: { creditId: id, kind: "ANNULATION_CREDIT", amount: c.balance, balanceBefore: c.balance, balanceAfter: 0, note, createdById: session.user?.id ?? null } });
    await tx.goodsCredit.update({ where: { id }, data: { balance: 0, status: "ANNULE", closedAt: new Date() } });
    return { reference: c.reference, consultantId: c.consultantId };
  });
  if ("error" in r) return { ok: false, error: r.error };
  await logActivity(session, `Crédit ${r.reference} annulé : ${note}`, "GoodsCredit", id);
  await notifyResellerOfCredit(r.consultantId, "Crédit marchandises annulé", `Le crédit ${r.reference} a été annulé (${note}).`);
  refresh(id);
  return { ok: true, message: "Crédit annulé." };
}

/**
 * Modification d'un crédit par l'admin : montant confié, échéance, note, lot de produits.
 * Le déjà remboursé est conservé ; le reste dû est recalculé et la modification est inscrite au journal.
 */
export async function updateGoodsCredit(_prev: GoodsCreditState, fd: FormData): Promise<GoodsCreditState> {
  const session = await requireAdmin("revendeurs");
  const id = String(fd.get("creditId") ?? "");
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 200);
  if (reason.length < 3) return { ok: false, error: "Indiquez le motif de la modification." };
  let items = [] as ReturnType<typeof parseItems>;
  try {
    items = parseItems(JSON.parse(String(fd.get("items") ?? "[]"))).filter((i) => i.qty > 0);
  } catch {
    return { ok: false, error: "Lot de produits illisible : rechargez la page." };
  }
  const newAmount = money(fd.get("amount"));
  const dueRaw = String(fd.get("dueDate") ?? "");
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? new Date(`${dueRaw}T23:59:00`) : null;
  const notes = String(fd.get("notes") ?? "").trim().slice(0, 500) || null;

  const r = await prisma.$transaction(async (tx) => {
    const c = await tx.goodsCredit.findUnique({ where: { id }, select: { amount: true, repaid: true, balance: true, status: true, reference: true, consultantId: true, dueDate: true, notes: true, items: true } });
    if (!c) return { error: "Crédit introuvable." };
    if (c.status === "ANNULE") return { error: "Un crédit annulé ne peut plus être modifié." };
    const adj = adjustedCredit(c, newAmount);
    if ("error" in adj) return { error: adj.error };
    const changes: string[] = [];
    if (newAmount !== c.amount) changes.push(`montant confié ${formatPrice(c.amount)} → ${formatPrice(newAmount)}`);
    const oldDue = c.dueDate?.toISOString().slice(0, 10) ?? "";
    const newDue = dueDate?.toISOString().slice(0, 10) ?? "";
    if (oldDue !== newDue) changes.push(newDue ? `échéance ${dueDate!.toLocaleDateString("fr-FR")}` : "échéance retirée");
    if ((c.notes ?? null) !== notes) changes.push("note");
    if (JSON.stringify(parseItems(c.items)) !== JSON.stringify(items)) changes.push("lot de produits");
    if (!changes.length) return { error: "Aucun changement." };
    const status = adj.balance === 0 ? "SOLDE" : "EN_COURS";
    await tx.goodsCreditDeduction.create({
      data: { creditId: id, kind: "AJUSTEMENT", amount: -adj.delta, balanceBefore: c.balance, balanceAfter: adj.balance, note: `${changes.join(" · ")} · motif : ${reason}`, createdById: session.user?.id ?? null },
    });
    await tx.goodsCredit.update({
      where: { id },
      data: {
        amount: newAmount,
        balance: adj.balance,
        dueDate,
        notes,
        items: items as import("@prisma/client").Prisma.InputJsonValue,
        status,
        closedAt: status === "SOLDE" ? (c.status === "SOLDE" ? undefined : new Date()) : null,
      },
    });
    return { reference: c.reference, consultantId: c.consultantId, balance: adj.balance, amountChanged: newAmount !== c.amount, changes };
  });
  if ("error" in r) return { ok: false, error: r.error };
  await logActivity(session, `Crédit ${r.reference} modifié : ${r.changes.join(", ")} (${reason})`, "GoodsCredit", id);
  if (r.amountChanged) {
    await notifyResellerOfCredit(r.consultantId, "Crédit marchandises modifié", `Le crédit ${r.reference} a été modifié par JAMAAL (${reason}). Reste dû sur ce crédit : ${formatPrice(r.balance)}. Total dû : ${formatPrice(await resellerDebt(r.consultantId))}.`);
  }
  refresh(id);
  return { ok: true, message: `Crédit modifié. Reste dû : ${formatPrice(r.balance)}.` };
}
