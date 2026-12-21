import { NextResponse } from "next/server";

import { omPayConfigured } from "@/lib/payment/om-pay";

/** Le retour ne prouve pas le paiement. La validation reste manuelle. */
export async function POST() {
  if (omPayConfigured()) return NextResponse.json({ received: true, reconciled: false }, { status: 202 });
  return NextResponse.json(
    { error: "Orange Money n’est pas encore activé. Notification non traitée." },
    { status: 503 }
  );
}

/** Sonde informative, sans validation de paiement. */
export async function GET() {
  return NextResponse.json({ active: omPayConfigured(), reconciliation: "manual", provider: "orange_money" }, { status: omPayConfigured() ? 200 : 503 });
}
