"use client";

import { useActionState, useState } from "react";
import { Banknote, Bike, Calculator, CircleCheck, CircleAlert, CreditCard, Percent, Plus, Tag, Trash2, Trophy, Truck } from "lucide-react";
import { DeliveryMap } from "@/components/maps/DeliveryMap";
import { quoteForDistance } from "@/lib/delivery";
import {
  productMargin,
  salePriceFromPublic,
  type BusinessModel,
  type DeliveryBracket,
  type PrimeTier,
} from "@/lib/business-model";
import {
  applyCatalogPricingAction,
  saveBusinessModelAction,
  type BusinessModelState,
} from "@/lib/actions/business-model";

const initial: BusinessModelState = { ok: false };
const input =
  "mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base font-medium text-ink outline-none transition focus:border-navy focus:ring-4 focus:ring-navy/10";
const card = "rounded-2xl border border-line bg-white p-5 sm:p-6";
const fcfa = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const pct = (n: number) => `${(n * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
const pts = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** Couleurs de la barre de répartition (distinctes et lisibles sur blanc). */
const SEGMENTS = {
  purchase: { label: "Achat chez Chogan", color: "#8a93ad" },
  seller: { label: "Consultant (vendeur)", color: "#2f6f9f" },
  parrain: { label: "Parrain direct", color: "#6fa3c9" },
  leader: { label: "Leader", color: "#a9c9e2" },
  costs: { label: "Expédition et frais", color: "#d4a93c" },
  foreign: { label: "Partenaire étranger (Europe)", color: "#5b8c5a" },
  local: { label: "Partenaire local", color: "#7a6aa8" },
  net: { label: "Marge JAMAAL", color: "#9b5c4d" },
} as const;

type NumKey =
  | "dispatchMaxActive"
  | "purchasePct"
  | "salePct"
  | "priceRounding"
  | "sellerPct"
  | "sellerParrainPct"
  | "sellerLeaderPct"
  | "sellerConsultantDirectPct"
  | "leaderDirectPct"
  | "sponsorAlonePct"
  | "sponsorSharedPct"
  | "grandSponsorPct"
  | "shippingPct"
  | "miscPct"
  | "foreignPartnerPct"
  | "localPartnerPct"
  | "topSellerBonus"
  | "maxDirectRecruits"
  | "maxParrainsPerLeader"
  | "maxConsultantsPerParrain"
  | "deliveryBaseFee"
  | "deliveryIncludedKm"
  | "deliveryPerKm"
  | "deliveryMaxKm"
  | "deliveryFreeAbove"
  | "livreurSharePct"
  | "livreurMinPay";

function NumberField({
  label,
  name,
  value,
  onChange,
  suffix,
  hint,
  step = "0.5",
}: {
  label: string;
  name: NumKey;
  value: number;
  onChange: (key: NumKey, v: number) => void;
  suffix?: string;
  hint?: string;
  step?: string;
}) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <div className="relative">
        <input
          type="number"
          name={name}
          value={Number.isFinite(value) ? value : ""}
          step={step}
          min={0}
          required
          onChange={(e) => onChange(name, e.target.value === "" ? NaN : Number(e.target.value))}
          className={`${input} ${suffix ? "pr-12" : ""}`}
        />
        {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 pt-0.5 text-sm font-semibold text-navy/70">{suffix}</span>}
      </div>
      {hint && <span className="mt-1.5 block text-xs font-normal text-navy/75">{hint}</span>}
    </label>
  );
}

/** Grille de livraison : une ligne par tranche de distance (prix client, commission livreur, marge JAMAAL). */
function DeliveryGridEditor({ grid, onChange, sharePct }: { grid: DeliveryBracket[]; onChange: (g: DeliveryBracket[]) => void; sharePct: number }) {
  const upd = (i: number, k: keyof DeliveryBracket, v: number) => onChange(grid.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
  const cell = "w-full rounded-lg border border-line bg-white px-2 py-2 text-right text-sm font-medium text-ink outline-none focus:border-navy";
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[440px] text-sm">
          <thead className="bg-cream text-left text-xs uppercase text-navy/75">
            <tr>
              <th className="px-2 py-2">Jusqu&apos;à (km)</th>
              <th className="px-2 py-2">Prix client (F)</th>
              <th className="px-2 py-2">Livreur (F)</th>
              <th className="px-2 py-2 text-right">JAMAAL</th>
              <th className="px-1 py-2"><span className="sr-only">Supprimer</span></th>
            </tr>
          </thead>
          <tbody>
            {grid.map((b, i) => {
              const pay = b.livreur > 0 ? b.livreur : Math.round((b.fee * sharePct) / 100);
              const prev = i ? grid[i - 1].upToKm : 0;
              return (
                <tr key={i} className="border-t border-line">
                  <td className="px-2 py-1.5">
                    <input aria-label={`Tranche ${i + 1} : distance maximale`} type="number" step="0.5" min={0.5} name="gridUpToKm" value={b.upToKm} onChange={(e) => upd(i, "upToKm", Number(e.target.value))} className={cell} />
                    <span className="mt-0.5 block text-[11px] text-navy/60">de {prev.toLocaleString("fr-FR")} à {b.upToKm.toLocaleString("fr-FR")} km</span>
                  </td>
                  <td className="px-2 py-1.5"><input aria-label={`Tranche ${i + 1} : prix client`} type="number" step="100" min={0} name="gridFee" value={b.fee} onChange={(e) => upd(i, "fee", Number(e.target.value))} className={cell} /></td>
                  <td className="px-2 py-1.5"><input aria-label={`Tranche ${i + 1} : commission livreur`} type="number" step="100" min={0} name="gridLivreur" value={b.livreur} onChange={(e) => upd(i, "livreur", Number(e.target.value))} className={cell} />{b.livreur === 0 && <span className="mt-0.5 block text-[11px] text-navy/60">{sharePct} % = {fcfa(pay)}</span>}</td>
                  <td className={`px-2 py-1.5 text-right font-semibold ${b.fee - pay < 0 ? "text-red-700" : "text-ink"}`}>{fcfa(b.fee - pay)}</td>
                  <td className="px-1 py-1.5 text-right">
                    <button type="button" onClick={() => onChange(grid.filter((_, j) => j !== i))} disabled={grid.length <= 1} aria-label={`Supprimer la tranche ${i + 1}`} className="rounded-lg p-1.5 text-navy/60 hover:bg-cream hover:text-red-700 disabled:opacity-30"><Trash2 size={15} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={() => { const last = grid[grid.length - 1]; onChange([...grid, { upToKm: (last?.upToKm ?? 0) + 5, fee: (last?.fee ?? 1000) + 500, livreur: last?.livreur ? last.livreur + 350 : 0 }]); }} className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-semibold text-navy hover:bg-cream">
        <Plus size={15} /> Ajouter une tranche
      </button>
      <p className="mt-1.5 text-xs text-navy/70">Au-delà de la dernière tranche, l&apos;adresse est hors zone. Commission livreur à 0 : la part en % s&apos;applique.</p>
    </div>
  );
}

/** Tableau des scénarios de commission : une ligne par cas (qui vend, qui est au-dessus), une colonne par bénéficiaire. Tout est modifiable. */
function CommissionMatrix({ model, set }: { model: BusinessModel; set: (key: NumKey, v: number) => void }) {
  const rows: { title: string; hint: string; cells: [NumKey | null, NumKey | null, NumKey | null] }[] = [
    { title: "Le Leader vend", hint: "Personne au-dessus de lui.", cells: ["sellerLeaderPct", null, null] },
    { title: "Un Parrain vend", hint: "Son Leader est au-dessus de lui.", cells: ["sellerParrainPct", null, "sponsorAlonePct"] },
    { title: "Un Consultant vend, sous un Parrain", hint: "Chaîne complète : Consultant → Parrain → Leader.", cells: ["sellerPct", "sponsorSharedPct", "grandSponsorPct"] },
    { title: "Un Consultant vend, directement sous un Leader", hint: "Pas de Parrain entre eux.", cells: ["sellerConsultantDirectPct", null, "leaderDirectPct"] },
  ];
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-cream text-left text-xs uppercase text-navy/75">
          <tr>
            <th className="px-3 py-2.5">Scénario</th>
            <th className="px-2 py-2.5 text-center">Vendeur</th>
            <th className="px-2 py-2.5 text-center">Parrain direct</th>
            <th className="px-2 py-2.5 text-center">Leader</th>
            <th className="px-2 py-2.5 text-right">Total versé</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const total = r.cells.reduce((sum, k) => sum + (k && Number.isFinite(model[k]) ? model[k] : 0), 0);
            return (
              <tr key={r.title} className="border-t border-line">
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-ink">{r.title}</p>
                  <p className="text-xs text-navy/65">{r.hint}</p>
                </td>
                {r.cells.map((k, i) => (
                  <td key={i} className="px-2 py-2.5 text-center">
                    {k ? (
                      <span className="relative inline-block">
                        <input
                          type="number"
                          name={k}
                          aria-label={`${r.title} : ${["vendeur", "parrain direct", "leader"][i]} (%)`}
                          value={Number.isFinite(model[k]) ? model[k] : ""}
                          step={0.5}
                          min={0}
                          required
                          onChange={(e) => set(k, e.target.value === "" ? NaN : Number(e.target.value))}
                          className="w-24 rounded-lg border border-line bg-white py-2 pl-2.5 pr-7 text-right text-base font-medium text-ink outline-none focus:border-navy focus:ring-4 focus:ring-navy/10"
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-navy/70">%</span>
                      </span>
                    ) : (
                      <span className="text-navy/40">—</span>
                    )}
                  </td>
                ))}
                <td className="px-2 py-2.5 text-right font-semibold text-ink">{pts(total)} %</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, text, tone }: { icon: typeof Tag; title: string; text: string; tone: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: tone }}>
        <Icon size={19} />
      </span>
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <p className="text-sm text-navy/75">{text}</p>
      </div>
    </div>
  );
}

/** Barre « où va le prix de vente » : la pièce maîtresse de la page. */
function PriceSplit({ margin, publicPrice, model }: { margin: ReturnType<typeof productMargin>; publicPrice: number; model: BusinessModel }) {
  const [sale, purchase, , seller, , , costs, foreign, local, net] = margin.lines.map((l) => Math.abs(l.amount));
  // Chaîne complète : vente d'un Consultant, son Parrain direct et le Leader touchent leur part.
  const parrain = (sale * model.sponsorSharedPct) / 100;
  const leader = (sale * model.grandSponsorPct) / 100;
  const parts = [
    { ...SEGMENTS.purchase, value: purchase },
    { ...SEGMENTS.seller, value: seller },
    { ...SEGMENTS.parrain, value: parrain },
    { ...SEGMENTS.leader, value: leader },
    { ...SEGMENTS.costs, value: costs },
    // Partenaires : pourcentage encore à décider, la ligne est déjà là (0 F tant qu'il n'est pas renseigné).
    { ...SEGMENTS.foreign, label: SEGMENTS.foreign.label + (model.foreignPartnerPct ? "" : " (à définir)"), value: foreign },
    { ...SEGMENTS.local, label: SEGMENTS.local.label + (model.localPartnerPct ? "" : " (à définir)"), value: local },
    ...(margin.net > 0 ? [{ ...SEGMENTS.net, value: net }] : []),
  ];
  const total = Math.max(sale, parts.reduce((s, p) => s + p.value, 0));
  const negative = margin.net < 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-sm text-navy/75">Pour un produit à {fcfa(publicPrice)} chez Chogan, le client paie</p>
          <p className="font-serif-display text-4xl font-semibold text-ink">{fcfa(sale)}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-sm text-navy/75">JAMAAL garde</p>
          <p className={`text-3xl font-semibold ${negative ? "text-red-700" : "text-rose-dark"}`}>
            {fcfa(margin.net)} <span className="text-lg font-medium">({pct(margin.netRateOfSale)})</span>
          </p>
        </div>
      </div>

      <div className="mt-5 flex h-12 overflow-hidden rounded-xl ring-1 ring-line" role="img" aria-label="Répartition du prix de vente">
        {parts.map((p) => {
          const width = total > 0 ? (p.value / total) * 100 : 0;
          return (
            <div key={p.label} className="flex items-center justify-center overflow-hidden text-sm font-semibold text-white" style={{ width: `${width}%`, background: p.color }} title={`${p.label} : ${fcfa(p.value)}`}>
              {width > 9 && <span className="truncate px-1">{Math.round((p.value / sale) * 100)} %</span>}
            </div>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-navy/70">Exemple : vente d&apos;un Consultant (vendeur final), avec son Parrain direct et son Leader.</p>
      <ul className="mt-3 grid gap-y-2 text-sm sm:flex sm:flex-wrap sm:gap-x-7">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 sm:whitespace-nowrap">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="text-navy/85">{p.label}</span>
            <span className="ml-auto font-semibold text-ink sm:ml-0">{fcfa(p.value)}</span>
          </li>
        ))}
      </ul>
      {negative && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          <CircleAlert size={18} /> Avec ces réglages, JAMAAL perd {fcfa(-margin.net)} sur chaque vente.
        </p>
      )}
    </div>
  );
}


type Seller = "Consultant" | "Direct" | "Parrain" | "Leader";

/** Chaîne JAMAAL → Leader → Parrain direct → Consultant : qui touche quoi selon le vendeur. */
function CommissionChain({ sale, net, model }: { sale: number; net: number; model: BusinessModel }) {
  const [seller, setSeller] = useState<Seller>("Consultant");
  const amount = (rate: number) => (sale * rate) / 100;
  // Part réseau non distribuée (pas de parrain au-dessus du vendeur) : elle reste à JAMAAL.
  const fullEnvelope = model.sponsorSharedPct + model.grandSponsorPct;
  const rates: Record<"Leader" | "Parrain" | "Consultant", { rate: number; role: string } | null> =
    seller === "Consultant"
      ? { Leader: { rate: model.grandSponsorPct, role: "sur la vente de son Consultant" }, Parrain: { rate: model.sponsorSharedPct, role: "parrain direct du vendeur" }, Consultant: { rate: model.sellerPct, role: "vend" } }
      : seller === "Direct"
        ? { Leader: { rate: model.leaderDirectPct, role: "sur la vente de son Consultant (sans Parrain)" }, Parrain: null, Consultant: { rate: model.sellerConsultantDirectPct, role: "vend" } }
      : seller === "Parrain"
        ? { Leader: { rate: model.sponsorAlonePct, role: "parrain direct du vendeur" }, Parrain: { rate: model.sellerParrainPct, role: "vend" }, Consultant: null }
        : { Leader: { rate: model.sellerLeaderPct, role: "vend" }, Parrain: null, Consultant: null };
  const paidNetwork = (rates.Leader?.rate ?? 0) + (rates.Parrain?.rate ?? 0) + (rates.Consultant?.rate ?? 0) - model.sellerPct;
  const jamaal = net + amount(fullEnvelope - paidNetwork);
  const steps: { key: string; title: string; detail: string; value: number | null; rate?: number; color: string }[] = [
    { key: "JAMAAL", title: "JAMAAL", detail: "marge après achat, frais et commissions", value: jamaal, color: "#9b5c4d" },
    { key: "Leader", title: "Leader", detail: rates.Leader?.role ?? "", value: rates.Leader ? amount(rates.Leader.rate) : null, rate: rates.Leader?.rate, color: SEGMENTS.leader.color },
    { key: "Parrain", title: "Parrain direct", detail: rates.Parrain?.role ?? "pas dans cette vente", value: rates.Parrain ? amount(rates.Parrain.rate) : null, rate: rates.Parrain?.rate, color: SEGMENTS.parrain.color },
    { key: "Consultant", title: "Consultant (vendeur final)", detail: rates.Consultant?.role ?? "pas dans cette vente", value: rates.Consultant ? amount(rates.Consultant.rate) : null, rate: rates.Consultant?.rate, color: SEGMENTS.seller.color },
  ];

  return (
    <div className="mt-6 rounded-xl border border-line bg-cream/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-ink">La chaîne : qui touche quoi</h3>
        <div className="flex items-center gap-2 text-sm">
          <span className="whitespace-nowrap font-medium text-navy/80">Qui vend ?</span>
          <div className="flex rounded-xl border border-line bg-white p-1 font-semibold" role="group" aria-label="Qui vend ?">
            {(["Consultant", "Direct", "Parrain", "Leader"] as const).map((s) => (
              <button key={s} type="button" onClick={() => setSeller(s)} aria-pressed={seller === s} className={`rounded-lg px-3 py-1.5 transition ${seller === s ? "bg-navy text-white" : "text-navy/80 hover:bg-cream"}`}>
                {s === "Direct" ? "Consultant (sans Parrain)" : s}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-4">
        {steps.map((st, i) => (
          <li key={st.key} className={`relative rounded-xl border bg-white p-3.5 ${st.value === null ? "border-dashed border-line opacity-55" : "border-line"}`}>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: st.color }}>{i + 1}</span>
              <span className="text-sm font-semibold text-ink">{st.title}</span>
            </div>
            <p className="mt-2 text-xl font-semibold text-ink">{st.value === null ? "—" : fcfa(st.value)}</p>
            <p className="text-xs text-navy/75">{st.rate !== undefined ? `${pts(st.rate)} % · ` : ""}{st.detail}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-navy/75">
        {(() => {
          const label = seller === "Direct" ? "Le Consultant (directement sous un Leader)" : `${seller === "Consultant" ? "Le Consultant" : seller === "Parrain" ? "Le Parrain" : "Le Leader"}`;
          const parts = [
            rates.Consultant ? `le Consultant ${pts(rates.Consultant.rate)} %` : null,
            rates.Parrain ? `le Parrain direct ${pts(rates.Parrain.rate)} %` : null,
            rates.Leader ? `le Leader ${pts(rates.Leader.rate)} %` : null,
          ].filter(Boolean);
          const total = (rates.Leader?.rate ?? 0) + (rates.Parrain?.rate ?? 0) + (rates.Consultant?.rate ?? 0);
          return `${label} vend : ${parts.join(", ")}. Total versé au réseau : ${pts(total)} % du prix de vente ; le reste revient à JAMAAL.`;
        })()}
      </p>
    </div>
  );
}

export function BusinessModelEditor({
  model: saved,
  productsWithPublicPrice,
  productsToReprice,
}: {
  model: BusinessModel;
  productsWithPublicPrice: number;
  productsToReprice: number;
}) {
  const [model, setModel] = useState<BusinessModel>(saved);
  const [tiers, setTiers] = useState<PrimeTier[]>(saved.primeTiers);
  const [leaderTiers, setLeaderTiers] = useState<PrimeTier[]>(saved.leaderTeamTiers);
  const [parrainTiers, setParrainTiers] = useState<PrimeTier[]>(saved.parrainTeamTiers);
  const [examplePrice, setExamplePrice] = useState(23_000);
  const [scenarioCost, setScenarioCost] = useState(10);
  const [scenario, setScenario] = useState<"A" | "B">("A");
  const [state, saveAction, saving] = useActionState(saveBusinessModelAction, initial);
  const [priceState, priceAction, pricing] = useActionState(applyCatalogPricingAction, initial);

  const set = (key: NumKey, v: number) => setModel((m) => ({ ...m, [key]: v }));
  const valid = Object.values(model).every((v) => typeof v !== "number" || Number.isFinite(v));
  const live = { ...model, primeTiers: tiers, leaderTeamTiers: leaderTiers, parrainTeamTiers: parrainTiers };

  const a = valid ? productMargin(examplePrice, live) : null;
  const b = valid ? productMargin(examplePrice, live, { costPct: scenarioCost }) : null;
  const shown = scenario === "A" ? a : b;
  const dirty = JSON.stringify(live) !== JSON.stringify(saved);

  return (
    <div className="flex flex-col gap-6">
      {/* Répartition du prix : réagit à chaque saisie */}
      <section className={card}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <SectionTitle icon={Calculator} title="Où va l'argent d'une vente" text="Se met à jour pendant que vous modifiez les réglages, avant même d'enregistrer." tone="#182845" />
          <div className="flex flex-wrap items-end gap-3">
            <label className="block w-40 text-sm font-medium text-ink">
              Prix public Chogan
              <input type="number" min={0} step={100} value={examplePrice} onChange={(e) => setExamplePrice(Number(e.target.value) || 0)} className={input} />
            </label>
            <div className="flex rounded-xl border border-line bg-cream p-1 text-sm font-semibold" role="group" aria-label="Scénario de coûts">
              {(["A", "B"] as const).map((s) => (
                <button key={s} type="button" onClick={() => setScenario(s)} aria-pressed={scenario === s} className={`rounded-lg px-3.5 py-2 transition ${scenario === s ? "bg-navy text-white" : "text-navy/80 hover:bg-white"}`}>
                  {s === "A" ? `Frais annoncés (${pts(model.shippingPct + model.miscPct)} %)` : `Frais réels (${pts(scenarioCost)} %)`}
                </button>
              ))}
            </div>
            {scenario === "B" && (
              <label className="block w-36 text-sm font-medium text-ink">
                Frais réels
                <div className="relative">
                  <input type="number" min={0} step={0.5} value={scenarioCost} onChange={(e) => setScenarioCost(Number(e.target.value) || 0)} className={`${input} pr-10`} />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 pt-0.5 text-sm font-semibold text-navy/70">%</span>
                </div>
              </label>
            )}
          </div>
        </div>
        {shown ? (
          <>
            <PriceSplit margin={shown} publicPrice={examplePrice} model={live} />
            <CommissionChain sale={shown.sale} net={shown.net} model={live} />
          </>
        ) : <p className="text-base text-red-700">Complétez tous les réglages pour voir la répartition.</p>}

        {a && b && (
          <details className="group mt-6 rounded-xl border border-line">
            <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-ink hover:bg-cream">Voir le détail ligne par ligne</summary>
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[560px] text-[15px]">
                <thead className="bg-cream text-left text-sm text-navy/85">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Poste</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Points (base 100)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Frais annoncés</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Frais réels</th>
                  </tr>
                </thead>
                <tbody>
                  {a.lines.map((line, i) => (
                    <tr key={line.label} className={`border-t border-line ${line.total ? "bg-cream/60 font-semibold text-ink" : "text-navy/90"}`}>
                      <td className="px-4 py-2.5">{line.label}</td>
                      <td className="px-4 py-2.5 text-right">{pts(line.points)}</td>
                      <td className="px-4 py-2.5 text-right">{fcfa(line.amount)}</td>
                      <td className="px-4 py-2.5 text-right">{fcfa(b.lines[i].amount)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-line text-sm text-navy/85">
                    <td className="px-4 py-2.5">Part de la marge brute prise par les commissions</td>
                    <td />
                    <td className="px-4 py-2.5 text-right">{pct(a.commissionShareOfGross)}</td>
                    <td className="px-4 py-2.5 text-right">{pct(b.commissionShareOfGross)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="border-t border-line px-4 py-3 text-xs text-navy/75">Les frais Wave et Orange Money ne sont pas encore inclus.</p>
          </details>
        )}
      </section>

      <form action={saveAction} noValidate className="flex flex-col gap-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className={card}>
            <SectionTitle icon={Tag} title="Prix" text="En % du prix public Chogan." tone="#8a93ad" />
            <div className="mt-5 flex flex-col gap-4">
              <NumberField label="Prix d'achat JAMAAL" name="purchasePct" value={model.purchasePct} onChange={set} suffix="%" hint="Chogan cède à prix public − 35 %, soit 65 %." />
              <NumberField label="Prix de vente JAMAAL" name="salePct" value={model.salePct} onChange={set} suffix="%" hint="Prix public + 25 %, soit 125 %." />
              <NumberField label="Arrondi des prix" name="priceRounding" value={model.priceRounding} onChange={set} suffix="F" step="1" />
            </div>
          </section>


          <section className={card}>
            <SectionTitle icon={Truck} title="Coûts et partenaires" text="En % du prix public. Servent au calcul de marge." tone="#b8902a" />
            <div className="mt-5 flex flex-col gap-4">
              <NumberField label="Expédition Italie → Dakar" name="shippingPct" value={model.shippingPct} onChange={set} suffix="%" />
              <NumberField label="Frais divers" name="miscPct" value={model.miscPct} onChange={set} suffix="%" />
              <p className="-mb-1 mt-1 text-sm font-medium text-ink">Partenaires (pourcentages à définir) :</p>
              <NumberField label="Partenaire étranger (Europe)" name="foreignPartnerPct" value={model.foreignPartnerPct} onChange={set} suffix="%" hint="À décider : laissez 0 tant que le pourcentage n'est pas fixé. Le calcul des commissions viendra plus tard." />
              <NumberField label="Partenaire local" name="localPartnerPct" value={model.localPartnerPct} onChange={set} suffix="%" hint="À décider : laissez 0 tant que le pourcentage n'est pas fixé. Le calcul des commissions viendra plus tard." />
            </div>
          </section>

          {/* Pleine largeur : le tableau des scénarios (5 colonnes) reste lisible sans défilement. */}
          <section className={`${card} lg:col-span-2`}>
            <SectionTitle icon={Percent} title="Commissions" text="En % du prix de vente, hors livraison, sur les ventes encaissées." tone="#2f6f9f" />
            <div className="mt-5 flex flex-col gap-4">
              <CommissionMatrix model={model} set={set} />
              <p className="text-xs text-navy/70">
                Chaque ligne est un cas possible ; chaque case est un pourcentage du prix de vente que vous fixez librement (0 pour ne rien verser). Un nouveau scénario, par exemple « le Parrain vend : 20 % pour lui et 4 % pour son Leader », se règle ici.
                Les parts des partenaires étranger et local se règlent plus bas, dans « Coûts et partenaires ».
              </p>
            </div>
          </section>
        </div>

        <section className={card}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <SectionTitle icon={Trophy} title="Primes mensuelles" text="Sur les ventes personnelles encaissées du mois. Désactivées, elles n'apparaissent pas chez les consultants." tone="#9b5c4d" />
            <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${model.primesEnabled ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-line bg-cream text-navy/85"}`}>
              <input type="checkbox" name="primesEnabled" checked={model.primesEnabled} onChange={(e) => setModel((m) => ({ ...m, primesEnabled: e.target.checked }))} className="h-5 w-5 accent-emerald-700" />
              {model.primesEnabled ? "Primes activées" : "Primes désactivées"}
            </label>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] text-[15px]">
              <thead className="text-left text-sm text-navy/85">
                <tr>
                  <th className="pb-2 font-semibold">Ventes du mois</th>
                  <th className="pb-2 font-semibold">Prime</th>
                  <th className="pb-2 font-semibold">Avantage en plus</th>
                  <th className="pb-2 font-semibold">Financée par la marge ?</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tiers.map((t, i) => {
                  const margin = shown ? t.threshold * shown.netRateOfSale : 0;
                  const covered = margin >= t.amount;
                  const update = (patch: Partial<PrimeTier>) => setTiers((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <tr key={i} className="border-t border-line align-middle">
                      <td className="py-2.5 pr-3"><input name="tierThreshold" type="number" min={0} step="any" value={t.threshold} onChange={(e) => update({ threshold: Number(e.target.value) })} className={input} aria-label="Ventes du mois" /></td>
                      <td className="py-2.5 pr-3"><input name="tierAmount" type="number" min={0} step="any" value={t.amount} onChange={(e) => update({ amount: Number(e.target.value) })} className={input} aria-label="Prime" /></td>
                      <td className="py-2.5 pr-3"><input name="tierExtra" value={t.extra ?? ""} onChange={(e) => update({ extra: e.target.value })} placeholder="Aucun" className={input} aria-label="Avantage en plus" /></td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${covered ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                          {covered ? <CircleCheck size={16} /> : <CircleAlert size={16} />}
                          {covered ? "Oui" : "Non"} · marge {fcfa(margin)}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button type="button" onClick={() => setTiers((all) => all.filter((_, j) => j !== i))} aria-label="Supprimer ce palier" className="rounded-lg p-2.5 text-navy/70 hover:bg-red-50 hover:text-red-700"><Trash2 size={18} /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <button type="button" onClick={() => setTiers((all) => [...all, { threshold: (all.at(-1)?.threshold ?? 0) + 100_000, amount: 0 }])} className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-cream">
              <Plus size={16} /> Ajouter un palier
            </button>
            <div className="w-60">
              <NumberField label="Bonus du 1er du classement" name="topSellerBonus" value={model.topSellerBonus} onChange={set} suffix="F" step="1000" />
            </div>
          </div>
          <p className="mt-4 text-sm text-navy/75">« Financée par la marge » compare la prime à ce que JAMAAL gagne réellement sur les ventes du palier, avec le scénario choisi en haut de page.</p>
        </section>

        <section className={card}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <SectionTitle icon={Trophy} title="Primes d'équipe" text="Leader : sur le CA du mois de toute son équipe. Parrain : sur le CA de ses Consultants. Calculées et versées à la clôture du mois (Admin › Primes d'équipe)." tone="#1f4f7a" />
            <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${model.teamPrimesEnabled ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-line bg-cream text-navy/85"}`}>
              <input type="checkbox" name="teamPrimesEnabled" checked={model.teamPrimesEnabled} onChange={(e) => setModel((m) => ({ ...m, teamPrimesEnabled: e.target.checked }))} className="h-5 w-5 accent-emerald-700" />
              {model.teamPrimesEnabled ? "Primes d'équipe activées" : "Primes d'équipe désactivées"}
            </label>
          </div>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            {([
              ["Leader", "leader", leaderTiers, setLeaderTiers],
              ["Parrain", "parrain", parrainTiers, setParrainTiers],
            ] as const).map(([title, prefix, list, setList]) => (
              <div key={prefix}>
                <p className="text-sm font-semibold text-ink">{title} : CA d&apos;équipe du mois → prime</p>
                <table className="mt-2 w-full text-[15px]">
                  <tbody>
                    {list.map((t, i) => {
                      const margin = shown ? t.threshold * shown.netRateOfSale : 0;
                      const covered = margin >= t.amount;
                      const update = (patch: Partial<PrimeTier>) => setList((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                      return (
                        <tr key={i} className="border-t border-line align-middle">
                          <td className="py-2 pr-2"><input name={`${prefix}TierThreshold`} type="number" min={0} step="any" value={t.threshold} onChange={(e) => update({ threshold: Number(e.target.value) })} className={input} aria-label={`CA d'équipe (${title})`} /></td>
                          <td className="py-2 pr-2"><input name={`${prefix}TierAmount`} type="number" min={0} step="any" value={t.amount} onChange={(e) => update({ amount: Number(e.target.value) })} className={input} aria-label={`Prime (${title})`} /></td>
                          <td className="py-2 pr-2">
                            <span title={`Marge JAMAAL sur ce CA : ${fcfa(margin)}`} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${covered ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                              {covered ? <CircleCheck size={14} /> : <CircleAlert size={14} />}
                              {t.threshold > 0 ? `${((t.amount / t.threshold) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % du CA` : "—"}
                            </span>
                          </td>
                          <td className="py-2 text-right"><button type="button" onClick={() => setList((all) => all.filter((_, j) => j !== i))} aria-label="Supprimer ce palier" className="rounded-lg p-2 text-navy/70 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button type="button" onClick={() => setList((all) => [...all, { threshold: (all.at(-1)?.threshold ?? 0) + 500_000, amount: 0 }])} className="mt-2 inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-cream">
                  <Plus size={15} /> Ajouter un palier
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-navy/75">Vert : la prime reste sous la marge nette de JAMAAL sur ce chiffre d&apos;affaires (scénario choisi en haut de page). Avec une marge d&apos;environ 4 %, restez prudents.</p>
        </section>

        <section className={card}>
          <SectionTitle icon={CreditCard} title="Réseau, paiements et versements" text="Règles d'inscription, moyens de paiement acceptés au panier et versement des commissions." tone="#1f7a55" />
          <div className="mt-5 grid gap-6 lg:grid-cols-3">
            <div className="flex flex-col gap-4">
              <NumberField label="Parrains maximum par Leader" name="maxParrainsPerLeader" value={model.maxParrainsPerLeader} onChange={set} step="1" hint="0 = illimité." />
              <NumberField label="Consultants maximum par Parrain" name="maxConsultantsPerParrain" value={model.maxConsultantsPerParrain} onChange={set} step="1" hint="0 = illimité. Au-delà, le candidat doit utiliser le code d'un autre membre." />
              <p className="text-sm text-navy/80">Code de parrainage facultatif : sans code, le candidat reçoit un parrain à tour de rôle (même ville d&apos;abord, équipe pas encore pleine), modifiable dans Candidatures.</p>
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-ink">Moyens de paiement acceptés</legend>
              <p className="mt-1 text-xs text-navy/75">Proposés au panier seulement s&apos;ils sont aussi configurés (clés Vercel).</p>
              <div className="mt-3 flex flex-col gap-2">
                {([
                  ["acceptWave", "Wave"],
                  ["acceptOrangeMoney", "Orange Money"],
                  ["acceptCard", "Carte bancaire (Stripe)"],
                  ["acceptCashOnDelivery", "Paiement à la livraison (espèces)"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[15px] text-ink">
                    <input type="checkbox" name={key} checked={model[key]} onChange={(e) => setModel((m) => ({ ...m, [key]: e.target.checked }))} className="h-5 w-5 accent-[#182845]" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-col gap-4">
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
                Chaque commission est créditée automatiquement dans le wallet JAMAAL du vendeur et de ses parrains. Le membre peut ensuite demander un retrait vers Wave ou Orange Money (100 F minimum).
              </p>
              <label className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] font-medium ${model.payoutsEnabled ? "border-line text-ink" : "border-rose-dark/40 bg-rose/10 text-rose-dark"}`}>
                <input type="checkbox" name="payoutsEnabled" checked={model.payoutsEnabled} onChange={(e) => setModel((m) => ({ ...m, payoutsEnabled: e.target.checked }))} className="mt-0.5 h-5 w-5 accent-[#182845]" />
                <span>
                  Envoyer automatiquement les retraits sur Wave / Orange Money
                  <span className="block text-xs font-normal text-navy/75">Activé par défaut. Décochez en cas d&apos;urgence : les demandes de retrait restent en attente (montant bloqué), rien ne part ; elles repartent quand vous recochez.</span>
                </span>
              </label>
              <label className="block text-sm font-medium text-ink">
                Moment du crédit de la commission dans le wallet
                <select name="payoutTrigger" value={model.payoutTrigger} onChange={(e) => setModel((m) => ({ ...m, payoutTrigger: e.target.value === "DELIVERED" ? "DELIVERED" : "PAID" }))} className={input}>
                  <option value="PAID">Dès que le client a payé</option>
                  <option value="DELIVERED">À la livraison de la commande</option>
                </select>
                <span className="mt-1.5 block text-xs font-normal text-navy/75">À la livraison, une commande retournée avant livraison ne coûte aucune commission.</span>
              </label>
              <fieldset className="rounded-xl border border-line p-3.5">
                <legend className="px-1 text-sm font-medium text-ink">Moyens de retrait du wallet</legend>
                <p className="text-xs text-navy/75">Les membres peuvent retirer leur solde vers le compte Wave ou Orange Money indiqué dans leur profil. Les retraits automatiques nécessitent les accès de versement JAMAAL configurés dans Vercel.</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {([
                    ["payoutWave", "Wave"],
                    ["payoutOrangeMoney", "Orange Money"],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2.5 rounded-xl border border-line px-3.5 py-2 text-[15px] text-ink">
                      <input type="checkbox" name={key} checked={model[key]} onChange={(e) => setModel((m) => ({ ...m, [key]: e.target.checked }))} className="h-5 w-5 accent-[#182845]" />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
        </section>

        <section id="livraison" className={`${card} scroll-mt-24`}>
          <SectionTitle icon={Bike} title="Livraison : tarifs et commission livreur" text="Dépôt de départ, frais facturés au client selon la distance, et part reversée au livreur." tone="#9b5c4d" />
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-ink">
                Nom du dépôt
                <input name="depotLabel" value={model.depotLabel} onChange={(e) => setModel((m) => ({ ...m, depotLabel: e.target.value }))} className={input} />
              </label>
              <p className="mt-3 text-sm text-navy/80">Touchez la carte ou déplacez le repère pour placer le dépôt.</p>
              <div className="mt-2">
                <DeliveryMap height={260} onMove={(lat, lng) => setModel((m) => ({ ...m, depotLat: lat, depotLng: lng }))} points={[{ id: "depot", kind: "depot", lat: model.depotLat, lng: model.depotLng, label: model.depotLabel, draggable: true }]} />
              </div>
              <input type="hidden" name="depotLat" value={model.depotLat} />
              <input type="hidden" name="depotLng" value={model.depotLng} />
              <p className="mt-1 text-xs text-navy/70">{model.depotLat.toFixed(5)}, {model.depotLng.toFixed(5)}</p>
            </div>
            <div className="content-start space-y-4">
              <fieldset>
                <legend className="text-sm font-medium text-ink">Attribution des livraisons aux livreurs</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {([["MANUEL", "Manuelle (je choisis)"], ["AUTO", "Automatique"]] as const).map(([v, label]) => (
                    <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold ${model.deliveryDispatch === v ? "border-navy bg-navy text-white" : "border-line text-ink"}`}>
                      <input type="radio" name="deliveryDispatch" value={v} checked={model.deliveryDispatch === v} onChange={() => setModel((m) => ({ ...m, deliveryDispatch: v }))} className="sr-only" />
                      {label}
                    </label>
                  ))}
                </div>
                {model.deliveryDispatch === "AUTO" ? (
                  <div className="mt-2 max-w-xs"><NumberField label="Courses en cours au maximum par livreur" name="dispatchMaxActive" value={model.dispatchMaxActive} onChange={set} step="1" hint="le livreur en ligne le plus proche du dépôt reçoit la course" /></div>
                ) : (
                  <input type="hidden" name="dispatchMaxActive" value={model.dispatchMaxActive} />
                )}
              </fieldset>

              <fieldset>
                <legend className="text-sm font-medium text-ink">Calcul des frais de livraison</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {([["KM", "Forfait + prix au km"], ["GRILLE", "Grille par distance"]] as const).map(([v, label]) => (
                    <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold ${model.deliveryPricing === v ? "border-navy bg-navy text-white" : "border-line text-ink"}`}>
                      <input type="radio" name="deliveryPricing" value={v} checked={model.deliveryPricing === v} onChange={() => setModel((m) => ({ ...m, deliveryPricing: v }))} className="sr-only" />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {model.deliveryPricing === "GRILLE" ? (
                <DeliveryGridEditor grid={model.deliveryGrid} onChange={(g) => setModel((m) => ({ ...m, deliveryGrid: g }))} sharePct={model.livreurSharePct} />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <NumberField label="Forfait de livraison" name="deliveryBaseFee" value={model.deliveryBaseFee} onChange={set} suffix="F" step="100" />
                    <NumberField label="Km inclus dans le forfait" name="deliveryIncludedKm" value={model.deliveryIncludedKm} onChange={set} suffix="km" step="0.5" />
                    <NumberField label="Prix par km au-delà" name="deliveryPerKm" value={model.deliveryPerKm} onChange={set} suffix="F" step="50" />
                  </div>
                  {/* Grille conservée telle quelle quand on calcule au km */}
                  {model.deliveryGrid.map((b, i) => (
                    <span key={i} hidden>
                      <input type="hidden" name="gridUpToKm" value={b.upToKm} />
                      <input type="hidden" name="gridFee" value={b.fee} />
                      <input type="hidden" name="gridLivreur" value={b.livreur} />
                    </span>
                  ))}
                </>
              )}
              {model.deliveryPricing === "GRILLE" && (
                <>
                  <input type="hidden" name="deliveryBaseFee" value={model.deliveryBaseFee} />
                  <input type="hidden" name="deliveryIncludedKm" value={model.deliveryIncludedKm} />
                  <input type="hidden" name="deliveryPerKm" value={model.deliveryPerKm} />
                </>
              )}
              <div className="grid grid-cols-2 gap-4">
                <NumberField label="Distance maximale" name="deliveryMaxKm" value={model.deliveryMaxKm} onChange={set} suffix="km" step="1" hint="0 = sans limite" />
                <NumberField label="Livraison offerte dès" name="deliveryFreeAbove" value={model.deliveryFreeAbove} onChange={set} suffix="F" step="1000" hint="0 = jamais (le livreur reste payé)" />
                <NumberField label="Part du livreur" name="livreurSharePct" value={model.livreurSharePct} onChange={set} suffix="%" step="1" hint={model.deliveryPricing === "GRILLE" ? "si la tranche n'a pas de commission fixe" : "des frais de livraison"} />
                <NumberField label="Commission minimale livreur" name="livreurMinPay" value={model.livreurMinPay} onChange={set} suffix="F" step="100" hint="par course · 0 = aucune" />
              </div>
              <div className="rounded-xl bg-cream px-4 py-3 text-sm text-navy/85">
                <p className="font-semibold text-ink">Simulation (distance par la route)</p>
                <ul className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
                  {[2, 5, 8, 12, 20, 35].map((km) => {
                    const q = quoteForDistance(km, 0, live);
                    return (
                      <li key={km}>
                        {km} km → <strong>{q.ok ? fcfa(q.fee) : "hors zone"}</strong>
                        {q.ok ? ` · livreur ${fcfa(q.livreurShare)} · JAMAAL ${fcfa(q.fee - q.livreurShare)}` : ""}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Barre d'enregistrement : reste visible tant qu'il y a des modifications */}
        <div className={`flex flex-wrap items-center gap-4 rounded-2xl border px-5 py-4 ${dirty ? "sticky bottom-4 z-10 border-amber-300 bg-amber-50 shadow-lg" : "border-line bg-white"}`}>
          <button type="submit" disabled={saving || !valid} className="rounded-xl bg-navy px-6 py-3 text-base font-semibold text-white transition hover:bg-navy-light disabled:opacity-50">
            {saving ? "Enregistrement…" : "Enregistrer le modèle"}
          </button>
          {dirty && !saving && <span className="text-sm font-semibold text-amber-900">Modifications non enregistrées</span>}
          {state.error && <span role="alert" className="text-sm font-medium text-red-700">{state.error}</span>}
          {state.ok && !dirty && <span role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-800"><CircleCheck size={18} /> {state.message}</span>}
        </div>
      </form>

      <section className={card}>
        <SectionTitle icon={Banknote} title="Appliquer les prix au catalogue" text="Recalcule le prix de vente de chaque produit à partir de son prix public Chogan." tone="#1f7a55" />
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-cream px-4 py-3">
            <p className="text-sm text-navy/80">Formule enregistrée</p>
            <p className="text-lg font-semibold text-ink">Prix public × {pts(saved.salePct)} %</p>
            <p className="text-sm text-navy/80">arrondi à {saved.priceRounding.toLocaleString("fr-FR")} F</p>
          </div>
          <div className="rounded-xl bg-cream px-4 py-3">
            <p className="text-sm text-navy/80">Exemple</p>
            <p className="text-lg font-semibold text-ink">{fcfa(23_000)} → {fcfa(salePriceFromPublic(23_000, saved))}</p>
          </div>
          <div className="rounded-xl bg-cream px-4 py-3">
            <p className="text-sm text-navy/80">Catalogue</p>
            <p className="text-lg font-semibold text-ink">{productsToReprice} prix à changer</p>
            <p className="text-sm text-navy/80">sur {productsWithPublicPrice} produits avec prix public</p>
          </div>
        </div>
        <form action={priceAction} className="mt-5 flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={pricing || dirty || productsToReprice === 0}
            onClick={(e) => {
              if (!confirm(`Mettre à jour ${productsToReprice} prix sur le site ?`)) e.preventDefault();
            }}
            className="rounded-xl bg-emerald-700 px-6 py-3 text-base font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {pricing ? "Mise à jour…" : "Mettre à jour les prix"}
          </button>
          {dirty && <span className="text-sm font-medium text-amber-900">Enregistrez d&apos;abord le modèle.</span>}
          {priceState.error && <span role="alert" className="text-sm font-medium text-red-700">{priceState.error}</span>}
          {priceState.ok && <span role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-800"><CircleCheck size={18} /> {priceState.message}</span>}
        </form>
      </section>
    </div>
  );
}
