import { randomUUID } from "node:crypto";
import type { CreatePaymentInput, CreatePaymentResult } from "./types";

/** Activation explicite après configuration et acceptation du rapprochement manuel. */
export function omPayConfigured() {
  return process.env.OM_PAY_MANUAL_RECONCILIATION === "true"
    && !!process.env.OM_PAY_CLIENT_ID?.trim()
    && !!process.env.OM_PAY_CLIENT_SECRET?.trim()
    && /^[1-9]\d{0,14}$/.test(process.env.OM_PAY_MERCHANT_CODE?.trim() ?? "");
}

export const isOmPayRef = (ref?: string | null) => !!ref?.startsWith("ompay:");

/** Prépare une session sur la page de paiement hébergée par Sonatel. */
export async function prepareOmPay(input: CreatePaymentInput): Promise<CreatePaymentResult> {
  if (!omPayConfigured()) throw new Error("Orange Money direct n’est pas configuré.");
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("Montant invalide.");
  const success = new URL(input.successUrl);
  const cancel = new URL(input.cancelUrl);
  if (success.protocol !== "https:" || cancel.origin !== success.origin || cancel.protocol !== "https:") {
    throw new Error("Le paiement Orange Money nécessite une adresse web HTTPS.");
  }
  const tokenResponse = await fetch("https://api.orange-sonatel.com/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.OM_PAY_CLIENT_ID!.trim(),
      client_secret: process.env.OM_PAY_CLIENT_SECRET!.trim(),
      grant_type: "client_credentials",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const tokenData = await tokenResponse.json().catch(() => null) as { access_token?: string } | null;
  if (!tokenResponse.ok || !tokenData?.access_token) throw new Error("Connexion à Orange Money indisponible.");

  const reference = `${input.orderId}~${randomUUID()}`;
  const response = await fetch("https://api.orange-sonatel.com/v1/onlinePayment/prepare", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      merchantCode: Number(process.env.OM_PAY_MERCHANT_CODE),
      sitename: "JAMAAL",
      amount: input.amount,
      urls: {
        cancelUrl: cancel.toString(),
        successUrl: success.toString(),
        callbackUrl: `${success.origin}/api/payment/orange/webhook`,
      },
      reference,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null) as { paymentUrl?: string } | null;
  let url: URL | null = null;
  try { if (data?.paymentUrl) url = new URL(data.paymentUrl); } catch { /* réponse invalide */ }
  if (!response.ok || !url || url.protocol !== "https:" || !(url.hostname === "om-pay.com" || url.hostname.endsWith(".om-pay.com"))) {
    throw new Error("Impossible de préparer le paiement Orange Money. Réessayez plus tard.");
  }
  return { redirect: true, url: url.toString(), externalRef: `ompay:${reference}` };
}
