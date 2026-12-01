/**
 * Changement de statut d'une commande et ses effets (commissions, part du livreur, stock,
 * notifications). Module serveur ordinaire : l'appelant vérifie les droits (admin du back-office,
 * livreur, ou admin reconnu sur WhatsApp).
 */
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notifyConsultantOfDelivery } from "@/lib/notifications";
import { cancelCommissionsForOrder, runPayoutsForOrder } from "@/lib/payouts/engine";
import { recordLivreurEarning } from "@/lib/delivery-engine";
import { syncOrderStock, takeOrderStock } from "@/lib/stock";
import { notifyOrderUpdate } from "@/lib/whatsapp/order-notify";
import { trackEvent } from "@/lib/analytics";
import { statusChangeError } from "@/lib/orders/payment-rules";
import { safeReverse } from "@/lib/goods-credit";
import { refundCancelledOrderToAvoir } from "@/lib/customer-wallet";

function later(task: () => Promise<unknown>) {
  try {
    after(task);
  } catch {
    void task().catch(() => {});
  }
}

/** Commissions du réseau : versées à la livraison (si choisi), annulées si la commande l'est. */
async function onOrderStatusChanged(id: string, status: OrderStatus) {
  if (status === "LIVREE") {
    // Livraison JAMAAL marquée livrée depuis la fiche commande : on clôt aussi l'étape de livraison.
    const closed = await prisma.order.updateMany({
      where: { id, deliveryMode: "LIVRAISON_JAMAAL", deliveryStatus: { not: "LIVREE" } },
      data: { deliveryStatus: "LIVREE", deliveredAt: new Date() },
    });
    if (closed.count) await prisma.deliveryEvent.create({ data: { orderId: id, status: "LIVREE", note: "Marquée livrée par l'équipe JAMAAL" } });
    later(async () => {
      await runPayoutsForOrder(id);
      await recordLivreurEarning(id).catch((e) => console.error("[livraison] part livreur", id, e));
    });
  }
  if (status === "ANNULEE") {
    await cancelCommissionsForOrder(id);
    await safeReverse(id);
  }
  // Paiement à la livraison : livrée = payée, les articles sortent du stock.
  if (status === "LIVREE") await takeOrderStock(id);
  // Stock : remis à l'annulation, repris si la commande est réactivée (une seule fois).
  await syncOrderStock(id);
}

function refresh(id: string) {
  try {
    revalidatePath("/admin/stocks");
    revalidatePath("/admin/commandes");
    revalidatePath(`/admin/commandes/${id}`);
  } catch {
    // Hors requête (tâche de fond) : rien à rafraîchir.
  }
}

/** Statut refusé par la règle du paiement : message à montrer tel quel. */
export class OrderStatusError extends Error {}

export async function setOrderStatus(id: string, status: OrderStatus): Promise<void> {
  const before = await prisma.order.findUnique({ where: { id }, select: { status: true, paymentMethod: true, paymentStatus: true, depositPaidAt: true, installmentsPaid: true, isReservation: true } });
  if (before?.status === status) {
    // Reprendre le crédit si une annulation précédente s'est arrêtée après le changement de statut.
    if (status === "ANNULEE") {
      if (before.isReservation) {
        const { cancelReservation } = await import("@/lib/orders/reservation-cancel");
        await cancelReservation(id, { byCustomer: false });
      } else {
        await refundCancelledOrderToAvoir(id);
      }
    }
    return;
  }
  // « Non payée », « En attente » et « Confirmée » suivent le paiement (lib/orders/payment-rules).
  const refused = before ? statusChangeError(before, status) : null;
  if (refused) throw new OrderStatusError(refused);

  // Une réservation suit son parcours d'annulation dédié (règles de pénalité et avoir client).
  if (status === "ANNULEE" && before?.isReservation) {
    const { cancelReservation } = await import("@/lib/orders/reservation-cancel");
    const result = await cancelReservation(id, { byCustomer: false });
    if (!result.ok) throw new OrderStatusError(result.error);
    notifyOrderUpdate(id, status);
    refresh(id);
    return;
  }

  await prisma.order.update({ where: { id }, data: { status } });
  if (before && status === "LIVREE" && before.status !== status && before.paymentMethod === "A_LA_LIVRAISON" && before.paymentStatus !== "PAYE") {
    await trackEvent({ name: "payment_confirmed", orderId: id, path: "/commande" });
  }
  if (before && before.status !== status) await prisma.orderStatusHistory.create({ data: { orderId: id, status } }).catch(() => {});
  if (status === "LIVREE") await notifyConsultantOfDelivery(id);
  await onOrderStatusChanged(id, status);
  if (status === "ANNULEE") await refundCancelledOrderToAvoir(id);
  if (status !== "EN_ATTENTE" && status !== "NON_PAYEE" && before?.status !== status) notifyOrderUpdate(id, status);
  refresh(id);
}
