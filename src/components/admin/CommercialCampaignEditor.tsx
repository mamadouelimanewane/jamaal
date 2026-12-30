"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Check, ClipboardCopy, Download, ExternalLink, FileUp, FolderOpen, ImagePlus, Sparkles, Trash2, Video } from "lucide-react";
import { draftCommercialMaterial, listCommercialMediaAssets, type CommercialMediaAsset } from "@/lib/actions/commercial-agent";
import { generateCommercialVisual, registerCommercialUpload } from "@/lib/actions/commercial-media";
import { uploadMedia } from "@/lib/media-upload";

type Draft = { title: string; content: string; aiUsed: boolean };
const field = "mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy outline-none focus:border-emerald-700";

export function CommercialCampaignEditor({ initialDraft, initialPrompt, objective, city, product, geminiReady, canManageMedia }: { initialDraft: Draft | null; initialPrompt: string; objective: string; city: string; product: string; geminiReady: boolean; canManageMedia: boolean }) {
  const [title, setTitle] = useState(initialDraft?.title ?? "Campagne JAMAAL");
  const [text, setText] = useState(initialDraft?.content ?? "");
  const [aiUsed, setAiUsed] = useState(initialDraft?.aiUsed ?? false);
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

  function generateText() {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const draft = await draftCommercialMaterial({ type: "social_post", objective: [objective, city && `Zone : ${city}`].filter(Boolean).join("\n"), product, channel, tone: "Chaleureux et professionnel" });
        setTitle(draft.title); setText(draft.content); setAiUsed(draft.aiUsed);
        setNotice("Le texte est prêt dans le même brouillon que le média.");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Le texte n’a pas pu être rédigé."); }
    });
  }

  function generateMedia() {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await generateCommercialVisual({ kind, prompt, product, aspectRatio, duration });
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
        const url = await uploadMedia(file, "kit", setUploadProgress);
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
    try { await navigator.clipboard.writeText(text); setCopied(true); setNotice("Texte copié. Le support sélectionné reste dans l’éditeur."); window.setTimeout(() => setCopied(false), 1800); }
    catch { setError("La copie automatique a échoué ; sélectionnez le texte pour le copier."); }
  }

  function openChannel() {
    if (!text.trim()) { setError("Ajoutez le texte de campagne avant d’ouvrir un réseau."); return; }
    const url = channel === "Facebook"
      ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent("https://www.jamaal.sn")}&quote=${encodeURIComponent(text)}`
      : channel === "TikTok" ? "https://www.tiktok.com/upload" : channel === "Instagram" ? "https://www.instagram.com/" : "https://wa.me/?text=" + encodeURIComponent(text);
    window.open(url, "_blank", "noopener,noreferrer");
    void copyText();
  }

  return <section id="editeur-campagne" className="scroll-mt-5 rounded-2xl border-2 border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><Sparkles size={21} /></span><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">Éditeur de campagne</p><h2 className="mt-1 font-serif-display text-xl font-semibold text-navy">Texte et média dans le même brouillon</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-navy/65">Composez le message, sélectionnez une image ou vidéo et vérifiez le rendu ici avant de diffuser.</p></div></div>{asset && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900"><Check size={14} />Support associé</span>}</div>
    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <div className="space-y-3.5">
        <label className="block text-sm font-medium text-navy">Nom de campagne<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className={field} /></label>
        <label className="block text-sm font-medium text-navy">Texte de publication<textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={5000} rows={9} placeholder="Le texte généré par la préparation complète apparaîtra ici. Vous pourrez le modifier." className={field} /></label>
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-navy/55">{aiUsed ? "Texte proposé par l’IA · à relire" : text ? "Texte de campagne · modifiable" : "Aucun texte ajouté"}</span><button type="button" onClick={generateText} disabled={pending} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-800 px-3 text-xs font-semibold text-emerald-900 disabled:opacity-60"><Sparkles size={14} />Rédiger / renouveler le texte</button></div>
        <label className="block text-sm font-medium text-navy">Réseau de diffusion<select value={channel} onChange={(event) => setChannel(event.target.value)} className={field}>{["Facebook", "Instagram", "TikTok", "WhatsApp"].map((item) => <option key={item}>{item}</option>)}</select></label>
        <div className="rounded-xl border border-line bg-cream/40 p-3">
          <p className="text-xs font-semibold text-navy">Brief du média</p>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={1200} rows={4} placeholder="Décrivez le support visuel à créer…" className={field} />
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
        <div className="flex flex-wrap gap-2 border-t border-line pt-3"><button type="button" onClick={copyText} disabled={!text.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-navy disabled:opacity-50">{copied ? <Check size={14} /> : <ClipboardCopy size={14} />}{copied ? "Texte copié" : "Copier le texte"}</button><button type="button" onClick={openChannel} disabled={!text.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white disabled:opacity-50"><ExternalLink size={14} />Ouvrir {channel}</button><a href={`/admin/whatsapp/campagnes?${new URLSearchParams({ target: "CLIENTS", title, body: text }).toString()}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#16834b] bg-white px-3 text-xs font-semibold text-[#16834b]">Préparer l’envoi WhatsApp</a>{asset && <button type="button" onClick={() => setAsset(null)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-navy"><Trash2 size={14} />Retirer le média</button>}</div>
        <p className="text-xs leading-5 text-navy/55">Le texte et le support restent réunis dans cet éditeur. Pour Instagram, TikTok, Facebook ou WhatsApp, téléchargez le média puis joignez-le dans l’application de diffusion ; JAMAAL ne l’envoie pas automatiquement aux réseaux.</p>
      </div>
    </div>
  </section>;
}
