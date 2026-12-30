"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Download, FileUp, ImagePlus, Sparkles, Video } from "lucide-react";
import { generateCommercialVisual, registerCommercialUpload } from "@/lib/actions/commercial-media";
import { uploadMedia } from "@/lib/media-upload";

const field = "mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy outline-none focus:border-emerald-700";

export function CommercialMediaStudio({ geminiReady, initialPrompt, initialProduct }: { geminiReady: boolean; initialPrompt: string; initialProduct: string }) {
  const [kind, setKind] = useState<"image" | "video">("image");
  const [source, setSource] = useState<"generate" | "upload">("generate");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [product, setProduct] = useState(initialProduct);
  const [aspectRatio, setAspectRatio] = useState<"1:1" | "9:16" | "16:9">("9:16");
  const [duration, setDuration] = useState(8);
  const [asset, setAsset] = useState<{ title: string; url: string; kind: "image" | "video" } | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  function generate() {
    setError(""); setAsset(null);
    startTransition(async () => {
      try {
        const result = await generateCommercialVisual({ kind, prompt, product, aspectRatio, duration });
        if (!result.ok) { setError(result.error); return; }
        setAsset(result.asset);
      }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Le média n’a pas pu être généré."); }
    });
  }

  function uploadFile(file?: File) {
    if (!file) return;
    setError(""); setAsset(null); setUploadProgress(0);
    startTransition(async () => {
      try {
        const uploadKind = file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name) ? "video" : "image";
        const url = await uploadMedia(file, "kit", setUploadProgress);
        const saved = await registerCommercialUpload({ url, filename: file.name, kind: uploadKind });
        setAsset(saved); setKind(uploadKind);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Le fichier n’a pas pu être téléversé."); }
      finally { setUploadProgress(null); }
    });
  }

  return <section id="studio-visuel" className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><ImagePlus size={21} /></span><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">Studio visuel IA</p><h2 className="mt-1 font-serif-display text-xl font-semibold text-navy">Créer une image ou une vidéo</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-navy/65">Décrivez la scène et choisissez le format. Les créations sont enregistrées automatiquement dans le kit marketing JAMAAL.</p></div></div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(280px,.82fr)_minmax(0,1.18fr)]">
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2" aria-label="Choisir une source de média"><button type="button" onClick={() => { setSource("generate"); setAsset(null); }} className={`min-h-10 rounded-xl border px-3 text-sm font-semibold ${source === "generate" ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-line text-navy"}`}>Créer avec l’IA</button><button type="button" onClick={() => { setSource("upload"); setAsset(null); }} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold ${source === "upload" ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-line text-navy"}`}><FileUp size={16} />Téléverser</button></div>
        {source === "generate" ? <>
        <div className="grid grid-cols-2 gap-2" aria-label="Format du média">
          <button type="button" onClick={() => { setKind("image"); setAsset(null); }} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold ${kind === "image" ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-line text-navy"}`}><ImagePlus size={16} />Image</button>
          <button type="button" onClick={() => { setKind("video"); setAsset(null); if (aspectRatio === "1:1") setAspectRatio("9:16"); }} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold ${kind === "video" ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-line text-navy"}`}><Video size={16} />Vidéo</button>
        </div>
        <label className="block text-sm font-medium text-navy">Description du visuel<textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1200} rows={5} placeholder="Ex. Une composition élégante autour d’un parfum, fleurs blanches, lumière douce, ambiance Dakar en fin de journée…" className={field} /></label>
        <label className="block text-sm font-medium text-navy">Produit du catalogue (facultatif)<input value={product} onChange={(e) => setProduct(e.target.value)} maxLength={120} placeholder="Nom, famille ou catégorie" className={field} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium text-navy">Format<select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as typeof aspectRatio)} className={field}><option value="9:16">Vertical · Stories / TikTok</option>{kind === "image" && <option value="1:1">Carré · Instagram</option>}<option value="16:9">Paysage · Facebook / vidéo</option></select></label>{kind === "video" && <label className="block text-sm font-medium text-navy">Durée<select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={field}>{[5, 8, 10, 15].map((seconds) => <option key={seconds} value={seconds}>{seconds} secondes</option>)}</select></label>}</div>
        {!geminiReady && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Connecteur Google Gemini en attente : ajoutez <strong>GOOGLE_AI_API_KEY</strong> aux variables Vercel. Le téléversement de fichiers reste disponible.</p>}
        <button type="button" onClick={generate} disabled={pending || !geminiReady || prompt.trim().length < 12} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60"><Sparkles size={16} />{pending ? "Création en cours… cela peut prendre quelques minutes" : `Générer ${kind === "image" ? "l’image" : "la vidéo"}`}</button>
        <p className="text-xs leading-5 text-navy/55">La génération vidéo peut prendre plusieurs minutes et consomme le quota Google AI. Vérifiez le rendu, les droits d’utilisation et la fidélité du produit avant diffusion. Pour représenter exactement un emballage, importez une photo réelle dans le kit marketing.</p>
        <div className="rounded-xl border border-line bg-cream/40 p-3"><p className="text-xs font-semibold text-navy">Connecteur utilisé</p><p className="mt-1 text-xs text-navy/65">Google Gemini · génération d’images et clips vidéo</p><p className={`mt-1 text-[11px] font-semibold ${geminiReady ? "text-emerald-800" : "text-amber-800"}`}>{geminiReady ? "Configuré" : "Clé serveur à ajouter"}</p><p className="mt-2 border-t border-line pt-2 text-[11px] leading-4 text-navy/55">Autres connecteurs possibles à raccorder : OpenAI Images pour les visuels, Runway pour les vidéos. Ils ne sont pas encore activés dans JAMAAL.</p></div>
        </> : <div className="space-y-3"><label className="block text-sm font-medium text-navy">Choisir une image ou vidéo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm" disabled={pending} onChange={(e) => { uploadFile(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} className={`${field} file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-900`} /></label><p className="text-xs leading-5 text-navy/55">Images : JPEG, PNG, WebP, AVIF (10 Mo max après compression). Vidéos : MP4, MOV ou WebM (100 Mo max). Le fichier est envoyé directement au stockage sécurisé du kit marketing.</p>{uploadProgress !== null && <div><div className="flex justify-between text-xs text-navy/65"><span>Téléversement…</span><span>{uploadProgress}%</span></div><progress value={uploadProgress} max={100} className="mt-1 h-2 w-full accent-emerald-700" /></div>}<div className="rounded-xl border border-line bg-cream/40 p-3"><p className="text-xs font-semibold text-navy">Connecteurs de stockage</p><p className="mt-1 text-xs text-navy/65">Vercel Blob · envoi direct depuis téléphone ou ordinateur</p></div></div>}
      </div>
      <div className="min-h-72 rounded-xl border border-line bg-cream/40 p-4 sm:p-5">
        {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {asset ? <><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">Enregistré dans le kit marketing</p><h3 className="mt-1 font-semibold text-navy">{asset.title}</h3></div><a href={asset.url} download target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-800 bg-white px-3 text-xs font-semibold text-emerald-900"><Download size={14} />Ouvrir / télécharger</a></div>{asset.kind === "image" ? <Image src={asset.url} alt={asset.title} width={1200} height={1200} unoptimized className="mt-4 max-h-[560px] w-full rounded-xl bg-white object-contain" /> : <video src={asset.url} controls playsInline className="mt-4 max-h-[560px] w-full rounded-xl bg-black" />}</> : <div className="flex min-h-64 flex-col items-center justify-center text-center"><span className="rounded-full bg-white p-4 text-emerald-800">{kind === "image" ? <ImagePlus size={25} /> : <Video size={25} />}</span><p className="mt-3 text-sm font-semibold text-navy">Votre création apparaîtra ici</p><p className="mt-1 max-w-xs text-xs leading-5 text-navy/60">Le fichier sera prévisualisé ici et disponible dans le kit marketing après génération.</p></div>}
      </div>
    </div>
  </section>;
}
