"use client";

import { useActionState, useState } from "react";
import { cancelGoodsCredit, deductGoodsCreditManually, repayGoodsCredit, type GoodsCreditState } from "@/lib/actions/goods-credit";
import type { CreditItem } from "@/lib/goods-credit";

const field = "rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-navy";

/** Versement direct du revendeur et annulation d'un crédit en cours. */
export function GoodsCreditActions({ creditId, balance, items }: { creditId: string; balance: number; items: CreditItem[] }) {
  const [rState, repay, rPending] = useActionState(repayGoodsCredit, { ok: false } as GoodsCreditState);
  const [dState, deduct, dPending] = useActionState(deductGoodsCreditManually, { ok: false } as GoodsCreditState);
  const [cState, cancel, cPending] = useActionState(cancelGoodsCredit, { ok: false } as GoodsCreditState);
  const [showCancel, setShowCancel] = useState(false);
  return (
    <div className="space-y-4">
      {items.length > 0 && <form action={deduct} className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <input type="hidden" name="creditId" value={creditId} />
        <h2 className="font-semibold text-amber-950">Défalquer une vente manuellement</h2>
        <p className="mt-1 text-xs text-amber-950/75">Retire la quantité du lot restant et déduit sa valeur du solde du crédit.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1 text-xs font-medium text-navy/80">Produit
            <select name="itemIndex" required className={`${field} mt-1 block w-full`}>
              {items.map((item, i) => <option key={`${item.productId ?? item.name}-${item.format ?? ""}-${i}`} value={i}>{item.name}{item.format ? ` · ${item.format}` : ""} · {item.qty} restant(s) · {item.unitPrice.toLocaleString("fr-FR")} F/u</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-navy/80">Quantité<input type="number" name="quantity" min={1} max={Math.max(...items.map((x) => x.qty))} defaultValue={1} required className={`${field} mt-1 block w-24`} /></label>
          <label className="min-w-[180px] flex-1 text-xs font-medium text-navy/80">Motif (facultatif)<input name="note" maxLength={200} placeholder="ex. remise client corrigée" className={`${field} mt-1 block w-full`} /></label>
          <button disabled={dPending} className="rounded-full bg-amber-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{dPending ? "…" : "Défalquer"}</button>
        </div>
        {dState.error && <p role="alert" className="mt-2 text-sm text-red-700">{dState.error}</p>}
        {dState.ok && <p role="status" className="mt-2 text-sm text-emerald-800">{dState.message}</p>}
      </form>}
      <form action={repay} className="rounded-2xl border border-line bg-white p-5">
        <input type="hidden" name="creditId" value={creditId} />
        <h2 className="font-semibold text-navy">Enregistrer un versement</h2>
        <p className="text-xs text-navy/65">Le revendeur verse directement (espèces à l&apos;agence, Wave, Orange Money…). Reste dû : {balance.toLocaleString("fr-FR")} F.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-navy/80">Montant (F)<input name="amount" inputMode="numeric" required className={`${field} mt-1 block w-40 text-base`} /></label>
          <label className="min-w-[200px] flex-1 text-xs font-medium text-navy/80">Précision<input name="note" maxLength={200} placeholder="ex. Wave du 19/11" className={`${field} mt-1 block w-full`} /></label>
          <button disabled={rPending} className="rounded-full bg-navy px-5 py-2 text-sm font-semibold text-white hover:bg-navy-light disabled:opacity-50">{rPending ? "…" : "Enregistrer"}</button>
        </div>
        {rState.error && <p role="alert" className="mt-2 text-sm text-red-700">{rState.error}</p>}
        {rState.ok && <p role="status" className="mt-2 text-sm text-emerald-800">{rState.message}</p>}
      </form>
      <div className="rounded-2xl border border-line bg-white p-5">
        {!showCancel ? (
          <button type="button" onClick={() => setShowCancel(true)} className="text-sm font-semibold text-red-700 underline">Annuler ce crédit…</button>
        ) : (
          <form action={cancel}>
            <input type="hidden" name="creditId" value={creditId} />
            <p className="text-sm text-navy/80">Le reste dû passe à 0 et le crédit est fermé (marchandises rendues, erreur de saisie). L&apos;historique est conservé.</p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="min-w-[240px] flex-1 text-xs font-medium text-navy/80">Motif<input name="note" required minLength={3} maxLength={200} placeholder="ex. marchandises rendues le 19/11" className={`${field} mt-1 block w-full`} /></label>
              <button disabled={cPending} className="rounded-full bg-red-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{cPending ? "…" : "Confirmer l'annulation"}</button>
              <button type="button" onClick={() => setShowCancel(false)} className="text-sm text-navy underline">Retour</button>
            </div>
            {cState.error && <p role="alert" className="mt-2 text-sm text-red-700">{cState.error}</p>}
            {cState.ok && <p role="status" className="mt-2 text-sm text-emerald-800">{cState.message}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
