"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Check, ClipboardCopy, FilePenLine, Sparkles } from "lucide-react";
import { draftCommercialMaterial, type CommercialDraftType } from "@/lib/actions/commercial-agent";

const formats: { id: CommercialDraftType; label: string; hint: string }[] = [
  { id: "prospectus", label: "Prospectus / flyer", hint: "Titre, texte court, appel à l’action" },
  { id: "correspondence", label: "Correspondance commerciale", hint: "E-mail, message client ou relance" },
  { id: "social_post", label: "Publication sociale", hint: "Texte de publication et appel au catalogue" },
  { id: "reseller_pitch", label: "Argumentaire revendeur", hint: "Présentation du partenariat" },
  { id: "strategy_brief", label: "Stratégie commerciale", hint: "Cible, offre, actions, suivi et indicateurs" },
];
const inputClass = "mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy outline-none focus:border-emerald-700";

export function CommercialWritingStudio() {
  const [type, setType] = useState<CommercialDraftType>("prospectus");
  const [objective, setObjective] = useState("");
  const [product, setProduct] = useState("");
  const [channel, setChannel] = useState("Tous les réseaux");
  const [tone, setTone] = useState("Chaleureux et professionnel");
  const [draft, setDraft] = useState<{ title: string; content: string; aiUsed: boolean } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setDraft(null);
    startTransition(async () => {
      try { setDraft(await draftCommercialMaterial({ type, objective, product, channel, tone })); }
      catch (e) { setError(e instanceof Error ? e.message : "Le brouillon n’a pas pu être créé."); }
    });
  }

  async function copyDraft() {
    if (!draft) return;
    try { await navigator.clipboard.writeText(draft.content); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setError("La copie automatique n’a pas fonctionné ; sélectionnez le texte du brouillon pour le copier."); }
  }

  return <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><FilePenLine size={21} /></span><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">Atelier de rédaction</p><h2 className="mt-1 font-serif-display text-xl font-semibold text-navy">Préparer vos supports commerciaux</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-navy/65">Rédigez un prospectus, une correspondance, un argumentaire ou un plan commercial. Les prix et détails de produits sont repris du catalogue JAMAAL lorsqu’ils correspondent à votre recherche.</p></div></div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(280px,.82fr)_minmax(0,1.18fr)]">
      <form onSubmit={generate} className="space-y-3.5">
        <label className="block text-sm font-medium text-navy">Type de support<select value={type} onChange={(e) => { setType(e.target.value as CommercialDraftType); setDraft(null); }} className={inputClass}>{formats.map((format) => <option key={format.id} value={format.id}>{format.label}</option>)}</select><span className="mt-1 block text-xs text-navy/55">{formats.find((format) => format.id === type)?.hint}</span></label>
        <label className="block text-sm font-medium text-navy">Objectif<textarea value={objective} onChange={(e) => setObjective(e.target.value)} maxLength={700} rows={3} placeholder="Ex. présenter la nouvelle gamme aux clientes de Dakar" className={inputClass} /></label>
        <label className="block text-sm font-medium text-navy">Produit ou catégorie du catalogue<input value={product} onChange={(e) => setProduct(e.target.value)} maxLength={120} placeholder="Ex. parfum frais, coffret, nom du produit" className={inputClass} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium text-navy">Canal<select value={channel} onChange={(e) => setChannel(e.target.value)} className={inputClass}>{["Tous les réseaux", "Facebook", "Instagram", "TikTok", "WhatsApp", "E-mail", "Prospectus imprimé", "Rendez-vous / appel"].map((item) => <option key={item}>{item}</option>)}</select></label><label className="block text-sm font-medium text-navy">Ton<select value={tone} onChange={(e) => setTone(e.target.value)} className={inputClass}>{["Chaleureux et professionnel", "Élégant", "Direct et concis", "Convaincant", "Familier sénégalais, avec mesure"].map((item) => <option key={item}>{item}</option>)}</select></label></div>
        <button disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60"><Sparkles size={16} />{pending ? "Rédaction en cours…" : "Créer un brouillon"}</button>
      </form>
      <div className="min-h-64 rounded-xl border border-line bg-cream/40 p-4 sm:p-5">{error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}{draft ? <><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">{draft.aiUsed ? "Brouillon IA" : "Modèle de rédaction"}</p><h3 className="mt-1 font-serif-display text-lg font-semibold text-navy">{draft.title}</h3></div><button type="button" onClick={copyDraft} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-800 bg-white px-3 text-xs font-semibold text-emerald-900">{copied ? <Check size={14} /> : <ClipboardCopy size={14} />}{copied ? "Copié" : "Copier le texte"}</button></div><pre className="mt-4 max-h-[560px] overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-navy/85">{draft.content}</pre><p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-navy/55">Relisez le texte, vérifiez l’offre et ajoutez le lien ou les coordonnées JAMAAL avant diffusion.</p></> : <div className="flex min-h-56 flex-col items-center justify-center text-center"><FilePenLine size={24} className="text-emerald-800" /><p className="mt-3 text-sm font-semibold text-navy">Votre brouillon apparaîtra ici</p><p className="mt-1 max-w-xs text-xs leading-5 text-navy/60">Décrivez l’objectif et le canal. L’agent vous proposera un texte à relire et adapter.</p></div>}</div>
    </div>
  </section>;
}
