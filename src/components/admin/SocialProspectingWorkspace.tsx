"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpenCheck, Camera, Check, Clipboard, ExternalLink, MapPin, Plus, Search, ShieldCheck, Sparkles, Users } from "lucide-react";
import { saveSocialProspect, updateSocialProspectStatus, type SocialPlatform, type SocialProspect } from "@/lib/actions/social-prospecting";

const platformName: Record<SocialPlatform, string> = { instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", community: "Groupe / communauté" };
const statusName: Record<SocialProspect["status"], string> = { A_ETUDIER: "À étudier", A_CONTACTER: "À contacter", CONTACTE: "Contacté", PARTENAIRE: "Partenaire", ECARTE: "Écarté" };
const fieldClass = "mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy outline-none focus:border-emerald-700";

export function SocialProspectingWorkspace({ initialProspects, socialVisits, canManage }: { initialProspects: SocialProspect[]; socialVisits: { source: string; visits: number }[]; canManage: boolean }) {
  const [prospects, setProspects] = useState(initialProspects);
  const [platform, setPlatform] = useState<SocialPlatform>("instagram");
  const [name, setName] = useState(""); const [handle, setHandle] = useState(""); const [profileUrl, setProfileUrl] = useState("");
  const [city, setCity] = useState("Sénégal"); const [niche, setNiche] = useState(""); const [audienceSize, setAudienceSize] = useState("");
  const [averageViews, setAverageViews] = useState(""); const [engagementRate, setEngagementRate] = useState(""); const [notes, setNotes] = useState("");
  const [keywords, setKeywords] = useState("parfum beauté Sénégal Dakar"); const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const [copiedId, setCopiedId] = useState("");
  const searchText = encodeURIComponent(keywords.trim() || "créateur beauté Sénégal");
  const sourceName: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", whatsapp: "WhatsApp" };
  const searches = [
    { label: "Instagram · comptes et contenus publics", href: `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com ${keywords.trim() || "créateur beauté Sénégal"}`)}` },
    { label: "TikTok · recherche de vidéos", href: `https://www.tiktok.com/search?q=${searchText}` },
    { label: "Facebook · groupes publics", href: `https://www.facebook.com/search/groups/?q=${searchText}` },
  ];

  function saveCandidate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice("");
    startTransition(async () => {
      try {
        const prospect = await saveSocialProspect({ platform, name, handle, profileUrl, city, niche, audienceSize: Number(audienceSize), averageViews: Number(averageViews), engagementRate: Number(engagementRate), notes, status: "A_ETUDIER" });
        setProspects((all) => [prospect, ...all].sort((a, b) => b.score - a.score));
        setName(""); setHandle(""); setProfileUrl(""); setAudienceSize(""); setAverageViews(""); setEngagementRate(""); setNotes("");
        setNotice("Profil ajouté et classé selon les critères saisis.");
      } catch (error) { setNotice(error instanceof Error ? error.message : "Impossible d’enregistrer le profil."); }
    });
  }

  function changeStatus(id: string, status: SocialProspect["status"]) {
    startTransition(async () => {
      try { const updated = await updateSocialProspectStatus(id, status); setProspects((all) => all.map((item) => item.id === id ? updated : item)); }
      catch (error) { setNotice(error instanceof Error ? error.message : "Impossible de mettre à jour le statut."); }
    });
  }

  async function copyPitch(prospect: SocialProspect) {
    const text = `Bonjour ${prospect.name},\n\nJe vous contacte au nom de JAMAAL. Nous avons découvert vos contenus autour de ${prospect.niche || "votre communauté"} et aimerions vous présenter notre sélection de parfums et cosmétiques. Seriez-vous disponible pour échanger sur un partenariat adapté à votre audience ?\n\nSi cela vous intéresse, je peux vous partager les détails et les conditions. Bonne journée !`;
    await navigator.clipboard.writeText(text); setCopiedId(prospect.id); window.setTimeout(() => setCopiedId(""), 1800);
  }

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/admin/agent-commercial" className="text-sm font-medium text-emerald-800 hover:underline">← Agents IA commerciaux</Link><p className="mt-3 text-xs font-semibold uppercase tracking-[.2em] text-emerald-800">Veille et partenariats</p><h1 className="mt-1 font-serif-display text-2xl font-semibold text-navy sm:text-3xl">Influenceurs & communautés</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-navy/70">Repérez des créateurs, pages et groupes autour de la beauté, puis classez les profils publics observés pour les partenariats JAMAAL.</p></div><span className="rounded-full bg-cream px-3 py-1.5 text-xs font-medium text-navy/70">{prospects.length} profil{prospects.length === 1 ? "" : "s"} suivi{prospects.length === 1 ? "" : "s"}</span></header>

    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6"><div className="flex gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><Search size={20} /></span><div><h2 className="font-serif-display text-lg font-semibold text-navy">Chercher des profils publics</h2><p className="mt-1 text-sm text-navy/65">Saisissez un thème et une zone, ouvrez les recherches sur les réseaux, puis ajoutez les profils pertinents après vérification humaine.</p></div></div><label className="mt-4 block text-sm font-medium text-navy">Thèmes et zone<input value={keywords} onChange={(e) => setKeywords(e.target.value)} maxLength={180} className={fieldClass} placeholder="ex. maquillage Dakar, parfum Sénégal, lifestyle Thiès" /></label><div className="mt-3 grid gap-2 sm:grid-cols-3">{searches.map(({ label, href }) => <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm font-medium text-navy transition hover:border-emerald-700 hover:bg-emerald-50"><span>{label}</span><ExternalLink className="shrink-0" size={15} /></a>)}</div><p className="mt-3 text-xs leading-5 text-navy/55">Ces boutons ouvrent les recherches des plateformes. JAMAAL ne lit pas automatiquement leur contenu et ne collecte pas leurs profils en arrière-plan.</p></section>

    <section className="rounded-2xl border border-line bg-white p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-navy">Trafic social vers les boutiques JAMAAL</h2><p className="mt-1 text-xs text-navy/55">Visites mesurées sur les 90 derniers jours</p></div><Camera size={19} className="text-emerald-800" /></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{["facebook", "instagram", "tiktok", "whatsapp"].map((source) => <div key={source} className="rounded-xl bg-cream/60 p-3"><p className="text-xs text-navy/60">{sourceName[source]}</p><p className="mt-1 text-lg font-semibold tabular-nums text-navy">{(socialVisits.find((row) => row.source === source)?.visits ?? 0).toLocaleString("fr-FR")}</p></div>)}</div></section>

    <section className="grid gap-5 lg:grid-cols-[minmax(290px,.82fr)_minmax(0,1.18fr)]">
      {canManage ? <form onSubmit={saveCandidate} className="space-y-4 rounded-2xl border border-line bg-white p-5 sm:p-6"><div><h2 className="font-serif-display text-xl font-semibold text-navy">Ajouter un profil observé</h2><p className="mt-1 text-xs leading-5 text-navy/60">Collez le lien public et notez seulement des critères professionnels utiles au partenariat.</p></div>
        <label className="block text-sm font-medium text-navy">Réseau<select value={platform} onChange={(e) => setPlatform(e.target.value as SocialPlatform)} className={fieldClass}><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="facebook">Facebook / Page</option><option value="community">Groupe / communauté Facebook</option></select></label>
        <label className="block text-sm font-medium text-navy">Lien public<input required type="url" value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder={platform === "tiktok" ? "https://www.tiktok.com/@..." : platform === "instagram" ? "https://www.instagram.com/..." : "https://www.facebook.com/..."} className={fieldClass} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium text-navy">Nom affiché<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={fieldClass} /></label><label className="block text-sm font-medium text-navy">Compte public<input value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={100} placeholder="@nom_du_compte" className={fieldClass} /></label></div>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium text-navy">Ville / zone<input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} className={fieldClass} /></label><label className="block text-sm font-medium text-navy">Thème public observé<input required value={niche} onChange={(e) => setNiche(e.target.value)} maxLength={120} placeholder="beauté, lifestyle, parfum…" className={fieldClass} /></label></div>
        <div className="grid gap-3 sm:grid-cols-3"><label className="block text-sm font-medium text-navy">Audience / membres<input type="number" min="0" value={audienceSize} onChange={(e) => setAudienceSize(e.target.value)} className={fieldClass} /></label><label className="block text-sm font-medium text-navy">Vues moyennes<input type="number" min="0" value={averageViews} onChange={(e) => setAverageViews(e.target.value)} className={fieldClass} /></label><label className="block text-sm font-medium text-navy">Engagement public (%)<input type="number" min="0" max="100" step="0.1" value={engagementRate} onChange={(e) => setEngagementRate(e.target.value)} className={fieldClass} /></label></div>
        <label className="block text-sm font-medium text-navy">Notes professionnelles<textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={800} rows={3} placeholder="Formats publiés, fréquence, cohérence avec JAMAAL…" className={fieldClass} /></label>
        <button disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60"><Plus size={17} />Ajouter et classer</button>{notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
      </form> : <div className="rounded-2xl border border-line bg-white p-5"><h2 className="font-serif-display text-xl font-semibold text-navy">Ajouter un profil observé</h2><p className="mt-2 text-sm leading-6 text-navy/65">Votre accès permet de consulter la veille. Un responsable Marketing peut ajouter des profils et modifier leur suivi.</p></div>}

      <div className="space-y-3"><div className="flex items-end justify-between gap-2"><div><h2 className="font-serif-display text-xl font-semibold text-navy">Pistes à examiner</h2><p className="mt-1 text-xs text-navy/60">Score /100 fondé uniquement sur les critères publics renseignés.</p></div><Sparkles size={20} className="text-emerald-800" /></div>
        {prospects.length === 0 ? <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white p-5 text-center"><Users size={25} className="text-emerald-800" /><h3 className="mt-3 font-semibold text-navy">Aucun profil enregistré</h3><p className="mt-1 max-w-sm text-sm leading-6 text-navy/60">Lancez une recherche publique, vérifiez les contenus et ajoutez les profils pertinents ici pour les classer.</p></div> : prospects.map((prospect) => <article key={prospect.id} className="rounded-2xl border border-line bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="break-all font-semibold text-navy">{prospect.name}</h3><span className="rounded-full bg-cream px-2.5 py-1 text-[11px] text-navy/65">{platformName[prospect.platform]}</span></div><a href={prospect.profileUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-xs text-emerald-800 underline">{prospect.handle || prospect.profileUrl}<ArrowUpRight size={13} /></a><p className="mt-2 flex items-center gap-1 text-xs text-navy/60"><MapPin size={13} />{prospect.city || "Zone à vérifier"} · {prospect.niche}</p></div><div className="rounded-xl bg-emerald-50 px-3 py-2 text-center"><strong className="block text-xl tabular-nums text-emerald-900">{prospect.score}</strong><span className="text-[10px] text-emerald-900/70">/ 100</span></div></div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy/65"><span>Audience : {prospect.audienceSize.toLocaleString("fr-FR") || "—"}</span>{prospect.averageViews > 0 && <span>Vues moy. : {prospect.averageViews.toLocaleString("fr-FR")}</span>}{prospect.engagementRate > 0 && <span>Engagement : {prospect.engagementRate} %</span>}</div><ul className="mt-3 space-y-1">{prospect.scoreReasons.map((reason) => <li key={reason} className="text-xs leading-5 text-navy/65">• {reason}</li>)}</ul>{prospect.notes && <p className="mt-2 rounded-lg bg-cream/60 p-2.5 text-xs leading-5 text-navy/70">{prospect.notes}</p>}
          <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between"><label className="text-xs text-navy/60">Étape<select disabled={!canManage} value={prospect.status} onChange={(e) => changeStatus(prospect.id, e.target.value as SocialProspect["status"])} className="ml-2 rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-navy disabled:opacity-60">{Object.entries(statusName).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button type="button" onClick={() => copyPitch(prospect)} className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-emerald-800 px-3 text-xs font-semibold text-emerald-900">{copiedId === prospect.id ? <Check size={14} /> : <Clipboard size={14} />}{copiedId === prospect.id ? "Brouillon copié" : "Copier brouillon d’approche"}</button></div>
        </article>)}
      </div>
    </section>

    <aside className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5"><div className="flex gap-3"><ShieldCheck size={19} className="mt-0.5 shrink-0 text-emerald-800" /><div><h2 className="text-sm font-semibold text-navy">Observation responsable</h2><p className="mt-1 text-xs leading-5 text-navy/70">Vérifiez les informations sur la page publique, notez la date d’observation dans vos notes, et ne consignez aucun détail personnel sensible. Le score n’évalue que l’adéquation éditoriale, la zone et les indicateurs d’audience. JAMAAL n’envoie aucun message : le brouillon est à relire et à transmettre par votre canal choisi.</p></div></div></aside>
    <details className="rounded-2xl border border-line bg-white p-4"><summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-navy"><BookOpenCheck size={16} className="text-emerald-800" />Comment lire le classement ?</summary><p className="mt-3 text-xs leading-5 text-navy/65">Le score additionne la présence d’une zone au Sénégal, un thème renseigné, la taille de l’audience, les vues moyennes rapportées à l’audience et le taux d’engagement public que vous saisissez. Il aide à trier les pistes ; il ne garantit ni la qualité, ni l’authenticité des chiffres, ni l’intérêt du créateur.</p></details>
  </div>;
}
