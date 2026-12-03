"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Search, Trash2 } from "lucide-react";
import { updateGoodsCredit, type GoodsCreditState } from "@/lib/actions/goods-credit";
import { searchProductsForOrder, type ProductSearchResult } from "@/lib/actions/product-search";
import { isUnsoldFormat } from "@/lib/price-from";
import type { CreditItem } from "@/lib/goods-credit";

type Line = CreditItem & { key: string };

const fmt = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const field = "w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10";

/** « Modifier le crédit » : montant confié, échéance, note et lot de produits, avec motif obligatoire. */
export function GoodsCreditEditForm({
  credit,
  startOpen = false,
}: {
  credit: { id: string; amount: number; repaid: number; balance: number; dueDate: string | null; notes: string | null; items: CreditItem[] };
  startOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [amount, setAmount] = useState(String(credit.amount));
  const [lines, setLines] = useState<Line[]>(() => credit.items.map((i, k) => ({ ...i, key: `l${k}` })));
  const [pq, setPq] = useState("");
  const [hits, setHits] = useState<ProductSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [state, action, pending] = useActionState(async (prev: GoodsCreditState, fd: FormData) => {
    const r = await updateGoodsCredit(prev, fd);
    if (r.ok) {
      setOpen(false);
      // Retour à la fiche (sans « ?modifier=1 »), avec le message de confirmation.
      router.replace(`/admin/credits-revendeurs/${credit.id}?modifie=1`, { scroll: false });
    }
    return r;
  }, { ok: false } as GoodsCreditState);

  useEffect(() => {
    const q = pq.trim();
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      setSearching(true);
      const r = await searchProductsForOrder(q).catch(() => []);
      if (live) {
        setHits(r.slice(0, 6));
        setSearching(false);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [pq]);

  const n = Math.round(Number(amount.replace(/\D/g, "")) || 0);
  const newBalance = n - credit.repaid;
  const linesTotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const upd = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addProduct = (p: ProductSearchResult, format: { label: string; price: number } | null) => {
    const price = format?.price ?? p.regularPrice ?? 0;
    const name = format ? `${p.name} — ${format.label}` : p.name;
    setLines((ls) => {
      const same = ls.find((l) => l.productId === p.id && (l.format ?? null) === (format?.label ?? null));
      if (same) return ls.map((l) => (l === same ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, { key: `n${Date.now()}`, productId: p.id, name, format: format?.label ?? null, qty: 1, unitPrice: price }];
    });
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-light">
          <Pencil size={15} /> Modifier le crédit
        </button>
        {state.ok && state.message && <p role="status" className="text-sm text-emerald-800">{state.message}</p>}
      </div>
    );
  }

  return (
    <form action={action} id="modifier" className="space-y-4 rounded-2xl border-2 border-navy/20 bg-white p-5">
      <input type="hidden" name="creditId" value={credit.id} />
      <input type="hidden" name="items" value={JSON.stringify(lines.map(({ productId, name, format, qty, unitPrice }) => ({ productId, name, ...(format ? { format } : {}), qty, unitPrice })))} />
      <div>
        <h2 className="font-semibold text-navy">Modifier le crédit</h2>
        <p className="text-xs text-navy/65">
          Le déjà remboursé ({fmt(credit.repaid)}) ne change pas : le reste dû est recalculé. La modification est inscrite dans l&apos;historique et le revendeur est prévenu si le montant change.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-navy">
          Montant confié (F)
          <input name="amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} className={`${field} mt-1.5 text-base`} />
          <span className={`mt-1 block text-xs font-normal ${newBalance < 0 ? "text-red-700" : "text-navy/70"}`}>
            {newBalance < 0 ? `Inférieur au déjà remboursé (${fmt(credit.repaid)}).` : `Reste dû après modification : ${fmt(newBalance)} (avant : ${fmt(credit.balance)})`}
          </span>
          {lines.length > 0 && linesTotal !== n && (
            <button type="button" onClick={() => setAmount(String(linesTotal + credit.repaid))} className="mt-1 text-xs font-normal text-navy underline">
              Reprendre la valeur du lot restant + déjà remboursé ({fmt(linesTotal + credit.repaid)})
            </button>
          )}
        </label>
        <label className="text-sm font-semibold text-navy">
          Échéance
          <input type="date" name="dueDate" defaultValue={credit.dueDate ?? ""} className={`${field} mt-1.5`} />
        </label>
      </div>

      <label className="block text-sm font-semibold text-navy">
        Note
        <textarea name="notes" maxLength={500} rows={2} defaultValue={credit.notes ?? ""} className={`${field} mt-1.5`} />
      </label>

      <section>
        <p className="text-sm font-semibold text-navy">Lot de produits restant</p>
        <p className="text-xs text-navy/65">Si des produits sont listés, seules leurs ventes remboursent ce crédit.</p>
        {lines.length > 0 && (
          <div className="mt-2 space-y-2">
            {lines.map((l) => (
              <div key={l.key} className="flex flex-wrap items-center gap-2 rounded-xl bg-cream/60 px-3 py-2 text-sm">
                <span className="min-w-[160px] flex-1 font-medium text-navy">{l.name}</span>
                <label className="text-xs text-navy/70">Qté <input type="number" min={1} value={l.qty} onChange={(e) => upd(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })} className="ml-1 w-16 rounded-lg border border-line bg-white px-2 py-1 text-sm" /></label>
                <label className="text-xs text-navy/70">Prix unitaire <input type="number" min={0} value={l.unitPrice} onChange={(e) => upd(l.key, { unitPrice: Math.max(0, Number(e.target.value) || 0) })} className="ml-1 w-28 rounded-lg border border-line bg-white px-2 py-1 text-sm" /></label>
                <span className="w-28 text-right font-semibold text-navy">{fmt(l.qty * l.unitPrice)}</span>
                <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Retirer" className="rounded-lg p-1.5 text-navy/60 hover:bg-white hover:text-red-700"><Trash2 size={15} /></button>
              </div>
            ))}
            <p className="text-right text-sm text-navy/80">Valeur du lot restant : <strong>{fmt(linesTotal)}</strong></p>
          </div>
        )}
        <label className="relative mt-2 block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy/50" />
          <input value={pq} onChange={(e) => { setPq(e.target.value); if (e.target.value.trim().length < 2) setHits([]); }} placeholder="Ajouter un produit au lot : nom, code" className={`${field} pl-9`} />
          {searching && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-navy/50" />}
        </label>
        {hits.length > 0 && (
          <div className="mt-1 divide-y divide-line rounded-xl border border-line bg-white">
            {hits.map((h) => {
              const formats = h.formats.filter((v) => v.label && v.price > 0 && !isUnsoldFormat(v.label));
              return (
                <div key={h.id} className="flex flex-wrap items-center gap-1.5 px-3 py-2">
                  <span className="mr-2 text-sm font-medium text-navy">{h.name}</span>
                  {formats.length ? (
                    formats.map((f) => (
                      <button key={f.label} type="button" onClick={() => addProduct(h, f)} className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-navy hover:border-navy hover:bg-cream">
                        + {f.label} · {fmt(f.price)}
                      </button>
                    ))
                  ) : (
                    <button type="button" onClick={() => addProduct(h, null)} className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-navy hover:border-navy hover:bg-cream">+ {fmt(h.regularPrice ?? 0)}</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <label className="block text-sm font-semibold text-navy">
        Motif de la modification
        <input name="reason" required minLength={3} maxLength={200} placeholder="ex. 5 flacons ajoutés au lot, erreur de saisie du montant" className={`${field} mt-1.5`} />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending || newBalance < 0} className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-light disabled:opacity-50">
          {pending ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-navy underline">Annuler</button>
        {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      </div>
    </form>
  );
}
