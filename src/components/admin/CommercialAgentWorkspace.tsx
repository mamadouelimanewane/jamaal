"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CommercialWritingStudio } from "@/components/admin/CommercialWritingStudio";
import { CommercialCampaignEditor } from "@/components/admin/CommercialCampaignEditor";
import { CommercialCampaignReports } from "@/components/admin/CommercialCampaignReports";
import { BarChart3, Bot, BriefcaseBusiness, MapPin, PackageSearch, Save, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import { listInternalCommercialContacts, prepareCommercialCampaign, runCommercialAgent, saveCommercialProfile, type CommercialAgentMode, type CommercialAgentResult, type CommercialCampaignListItem, type CommercialProfile, type InternalCommercialContact } from "@/lib/actions/commercial-agent";

const modes: { id: CommercialAgentMode; title: string; description: string; icon: typeof BarChart3 }[] = [
  { id: "diagnostic", title: "Diagnostic commercial", description: "Ventes, tendances et actions prioritaires", icon: BarChart3 },
  { id: "audience", title: "Profil de marché", description: "Définir une cible par zone et objectif", icon: UsersRound },
  { id: "market_study", title: "Étude de marché IA", description: "Analyser les signaux, opportunités et actions à tester", icon: BarChart3 },
  { id: "products", title: "Conseil produits", description: "Trouver des produits du catalogue adaptés", icon: PackageSearch },
  { id: "resellers", title: "Développer le réseau", description: "Repérer les zones prioritaires pour recruter", icon: BriefcaseBusiness },
];

export function CommercialAgentWorkspace({ initialProfiles, campaigns, canSaveProfiles, canViewClients, canViewNetwork, geminiReady }: { initialProfiles: CommercialProfile[]; campaigns: CommercialCampaignListItem[]; canSaveProfiles: boolean; canViewClients: boolean; canViewNetwork: boolean; geminiReady: boolean }) {
  const [mode, setMode] = useState<CommercialAgentMode>("diagnostic");
  const [objective, setObjective] = useState("");
  const [city, setCity] = useState("");
  const [category, setCategory] = useState("");
  const [result, setResult] = useState<CommercialAgentResult | null>(null);
  const [profiles, setProfiles] = useState(initialProfiles);
  const [profileName, setProfileName] = useState("");
  const [error, setError] = useState("");
  const [contacts, setContacts] = useState<InternalCommercialContact[] | null>(null);
  const [contactsError, setContactsError] = useState("");
  const [workflow, setWorkflow] = useState<{ draft: { title: string; content: string; aiUsed: boolean }; visualPrompt: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function analyze() {
    setError(""); setResult(null);
    startTransition(async () => {
      try { setResult(await runCommercialAgent({ mode, objective, city, category })); }
      catch (e) { setError(e instanceof Error ? e.message : "L'analyse n'a pas pu aboutir."); }
    });
  }

  function prepareWorkflow() {
    setError(""); setResult(null); setWorkflow(null);
    startTransition(async () => {
      try {
        const prepared = await prepareCommercialCampaign({ mode, objective, city, category });
        setResult(prepared.analysis);
        setWorkflow({ draft: prepared.draft, visualPrompt: prepared.visualPrompt });
        window.setTimeout(() => document.getElementById("editeur-campagne")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Le parcours de campagne n’a pas pu être préparé."); }
    });
  }

  function save() {
    setError("");
    startTransition(async () => {
      try {
        const profile = await saveCommercialProfile({ name: profileName, mode, objective, city, category });
        setProfiles((all) => [...all, profile]); setProfileName("");
      } catch (e) { setError(e instanceof Error ? e.message : "Le profil n'a pas pu être enregistré."); }
    });
  }

  function loadContacts(kind: "clients" | "network") {
    setContactsError(""); setContacts(null);
    startTransition(async () => {
      try { setContacts(await listInternalCommercialContacts({ kind, city, category, days: 180 })); }
      catch (e) { setContactsError(e instanceof Error ? e.message : "La liste CRM n’a pas pu être chargée."); }
    });
  }

  return <div className="mx-auto max-w-6xl space-y-6">
    <header>
      <div className="flex items-center gap-3"><span className="rounded-2xl bg-emerald-700 p-3 text-white"><Bot size={24} /></span><div><p className="text-xs font-semibold uppercase tracking-[.2em] text-emerald-800">JAMAAL · Pôle commercial</p><h1 className="font-serif-display text-2xl font-semibold text-navy sm:text-3xl">Agents IA commerciaux</h1></div></div>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-navy/70">L’étude de marché IA analyse les commandes, les préférences parfum déclarées, l’activité revendeur et le catalogue JAMAAL. Elle propose des actions testables à partir des signaux internes disponibles.</p>
      <Link href="/admin/agent-commercial/influenceurs" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-800 bg-white px-3.5 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50"><UsersRound size={16} />Veille sociale & opportunités</Link>
    </header>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Choisir un agent">
      {modes.map(({ id, title, description, icon: Icon }) => <button key={id} type="button" onClick={() => { setMode(id); setResult(null); }} className={`rounded-2xl border p-4 text-left transition hover:border-emerald-700 ${mode === id ? "border-emerald-700 bg-emerald-50 ring-1 ring-emerald-700" : "border-line bg-white"}`}><Icon size={20} className={mode === id ? "text-emerald-800" : "text-navy/60"} /><span className="mt-3 block font-semibold text-navy">{title}</span><span className="mt-1 block text-xs leading-5 text-navy/60">{description}</span></button>)}
    </section>

    <section className="grid gap-5 lg:grid-cols-[minmax(280px,.8fr)_minmax(0,1.2fr)]">
      <div className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif-display text-xl font-semibold text-navy">Paramètres de mission</h2>
        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-navy">Objectif commercial<textarea value={objective} onChange={(e) => setObjective(e.target.value)} rows={4} maxLength={600} placeholder="Ex. Mettre en avant des parfums frais accessibles pour la période de chaleur…" className="mt-1.5 w-full rounded-xl border border-line bg-cream/40 px-3 py-2.5 text-sm outline-none focus:border-emerald-700" /></label>
          <label className="block text-sm font-medium text-navy"><span className="inline-flex items-center gap-1.5"><MapPin size={15} /> Zone ou ville</span><input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} placeholder="Dakar, Thiès, Saint-Louis…" className="mt-1.5 w-full rounded-xl border border-line bg-cream/40 px-3 py-2.5 text-sm outline-none focus:border-emerald-700" /></label>
          <label className="block text-sm font-medium text-navy">Catégorie / famille produit<input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={80} placeholder="Parfum, soin, frais, boisé…" className="mt-1.5 w-full rounded-xl border border-line bg-cream/40 px-3 py-2.5 text-sm outline-none focus:border-emerald-700" /></label>
          <button onClick={analyze} disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy/90 disabled:opacity-60"><Sparkles size={17} />{pending ? "Analyse en cours…" : "Lancer l’analyse"}</button>
          <button onClick={prepareWorkflow} disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"><Sparkles size={17} />{pending ? "Préparation en cours…" : "Préparer une campagne complète"}</button>
          {workflow && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs font-semibold text-emerald-900">Parcours préparé</p><ol className="mt-2 space-y-1 text-xs leading-5 text-emerald-950"><li>1. Analyse de la cible et du marché prête.</li><li>2. Brouillon social généré, à relire et adapter.</li><li>3. Brief visuel transmis au studio image / vidéo.</li><li>4. Audience CRM disponible après vérification des contacts.</li></ol></div>}
          <p className="text-xs text-navy/55">Ne saisissez pas de nom, numéro ou autre donnée personnelle. Les e-mails et numéros saisis sont retirés côté serveur. Le profil d’âge, de sexe ou d’instruction n’est pas déduit.</p>
        </div>
      </div>

      <div className="min-h-72 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
        {!result && !error && <div className="flex min-h-60 flex-col items-center justify-center text-center"><span className="rounded-full bg-cream p-4 text-emerald-800"><Bot size={26} /></span><h2 className="mt-4 font-serif-display text-xl font-semibold text-navy">Prêt à travailler avec vous</h2><p className="mt-2 max-w-sm text-sm leading-6 text-navy/65">Choisissez une étude de marché ou un autre agent, précisez zone, catégorie et objectif, puis consultez les indicateurs et recommandations.</p></div>}
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        {result && <div><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">{result.aiUsed ? "Synthèse IA" : "Analyse JAMAAL"}</p><h2 className="mt-1 font-serif-display text-xl font-semibold text-navy">{result.title}</h2></div><span className="rounded-full bg-cream px-3 py-1 text-xs text-navy/65">{result.source}</span></div>
          <p className="mt-4 text-sm leading-6 text-navy/80">{result.summary}</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">{result.facts.map((fact) => <div key={fact.label} className="rounded-xl bg-cream/60 p-3"><p className="text-xs text-navy/60">{fact.label}</p><p className="mt-1 break-words text-sm font-semibold text-navy">{fact.value}</p></div>)}</div>
          <h3 className="mt-5 text-sm font-semibold text-navy">Pistes d’action</h3><ul className="mt-2 space-y-2">{result.recommendations.map((item, i) => <li key={`${i}-${item}`} className="flex gap-2 text-sm leading-6 text-navy/75"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-700" />{item}</li>)}</ul>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">{(mode === "audience" || mode === "market_study") && canViewClients && <button type="button" onClick={() => loadContacts("clients")} disabled={pending} className="min-h-10 rounded-xl border border-navy px-3 text-xs font-semibold text-navy disabled:opacity-60">Afficher les clients correspondants</button>}{mode === "resellers" && canViewNetwork && <button type="button" onClick={() => loadContacts("network")} disabled={pending} className="min-h-10 rounded-xl border border-navy px-3 text-xs font-semibold text-navy disabled:opacity-60">Afficher le réseau et les candidatures</button>}</div>
          {contactsError && <p role="alert" className="mt-3 text-xs text-red-700">{contactsError}</p>}
          {contacts && <div className="mt-3 overflow-hidden rounded-xl border border-line"><div className="flex flex-wrap items-center justify-between gap-2 bg-cream/65 px-3 py-2"><p className="text-xs font-semibold text-navy">Liste CRM interne · {contacts.length} résultat(s)</p><p className="text-[11px] text-navy/60">Aucun client ayant répondu STOP n’est affiché.</p></div>{contacts.length ? <div className="max-h-80 overflow-auto">{contacts.map((contact, index) => <div key={`${contact.kind}-${contact.phone}-${index}`} className="grid gap-1 border-t border-line px-3 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="text-sm font-semibold text-navy">{contact.name} <span className="font-normal text-navy/55">· {contact.city || "Zone non renseignée"}</span></p><p className="mt-0.5 text-xs text-navy/65">{contact.detail} · {contact.updatedAt.slice(0, 10)}</p></div><a href={`tel:${contact.phone}`} className="text-sm font-medium text-emerald-800 underline">{contact.phone}</a></div>)}</div> : <p className="px-3 py-4 text-sm text-navy/60">Aucun profil ne correspond aux critères sélectionnés.</p>}</div>}
          {canSaveProfiles && <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row"><input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Nommer ce profil (facultatif)" className="min-h-10 min-w-0 flex-1 rounded-xl border border-line px-3 text-sm" /><button onClick={save} disabled={pending} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-800 px-3 text-sm font-semibold text-emerald-900 disabled:opacity-60"><Save size={15} />Enregistrer les paramètres</button></div>}
        </div>}
      </div>
    </section>

    <CommercialCampaignEditor key={workflow ? `${workflow.draft.title}:${workflow.draft.content}:${workflow.visualPrompt}` : "initial-campaign-editor"} initialDraft={workflow?.draft ?? null} initialPrompt={workflow?.visualPrompt ?? ""} objective={objective} city={city} product={category} geminiReady={geminiReady} canManageMedia={canSaveProfiles} />
    <details className="rounded-2xl border border-line bg-white p-4 sm:p-5"><summary className="cursor-pointer text-sm font-semibold text-navy">Autres supports : courriers, prospectus et argumentaires</summary><div className="mt-4"><CommercialWritingStudio canViewClients={canViewClients} workflowDraft={null} initialObjective={objective} initialProduct={category} initialCity={city} /></div></details>
    <CommercialCampaignReports campaigns={campaigns} />

    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5"><div className="flex gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-emerald-800" size={19} /><div><h2 className="text-sm font-semibold text-navy">Utilisation des données JAMAAL</h2><p className="mt-1 text-xs leading-5 text-navy/70">Les agents analysent les tendances agrégées. Les admins autorisés peuvent ensuite afficher les clients, revendeurs et candidatures correspondants dans JAMAAL ; leurs coordonnées restent dans la plateforme et ne sont pas transmises au modèle IA. Les clients ayant répondu STOP sont exclus de la liste de suivi. Aucun message n’est envoyé automatiquement.</p></div></div></section>

    <section className="rounded-2xl border border-line bg-white p-5"><h2 className="font-serif-display text-lg font-semibold text-navy">Profils enregistrés</h2>{profiles.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{profiles.map((profile) => <button key={profile.id} onClick={() => { setMode(profile.mode); setObjective(profile.objective); setCity(profile.city); setCategory(profile.category); setProfileName(profile.name); setResult(null); }} className="rounded-xl border border-line p-3 text-left transition hover:border-emerald-700"><span className="block text-sm font-semibold text-navy">{profile.name}</span><span className="mt-1 block text-xs text-navy/60">{modes.find((item) => item.id === profile.mode)?.title}{profile.city ? ` · ${profile.city}` : ""}</span></button>)}</div> : <p className="mt-2 text-sm text-navy/60">Enregistrez une combinaison d’objectif, de zone et de catégorie après une analyse.</p>}</section>
  </div>;
}
