"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { Check, ClipboardCopy, Download, Expand, ExternalLink, FileUp, FolderOpen, ImagePlus, Minimize2, Sparkles, Trash2, Video } from "lucide-react";
import { draftCommercialMaterial, listCommercialMediaAssets, prepareCommercialCampaign, refineCommercialVisualBrief, type CommercialDraftType, type CommercialMediaAsset } from "@/lib/actions/commercial-agent";
import { generateCommercialVisual, registerCommercialUpload } from "@/lib/actions/commercial-media";
import { prepareSellerCommercialCampaign } from "@/lib/actions/seller-commercial-agent";
import { uploadMedia } from "@/lib/media-upload";

type Draft = { title: string; content: string; aiUsed: boolean };
const field = "mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy outline-none focus:border-emerald-700";

export function CommercialCampaignEditor({ initialDraft, initialPrompt, objective, city, product, geminiReady, canManageMedia, sellerMode = false }: { initialDraft: Draft | null; initialPrompt: string; objective: string; city: string; product: string; geminiReady: boolean; canManageMedia: boolean; sellerMode?: boolean }) {
  const [title, setTitle] = useState(initialDraft?.title ?? "Campagne JAMAAL");
  const [text, setText] = useState(initialDraft?.content ?? "");
  const [aiUsed, setAiUsed] = useState(initialDraft?.aiUsed ?? false);
  const [campaignObjective, setCampaignObjective] = useState(objective);
  const [campaignCity, setCampaignCity] = useState(city);
  const [campaignProduct, setCampaignProduct] = useState(product);
  const [audience, setAudience] = useState("");
  const [offer, setOffer] = useState("");
  const [tone, setTone] = useState("Chaleureux et professionnel");
  const [supportType, setSupportType] = useState<CommercialDraftType>("social_post");
  const [visualStyle, setVisualStyle] = useState("Élégant, lumière naturelle, chaleureux");
  const [campaignInsight, setCampaignInsight] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [channel, setChannel] = useState("Facebook");
  const [kind, setKind] = useState<"image" | "video">("image");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [aspectRatio, setAspectRatio] = useState<"1:1" | "9:16" | "16:9">("9:16");
  const [duration, setDuration] = useState(8);
  const [asset, setAsset] = useState<CommercialMediaAsset | null>(null);
  const [assets, setAssets] = useState<CommercialMediaAsset[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const publicationTextareaRef = useRef<HTMLTextAreaElement>(null);

  function createCompleteSupport() {
    setError(""); setNotice(""); setCampaignInsight("");
    startTransition(async () => {
      try {
        const input = { objective: campaignObjective, city: campaignCity, category: campaignProduct, audience, offer, channel, tone, draftType: supportType, visualStyle };
        const prepared = sellerMode
          ? await prepareSellerCommercialCampaign(input)
          : await prepareCommercialCampaign({ ...input, mode: "market_study" });
        setTitle(prepared.draft.title); setText(prepared.draft.content); setAiUsed(prepared.draft.aiUsed); setPrompt(prepared.visualPrompt);
        setCampaignInsight(`${prepared.analysis.summary}\n\nRecommandations :\n${prepared.analysis.recommendations.map((item, index) => `${index + 1}. ${item}`).join("\n")}`);
        if (canManageMedia && geminiReady) {
          const media = await generateCommercialVisual({ kind, prompt: prepared.visualPrompt, product: campaignProduct, aspectRatio, duration });
          if (!media.ok) {
            setError(`Le texte et le brief sont prêts. Le média n’a pas pu être généré : ${media.error}`);
            return;
          }
          const selected = { id: `generated-${Date.now()}`, title: media.asset.title, url: media.asset.url, kind: media.asset.kind, createdAt: new Date().toISOString() };
          setAsset(selected); setAssets((current) => current ? [selected, ...current] : current);
          setNotice("Campagne complète créée : analyse, texte et média sont réunis dans l’aperçu.");
        } else {
          setNotice(canManageMedia ? "L’analyse, le texte et le brief sont prêts. Générez ou choisissez le média dans cet éditeur." : "L’analyse, le texte et le brief sont prêts. L’accès de votre profil ne permet pas de générer ou téléverser un média.");
        }
      } catch (cause) { setError(cause instanceof Error ? cause.message : "La campagne complète n’a pas pu être créée."); }
    });
  }

  function generateText() {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const draft = await draftCommercialMaterial({ type: supportType, objective: [campaignObjective, audience && `Audience visée : ${audience}`, offer && `Offre : ${offer}`, campaignCity && `Zone : ${campaignCity}`].filter(Boolean).join("\n"), product: campaignProduct, channel, tone });
        setTitle(draft.title); setText(draft.content); setAiUsed(draft.aiUsed);
        setNotice("Le texte est prêt dans le même brouillon que le média.");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Le texte n’a pas pu être rédigé."); }
    });
  }

  function improveVisualBrief() {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await refineCommercialVisualBrief({ objective: campaignObjective, audience, city: campaignCity, product: campaignProduct, offer, channel, style: visualStyle, currentPrompt: prompt });
        setPrompt(result.prompt); setNotice(result.aiUsed ? "L’agent IA a amélioré le brief visuel." : "Brief visuel adapté aux critères (modèle de secours). Vous pouvez le modifier.");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "L’agent n’a pas pu améliorer le brief visuel."); }
    });
  }

  function generateMedia() {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await generateCommercialVisual({ kind, prompt, product: campaignProduct, aspectRatio, duration });
        if (!result.ok) { setError(result.error); return; }
        const selected = { id: `generated-${Date.now()}`, title: result.asset.title, url: result.asset.url, kind: result.asset.kind, createdAt: new Date().toISOString() };
        setAsset(selected); setAssets((current) => current ? [selected, ...current] : current);
        setNotice("Le support est maintenant associé à cette campagne.");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Le support n’a pas pu être généré."); }
    });
  }

  function uploadFile(file?: File) {
    if (!file) return;
    setError(""); setNotice(""); setUploadProgress(0);
    startTransition(async () => {
      try {
        const uploadKind = file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name) ? "video" : "image";
        const url = await uploadMedia(file, sellerMode ? "boutique" : "kit", setUploadProgress);
        const saved = await registerCommercialUpload({ url, filename: file.name, kind: uploadKind });
        const selected = { id: `uploaded-${Date.now()}`, title: saved.title, url: saved.url, kind: saved.kind, createdAt: new Date().toISOString() };
        setAsset(selected); setKind(uploadKind); setAssets((current) => current ? [selected, ...current] : current);
        setNotice("Le support téléversé est maintenant associé à cette campagne.");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Le téléversement a échoué."); }
      finally { setUploadProgress(null); }
    });
  }

  function loadKit() {
    if (!canManageMedia) return;
    setError("");
    startTransition(async () => {
      try { setAssets(await listCommercialMediaAssets()); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Le kit marketing n’a pas pu être chargé."); }
    });
  }

  async function copyText() {
    if (!text.trim()) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else throw new Error("Clipboard API indisponible");
      setCopied(true); setNotice("Texte copié. Le support sélectionné reste dans l’éditeur."); window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (copied) { setCopied(true); setNotice("Texte copié. Le support sélectionné reste dans l’éditeur."); window.setTimeout(() => setCopied(false), 1800); }
      else {
        const editor = publicationTextareaRef.current;
        editor?.focus();
        editor?.select();
        setError("");
        setNotice("La copie automatique est bloquée par le navigateur. Le texte de publication est sélectionné : appuyez sur Ctrl+C (ou ⌘C sur Mac), puis collez-le dans Facebook/Instagram.");
      }
    }
  }

  async function openChannel() {
    if (!text.trim()) { setError("Ajoutez le texte de campagne avant d’ouvrir un réseau."); return; }
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    const copyPromise = copyText();
    if (asset && typeof navigator.share === "function" && typeof navigator.canShare === "function") {
      try {
        const response = await fetch(asset.url);
        if (response.ok) {
          const blob = await response.blob();
          const extension = asset.kind === "video" ? "mp4" : blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
          const file = new File([blob], `${title || "jamaal-campagne"}.${extension}`, { type: blob.type || (asset.kind === "image" ? "image/jpeg" : "video/mp4") });
          const data: ShareData = { title, text, files: [file] };
          if (navigator.canShare(data)) {
            await navigator.share(data);
            popup?.close();
            setNotice("Le texte et le média ont été transmis au menu de partage. Choisissez Facebook pour continuer.");
            return;
          }
        }
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") { popup?.close(); return; }
      }
    }
    const url = channel === "Facebook"
      ? "https://www.facebook.com/"
      : channel === "TikTok" ? "https://www.tiktok.com/upload" : channel === "Instagram" ? "https://www.instagram.com/" : "https://wa.me/?text=" + encodeURIComponent(text);
    if (popup) popup.location.href = url;
    await copyPromise;
    if (asset) {
      // A normal browser link cannot inject a local file into Facebook or Instagram's
      // composer. Prepare the media as a download so it is ready to attach there.
      try {
        const response = await fetch(asset.url);
        if (response.ok) {
          const objectUrl = URL.createObjectURL(await response.blob());
          const download = document.createElement("a");
          download.href = objectUrl;
          download.download = asset.title || (asset.kind === "video" ? "jamaal-campagne.mp4" : "jamaal-campagne.jpg");
          document.body.appendChild(download);
          download.click();
          download.remove();
          window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        }
      } catch { /* The preview still offers its own open/download control. */ }
      const steps: Record<string, string> = {
        Facebook: `Le texte est copié et « ${asset.title} » est prêt dans vos téléchargements. Facebook ne préremplit pas son compositeur depuis un lien : créez une publication, ajoutez la photo/vidéo téléchargée et collez le texte.`,
        Instagram: `Le texte est copié et « ${asset.title} » est prêt dans vos téléchargements. Dans Instagram, créez une publication ou un Reel, choisissez le média téléchargé et collez le texte en légende.`,
        TikTok: `TikTok est ouvert. Importez « ${asset.title} », puis collez le texte dans la description.`,
        WhatsApp: `WhatsApp est ouvert avec le texte. Choisissez le destinataire, joignez « ${asset.title} » avec le trombone, puis envoyez.`,
      };
      setNotice(steps[channel] ?? `Joignez « ${asset.title} » dans ${channel}, puis collez le texte.`);
    }
  }

  return <div className={fullscreen ? "fixed inset-0 z-[120] overflow-y-auto bg-[#f3ebe1] p-2 sm:p-5" : ""}>
    <section id="editeur-campagne" className={`scroll-mt-5 rounded-2xl border-2 border-emerald-200 bg-white p-5 shadow-sm sm:p-6 ${fullscreen ? "mx-auto min-h-full max-w-7xl" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><Sparkles size={21} /></span><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">{sellerMode ? "Votre conseiller IA" : "Éditeur de campagne"}</p><h2 className="mt-1 font-serif-display text-xl font-semibold text-navy">Texte et média dans le même brouillon</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-navy/65">{sellerMode ? "L’agent s’appuie sur vos ventes et le catalogue JAMAAL pour vous conseiller, puis prépare le texte et le support à publier." : "L’IA peut analyser le marché, rédiger le support complet, améliorer chaque partie et créer le visuel."}</p></div></div><div className="flex items-center gap-2">{asset && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900"><Check size={14} />Support associé</span>}<button type="button" onClick={() => setFullscreen((value) => !value)} aria-label={fullscreen ? "Quitter le plein écran" : "Ouvrir en plein écran"} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold text-navy">{fullscreen ? <Minimize2 size={15} /> : <Expand size={15} />}{fullscreen ? "Réduire" : "Plein écran"}</button></div></div>
    <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-navy">Brief de campagne</h3><p className="mt-1 text-xs leading-5 text-navy/60">Choisissez les critères : l’agent s’en sert pour l’analyse, le texte et le visuel.</p></div><button type="button" onClick={createCompleteSupport} disabled={pending} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 text-xs font-semibold text-white disabled:opacity-60"><Sparkles size={15} />{pending ? "L’agent prépare…" : "Créer tout le support avec l’IA"}</button></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <label className="block text-xs font-semibold text-navy">Objectif<textarea value={campaignObjective} onChange={(event) => setCampaignObjective(event.target.value)} maxLength={500} rows={2} placeholder="Ex. faire découvrir les nouveautés" className={field} /></label>
        <label className="block text-xs font-semibold text-navy">Audience visée<input value={audience} onChange={(event) => setAudience(event.target.value)} maxLength={240} placeholder="Ex. clientes cherchant un parfum frais" className={field} /></label>
        <label className="block text-xs font-semibold text-navy">Zone<input value={campaignCity} onChange={(event) => setCampaignCity(event.target.value)} maxLength={80} placeholder="Sénégal, Dakar, Thiès…" className={field} /></label>
        <label className="block text-xs font-semibold text-navy">Produit / catégorie<input value={campaignProduct} onChange={(event) => setCampaignProduct(event.target.value)} maxLength={120} placeholder="Parfum, soin, référence catalogue" className={field} /></label>
        <label className="block text-xs font-semibold text-navy">Offre ou appel à l’action<input value={offer} onChange={(event) => setOffer(event.target.value)} maxLength={240} placeholder="Ex. découvrir le catalogue" className={field} /></label>
        <label className="block text-xs font-semibold text-navy">Support à créer<select value={supportType} onChange={(event) => setSupportType(event.target.value as CommercialDraftType)} className={field}><option value="social_post">Publication sociale</option><option value="prospectus">Prospectus / flyer</option><option value="correspondence">Correspondance commerciale</option><option value="reseller_pitch">Argumentaire revendeur</option><option value="strategy_brief">Stratégie commerciale</option></select></label>
        <fieldset className="block text-xs font-semibold text-navy"><legend>Réseau de publication</legend><div className="mt-1.5 flex flex-wrap gap-2">{["Facebook", "Instagram", "TikTok", "WhatsApp"].map((item) => <button type="button" key={item} aria-pressed={channel === item} onClick={() => setChannel(item)} className={`min-h-10 rounded-full border px-3 text-xs font-semibold transition ${channel === item ? "border-emerald-800 bg-emerald-800 text-white" : "border-line bg-white text-navy hover:border-emerald-700"}`}>{item}</button>)}</div></fieldset>
        <label className="block text-xs font-semibold text-navy">Ton<select value={tone} onChange={(event) => setTone(event.target.value)} className={field}>{["Chaleureux et professionnel", "Élégant", "Direct et concis", "Convaincant", "Familier sénégalais, avec mesure"].map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="block text-xs font-semibold text-navy">Style visuel<input value={visualStyle} onChange={(event) => setVisualStyle(event.target.value)} maxLength={200} placeholder="Élégant, naturel, couleurs chaudes…" className={field} /></label>
      </div>
      {campaignInsight && <div className="mt-3 rounded-xl border border-line bg-white p-3"><p className="text-xs font-semibold text-emerald-800">Analyse et recommandations IA</p><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-navy/75">{campaignInsight}</p></div>}
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <div className="space-y-3.5">
        <label className="block text-sm font-medium text-navy">Nom de campagne<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className={field} /></label>
        <label className="block text-sm font-medium text-navy">Texte de publication<textarea ref={publicationTextareaRef} value={text} onChange={(event) => setText(event.target.value)} maxLength={5000} rows={9} placeholder="Le texte généré par la préparation complète apparaîtra ici. Vous pourrez le modifier." className={field} /></label>
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-navy/55">{aiUsed ? "Texte proposé par l’IA · à relire" : text ? "Texte de campagne · modifiable" : "Aucun texte ajouté"}</span><button type="button" onClick={generateText} disabled={pending} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-800 px-3 text-xs font-semibold text-emerald-900 disabled:opacity-60"><Sparkles size={14} />Rédiger / renouveler le texte</button></div>
        <div className="rounded-xl border border-line bg-cream/40 p-3">
          <p className="text-xs font-semibold text-navy">Brief du média</p>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={1200} rows={4} placeholder="Décrivez le support visuel à créer…" className={field} />
          <button type="button" onClick={improveVisualBrief} disabled={pending} className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-800 bg-white px-3 text-xs font-semibold text-emerald-900 disabled:opacity-60"><Sparkles size={14} />Demander à l’IA d’améliorer le brief</button>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-medium text-navy">Type<select value={kind} onChange={(event) => { const next = event.target.value as "image" | "video"; setKind(next); if (next === "video" && aspectRatio === "1:1") setAspectRatio("9:16"); }} className={field}><option value="image">Image</option><option value="video">Vidéo</option></select></label>
            <label className="text-xs font-medium text-navy">Format<select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value as typeof aspectRatio)} className={field}><option value="9:16">Vertical · stories / TikTok</option>{kind === "image" && <option value="1:1">Carré · Instagram</option>}<option value="16:9">Paysage · Facebook</option></select></label>
          </div>
          {kind === "video" && <label className="mt-2 block text-xs font-medium text-navy">Durée<select value={duration} onChange={(event) => setDuration(Number(event.target.value))} className={field}>{[5, 8, 10, 15].map((seconds) => <option key={seconds} value={seconds}>{seconds} secondes</option>)}</select></label>}
          {!geminiReady && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">Génération Gemini non configurée. Le téléversement et le choix d’un média du kit restent disponibles.</p>}
          <div className="mt-3 grid gap-2 sm:grid-cols-2"><button type="button" onClick={generateMedia} disabled={!canManageMedia || pending || !geminiReady || prompt.trim().length < 12} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50"><Sparkles size={14} />{pending ? "Traitement…" : `Générer ${kind === "image" ? "l’image" : "la vidéo"}`}</button><label className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line px-3 text-xs font-semibold text-navy ${!canManageMedia || pending ? "opacity-50" : ""}`}><FileUp size={14} />Téléverser<input type="file" disabled={!canManageMedia || pending} accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm" className="sr-only" onChange={(event) => { uploadFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
          {canManageMedia && <button type="button" onClick={loadKit} disabled={pending} className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold text-navy disabled:opacity-50"><FolderOpen size={14} />Choisir un média déjà dans le kit</button>}
          {uploadProgress !== null && <div className="mt-2"><div className="flex justify-between text-xs text-navy/65"><span>Envoi au kit marketing…</span><span>{uploadProgress}%</span></div><progress value={uploadProgress} max={100} className="mt-1 h-2 w-full accent-emerald-700" /></div>}
          {assets && <div className="mt-2 max-h-36 space-y-1 overflow-auto rounded-lg border border-line bg-white p-2">{assets.length ? assets.map((item) => <button key={item.id} type="button" onClick={() => { setAsset(item); setKind(item.kind); }} className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-cream ${asset?.id === item.id ? "bg-emerald-50 text-emerald-900" : "text-navy"}`}><span className="truncate">{item.kind === "image" ? "Image" : "Vidéo"} · {item.title}</span><span className="shrink-0">{asset?.id === item.id ? "Sélectionné" : "Choisir"}</span></button>) : <p className="p-2 text-xs text-navy/60">Le kit ne contient pas encore de média.</p>}</div>}
        </div>
      </div>
      <div className="space-y-3 rounded-xl border border-line bg-cream/40 p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Aperçu final de campagne</p>
        <div className="rounded-xl border border-line bg-white p-4"><p className="text-sm font-semibold text-navy">{title || "Campagne JAMAAL"}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-navy/80">{text || "Le texte de campagne apparaîtra ici."}</p></div>
        <div className="overflow-hidden rounded-xl border border-line bg-white">{asset ? <>{asset.kind === "image" ? <Image src={asset.url} alt={asset.title} width={1200} height={1200} unoptimized className="max-h-[440px] w-full object-contain" /> : <video src={asset.url} controls playsInline className="max-h-[440px] w-full bg-black" />}<div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3"><span className="min-w-0 truncate text-xs font-medium text-navy">{asset.title}</span><a href={asset.url} download target="_blank" rel="noreferrer" className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-emerald-800 px-3 text-xs font-semibold text-emerald-900"><Download size={14} />Ouvrir / télécharger</a></div></> : <div className="flex min-h-48 flex-col items-center justify-center p-4 text-center"><span className="rounded-full bg-cream p-3 text-emerald-800">{kind === "image" ? <ImagePlus size={22} /> : <Video size={22} />}</span><p className="mt-3 text-sm font-semibold text-navy">Aucun support associé</p><p className="mt-1 max-w-sm text-xs leading-5 text-navy/60">Générez, téléversez ou choisissez un média du kit. Il apparaîtra ici dans le même brouillon que le texte.</p></div>}</div>
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice && <p role="status" className="text-xs text-emerald-800">{notice}</p>}
        <div className="flex flex-wrap gap-2 border-t border-line pt-3"><button type="button" onClick={copyText} disabled={!text.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-navy disabled:opacity-50">{copied ? <Check size={14} /> : <ClipboardCopy size={14} />}{copied ? "Texte copié" : "Copier le texte"}</button><button type="button" onClick={openChannel} disabled={!text.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white disabled:opacity-50"><ExternalLink size={14} />{asset ? `Préparer pour ${channel}` : `Ouvrir ${channel}`}</button><a href={`/admin/whatsapp/campagnes?${new URLSearchParams({ target: "CLIENTS", title, body: text }).toString()}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#16834b] bg-white px-3 text-xs font-semibold text-[#16834b]">Préparer l’envoi WhatsApp</a>{asset && <button type="button" onClick={() => setAsset(null)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-navy"><Trash2 size={14} />Retirer le média</button>}</div>
        <p className="text-xs leading-5 text-navy/55">{asset ? "Le partage natif peut joindre le texte et le média sur certains téléphones. Sur ordinateur, le texte est copié et le support est téléchargé pour être ajouté manuellement. Facebook et Instagram ne permettent pas à ce bouton de préremplir leur compositeur : la publication directe nécessite une connexion API Meta autorisée." : `Le texte est copié avant l’ouverture de ${channel}.`}</p>
      </div>
    </div>
  </section>
  </div>;
}
