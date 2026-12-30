"use client";

import { useState, useTransition } from "react";
import { BarChart3, Sparkles } from "lucide-react";
import { getCommercialCampaignReport, type CommercialCampaignListItem, type CommercialCampaignReport } from "@/lib/actions/commercial-agent";

const statusName: Record<string, string> = { BROUILLON: "Brouillon", EN_COURS: "En cours", ENVOYEE: "Terminée" };
const number = (value: number) => value.toLocaleString("fr-FR");

export function CommercialCampaignReports({ campaigns }: { campaigns: CommercialCampaignListItem[] }) {
  const [campaignId, setCampaignId] = useState(campaigns.find((item) => item.status === "ENVOYEE")?.id ?? campaigns[0]?.id ?? "");
  const [report, setReport] = useState<CommercialCampaignReport | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function createReport() {
    if (!campaignId) return;
    setError(""); setReport(null);
    startTransition(async () => {
      try { setReport(await getCommercialCampaignReport(campaignId)); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Le bilan n’a pas pu être calculé."); }
    });
  }

  return <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><BarChart3 size={21} /></span><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">Mesure et amélioration</p><h2 className="mt-1 font-serif-display text-xl font-semibold text-navy">Bilan de campagne & recommandations</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-navy/65">Analysez les livraisons et lectures WhatsApp, puis confrontez-les aux commandes et visites observées sur la même période.</p></div></div>
    {campaigns.length ? <div className="mt-4 flex flex-col gap-2 sm:flex-row"><label className="min-w-0 flex-1 text-sm font-medium text-navy">Campagne<select value={campaignId} onChange={(event) => { setCampaignId(event.target.value); setReport(null); }} className="mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"><option value="" disabled>Choisir une campagne</option>{campaigns.map((item) => <option key={item.id} value={item.id}>{item.title} · {statusName[item.status] ?? item.status} · {new Date(item.createdAt).toLocaleDateString("fr-FR")}</option>)}</select></label><button type="button" onClick={createReport} disabled={!campaignId || pending} className="mt-6 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60"><Sparkles size={15} />{pending ? "Calcul du bilan…" : "Faire le bilan"}</button></div> : <p className="mt-4 rounded-xl bg-cream/60 p-3 text-sm text-navy/65">Aucune campagne WhatsApp n’est encore enregistrée. Créez une campagne pour pouvoir mesurer ses résultats ici.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {report && <div className="mt-5 space-y-4" aria-live="polite"><div className="rounded-xl bg-cream/50 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">{report.aiUsed ? "Bilan et recommandations IA" : "Bilan et recommandations JAMAAL"}</p><h3 className="mt-1 font-semibold text-navy">{report.campaign.title}</h3><p className="mt-2 text-sm leading-6 text-navy/80">{report.summary}</p></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{[["Envoyés", report.messages.sent], ["Livrés", report.messages.delivered], ["Lus", report.messages.read], ["Échecs", report.messages.failed], ["Simulés", report.messages.simulated]].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-line p-3"><p className="text-xs text-navy/60">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums text-navy">{number(Number(value))}</p></div>)}</div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-line p-3"><p className="text-xs font-semibold text-navy">Commandes de la période</p><p className="mt-1 text-lg font-semibold tabular-nums text-navy">{number(report.context.orders)}</p></div><div className="rounded-xl border border-line p-3"><p className="text-xs font-semibold text-navy">Chiffre d’affaires de la période</p><p className="mt-1 text-lg font-semibold tabular-nums text-navy">{number(report.context.revenue)} FCFA</p></div></div>
      <div><h3 className="text-sm font-semibold text-navy">Recommandations</h3><ol className="mt-2 space-y-2">{report.recommendations.map((item, index) => <li key={`${index}-${item}`} className="flex gap-2 text-sm leading-6 text-navy/75"><span className="font-semibold text-emerald-800">{index + 1}.</span>{item}</li>)}</ol></div>
      {report.context.visitsByChannel.length > 0 && <div><h3 className="text-sm font-semibold text-navy">Visites par réseau pendant la période</h3><div className="mt-2 flex flex-wrap gap-2">{report.context.visitsByChannel.map((item) => <span key={item.channel} className="rounded-full bg-cream px-3 py-1.5 text-xs text-navy">{item.channel} · {number(item.visits)}</span>)}</div></div>}
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Les commandes et visites sont des totaux sur les dates de la campagne. Elles ne sont pas attribuées à cette campagne. Pour mesurer l’effet direct, utilisez un lien traçable ou un code dédié.</p>
    </div>}
  </section>;
}
