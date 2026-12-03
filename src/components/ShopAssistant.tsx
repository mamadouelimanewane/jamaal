"use client";

import { useLocale, useT, useSiteWhatsApp, usePrice } from "@/components/i18n/LocaleProvider";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CreditCard, Loader2, Mic, RotateCcw, SendHorizontal, ShoppingBag, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { ConseillereAvatar } from "@/components/ConseillereAvatar";
import { speakableText, speechChunks } from "@/lib/speakable-text";
import { askAssistantApi, type AssistantCartAction, type AssistantOrderInfo } from "@/lib/assistant-client";
import type { ChatMessage } from "@/lib/ai/assistant";
import { useCartStore, type CartItem } from "@/lib/cart-store";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { whatsappLink } from "@/lib/contact";

const SUGGESTIONS = [
  "Comment acheter en ligne ?",
  "Un parfum frais pour homme",
  "Fais-moi un panier de 30 000 FCFA",
  "Je veux commander mon panier",
  "Un parfum comme Baccarat Rouge 540",
  "Un cadeau pour une femme qui aime la vanille",
  "Combien coûte la livraison ?",
  "Suivre ma commande",
  "Comment réserver un produit en commande ?",
];

const STORAGE_BASE = "jamaal_conseil_v1";
const WELCOME =
  "Bonjour, je suis Jamila, votre conseillère JAMAAL. Je suis votre guide d'achat en ligne, à l'écrit ou à la voix : maintenez le micro appuyé et parlez-moi, je vous réponds par écrit et à voix haute.\n\nJe vous aide à :\n• choisir un parfum ou un soin ;\n• faire votre marché selon votre budget ;\n• remplir le panier et connaître le total exact ;\n• commander, payer et suivre la livraison.\n\nQue cherchez-vous ?";

const VOICE_PREFIX = "[vocal] ";
/** Un court silence : sert à autoriser le son sur téléphone au moment où l'on touche le micro. */
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const MAX_VOICE_SEC = 60;
const SPEECH_LANG: Record<string, string> = { fr: "fr-FR", en: "en-GB", ar: "ar-SA", it: "it-IT" };


type AssistantUiMessage = ChatMessage & {
  cartActions?: AssistantCartAction[];
  /** Panier avant les changements de ce message (bouton « Annuler »). */
  cartBefore?: CartItem[];
  undone?: boolean;
  order?: AssistantOrderInfo;
};

/** Conseillère virtuelle de la boutique : bulle flottante au-dessus du bouton WhatsApp. */
/** Boutique d'un revendeur (/c/<slug>) : Jamila y accueille au nom du revendeur et lui rattache les commandes. */
export type ShopAssistantShop = { slug: string; name: string; whatsappUrl: string | null };

export function ShopAssistant({ shop }: { shop?: ShopAssistantShop } = {}) {
  const tr = useT();
  const locale = useLocale();
  const formatPrice = usePrice();
  const siteWa = useSiteWhatsApp();
  // Conversation propre à chaque boutique de revendeur (le contexte et le revendeur diffèrent).
  const STORAGE_KEY = shop ? `${STORAGE_BASE}:${shop.slug}` : STORAGE_BASE;
  const contactUrl = shop?.whatsappUrl ?? whatsappLink(siteWa.number);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantUiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<"idle" | "starting" | "rec" | "busy">("idle");
  const [voiceSec, setVoiceSec] = useState(0);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakToken = useRef(0);
  const cancelRef = useRef(false);
  const pendingStop = useRef<"send" | "cancel" | null>(null);
  const press = useRef<{ at: number; x: number } | null>(null);
  const [hold, setHold] = useState<{ slide: number } | null>(null);
  const voiceTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Conversation gardée pendant la visite (changement de page compris), confort uniquement.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture unique du stockage du navigateur
      if (saved) setMessages(JSON.parse(saved) as AssistantUiMessage[]);
    } catch {}
  }, [STORAGE_KEY]);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30).map(({ role, text, order }) => ({ role, text, ...(order ? { order } : {}) }))));
    } catch {}
    if (open && (messages.length || loading)) bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading, open, STORAGE_KEY]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSpeakingIndex(null);
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Fermeture de la fenêtre : on coupe la voix et le micro.
  useEffect(() => {
    if (open) return;
    speakToken.current++;
    try {
      audioRef.current?.pause();
      window.speechSynthesis?.cancel();
    } catch {}
    if (recRef.current?.state === "recording") {
      cancelRef.current = true;
      recRef.current.stop();
    }
  }, [open]);
  useEffect(() => () => {
    if (voiceTimer.current) clearInterval(voiceTimer.current);
    recRef.current?.stream.getTracks().forEach((t) => t.stop());
    audioRef.current?.pause();
  }, []);
  useEffect(() => {
    if (voice === "rec" && voiceSec >= MAX_VOICE_SEC && recRef.current?.state === "recording") recRef.current.stop();
  }, [voice, voiceSec]);

  /**
   * Téléphones (iPhone surtout) : le son ne peut partir qu'après un geste de l'utilisateur. On « déverrouille »
   * le lecteur audio et la synthèse vocale au moment où il touche le micro, pour que Jamila puisse répondre à voix haute.
   */
  function unlockAudio() {
    try {
      if (!audioRef.current) audioRef.current = new Audio();
      const a = audioRef.current;
      a.src = SILENT_WAV;
      a.play().catch(() => {});
      const synth = window.speechSynthesis;
      if (synth) {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        synth.speak(u);
      }
    } catch {}
  }

  function stopSpeaking() {
    speakToken.current++;
    try {
      audioRef.current?.pause();
      window.speechSynthesis?.cancel();
    } catch {}
    setSpeakingIndex(null);
  }

  /** Lecture avec la voix du téléphone (secours si la voix de Jamila n'est pas disponible). */
  function browserSpeak(index: number, text: string, token: number) {
    const synth = window.speechSynthesis;
    if (!synth) return setSpeakingIndex(null);
    const u = new SpeechSynthesisUtterance(text);
    const lang = SPEECH_LANG[locale] ?? "fr-FR";
    u.lang = lang;
    u.rate = 0.98;
    const voices = synth.getVoices().filter((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2)));
    // Une voix de femme si le téléphone en propose une (Jamila est une conseillère).
    u.voice = voices.find((v) => /female|femme|amelie|amélie|audrey|marie|julie|denise|hortense|virginie|aurelie|samantha|alice|zira|hazel|libby|sonia|elsa|salma|laila/i.test(v.name)) ?? voices[0] ?? null;
    u.onend = () => speakToken.current === token && setSpeakingIndex(null);
    u.onerror = u.onend;
    synth.speak(u);
  }

  /** Voix de Jamila pour un morceau de texte (WAV), ou null si indisponible. */
  async function fetchVoice(text: string): Promise<string | null> {
    try {
      const res = await fetch("/api/assistant/boutique/voix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang: locale }) });
      return res.status === 200 ? URL.createObjectURL(await res.blob()) : null;
    } catch {
      return null;
    }
  }

  function playUrl(url: string, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (!audioRef.current) audioRef.current = new Audio();
      const a = audioRef.current;
      const done = (ok: boolean) => {
        URL.revokeObjectURL(url);
        resolve(ok && speakToken.current === token);
      };
      a.onended = () => done(true);
      a.onerror = () => done(false);
      a.onpause = () => a.ended || done(false);
      a.src = url;
      a.play().catch(() => done(false));
    });
  }

  /**
   * Jamila lit sa réponse à voix haute avec sa propre voix, phrase par phrase : le premier morceau part vite
   * et le suivant se prépare pendant la lecture. Sans voix disponible, le téléphone lit la réponse.
   */
  async function speakMessage(index: number, text: string) {
    const wasSpeaking = speakingIndex === index;
    stopSpeaking();
    if (wasSpeaking) return;
    const token = speakToken.current;
    const chunks = speechChunks(speakableText(text));
    if (!chunks.length) return;
    setSpeakingIndex(index);
    let next = fetchVoice(chunks[0]);
    for (let k = 0; k < chunks.length; k++) {
      const url = await next;
      if (speakToken.current !== token) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (!url) return browserSpeak(index, chunks.slice(k).join(" "), token);
      if (k + 1 < chunks.length) next = fetchVoice(chunks[k + 1]);
      if (!(await playUrl(url, token))) return;
    }
    if (speakToken.current === token) setSpeakingIndex(null);
  }

  // ---- Micro façon WhatsApp : appui long = on parle, on relâche = envoyé, on glisse à gauche = annulé.
  // Un simple toucher lance l'enregistrement « mains libres » : on touche Envoyer quand on a fini.
  async function startVoice() {
    setError(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return setError("Votre navigateur ne permet pas d'enregistrer : écrivez votre message.");
    stopSpeaking();
    cancelRef.current = false;
    pendingStop.current = null;
    setVoice("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (voiceTimer.current) clearInterval(voiceTimer.current);
        const blob = new Blob(chunks, { type: r.mimeType || type || "audio/webm" });
        if (cancelRef.current || blob.size < 1500) return setVoice("idle");
        setVoice("busy");
        try {
          const fd = new FormData();
          fd.append("audio", new File([blob], "vocal", { type: blob.type.split(";")[0] }));
          const res = await fetch("/api/assistant/boutique/vocal", { method: "POST", body: fd });
          const data = (await res.json().catch(() => null)) as { ok: boolean; text?: string; error?: string } | null;
          setVoice("idle");
          if (data?.ok && data.text) send(VOICE_PREFIX + data.text, true);
          else setError(data?.error ?? "Je n'ai pas pu écouter ce vocal : réessayez ou écrivez votre message.");
        } catch {
          setVoice("idle");
          setError("Connexion perdue, réessayez.");
        }
      };
      recRef.current = r;
      r.start();
      setVoiceSec(0);
      setVoice("rec");
      voiceTimer.current = setInterval(() => setVoiceSec((x) => x + 1), 1000);
      // Relâché (ou annulé) pendant que le micro démarrait.
      if (pendingStop.current) finishVoice(pendingStop.current);
    } catch {
      setVoice("idle");
      setError("Micro refusé : autorisez le micro, ou écrivez votre message.");
    }
  }

  function finishVoice(how: "send" | "cancel") {
    const r = recRef.current;
    if (!r || r.state !== "recording") {
      pendingStop.current = how;
      return;
    }
    cancelRef.current = how === "cancel";
    setHold(null);
    r.stop();
  }

  function onMicDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (loading || voice === "busy" || voice === "starting") return;
    if (voice === "rec") return finishVoice("send");
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    unlockAudio();
    press.current = { at: e.timeStamp, x: e.clientX };
    setHold({ slide: 0 });
    startVoice();
  }
  function onMicMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (!press.current || !hold) return;
    const slide = Math.max(0, press.current.x - e.clientX);
    if (slide > 90) {
      press.current = null;
      finishVoice("cancel");
    } else setHold({ slide });
  }
  function onMicUp(e: React.PointerEvent<HTMLButtonElement>) {
    const p = press.current;
    press.current = null;
    if (!p) return;
    // Toucher bref : enregistrement mains libres (bouton Envoyer). Appui long : envoyé au relâchement.
    if (e.timeStamp - p.at < 400) {
      setHold(null);
      return;
    }
    finishVoice("send");
  }

  async function send(question: string, spoken = false) {
    const q = question.trim();
    if (!q || loading) return;
    const next: AssistantUiMessage[] = [...messages, { role: "user", text: q.slice(0, 1000) }];
    setMessages(next);
    setInput("");
    setError(null);
    setLoading(true);
    try {
      const cart = useCartStore.getState().items.map((i) => ({ productId: i.productId, volumeLabel: i.volumeLabel, quantity: i.quantity, name: i.name }));
      const history = next.map(({ role, text }) => ({ role, text }));
      const res = await askAssistantApi("/api/assistant/boutique", history, fetch, { cart, locale, ...(shop ? { ref: shop.slug } : {}) });
      if (res.ok) {
        const before = useCartStore.getState().items;
        if (res.cartActions?.length) applyCartActions(res.cartActions);
        // Commande passée : le panier commandé est vidé (il est dans la commande).
        if (res.order) useCartStore.getState().clear();
        // Question posée à la voix : Jamila répond aussi à voix haute.
        if (spoken) setTimeout(() => speakMessage(next.length, res.text), 50);
        setMessages([
          ...next,
          {
            role: "assistant",
            text: res.text,
            ...(res.cartActions?.length && !res.order ? { cartActions: res.cartActions, cartBefore: before } : {}),
            ...(res.order ? { order: res.order } : {}),
          },
        ]);
      } else setError(res.error);
    } catch {
      setError("Connexion perdue, réessayez.");
    } finally {
      setLoading(false);
    }
  }

  // Sur téléphone, la fenêtre couvre la page : on la ferme quand le client suit un lien.
  const onNavigate = () => {
    if (window.matchMedia("(max-width: 639px)").matches) setOpen(false);
  };

  function applyCartActions(actions: AssistantCartAction[]) {
    const store = useCartStore.getState();
    for (const a of actions) {
      const exists = useCartStore.getState().items.some((i) => i.productId === a.item.productId && i.volumeLabel === a.item.volumeLabel);
      if (a.op === "remove") store.removeItem(a.item.productId, a.item.volumeLabel);
      else if (a.op === "set" && exists) store.updateQuantity(a.item.productId, a.item.volumeLabel, a.quantity);
      else if (!exists || a.op !== "set") store.addItem(a.item, a.quantity);
    }
    // Le tiroir du panier s'ouvre à chaque ajout : on le referme pour garder la conversation visible.
    store.close();
  }

  function undoCartActions(messageIndex: number) {
    const m = messages[messageIndex];
    if (!m?.cartBefore) return;
    useCartStore.getState().replaceItems(m.cartBefore);
    setMessages((current) => current.map((x, i) => (i === messageIndex ? { ...x, undone: true } : x)));
  }

  // Page de connexion des revendeurs : rien par-dessus le formulaire.
  if (pathname?.startsWith("/espace-revendeur")) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={tr("Ouvrir la conseillère JAMAAL")}
          className={`fixed ${shop ? "bottom-5" : "bottom-[5.5rem]"} right-5 z-40 flex h-14 items-center gap-2 rounded-full bg-conseil pl-1.5 pr-5 text-white shadow-lg shadow-conseil/30 transition hover:scale-105`}
        >
          <ConseillereAvatar size={44} className="rounded-full ring-2 ring-white/70" />
          <span className="text-left leading-tight">
            <span className="block text-sm font-semibold">{tr("Demander à Jamila")}</span>
            <span className="block text-[10px] text-white/75">{tr("Conseil · écrit ou vocal")}</span>
          </span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={tr("Conseillère virtuelle JAMAAL")}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[88dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-white shadow-2xl shadow-conseil/20 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[min(640px,calc(100dvh-2.5rem))] sm:w-[400px] sm:rounded-3xl"
        >
          <div className="flex items-center gap-3 bg-conseil px-5 py-4 text-white">
            <ConseillereAvatar size={44} speaking={speakingIndex !== null} className="shrink-0 rounded-full ring-2 ring-white/40" />
            <div className="min-w-0 flex-1">
              <p className="font-serif-display text-lg font-semibold leading-tight">Jamila</p>
              <p className="text-xs text-white/70">{tr("Conseillère JAMAAL · écrit et vocal")}</p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                title={tr("Nouvelle conversation")}
                aria-label={tr("Nouvelle conversation")}
                className="rounded-full p-2 text-white/80 hover:bg-white/10"
              >
                <RotateCcw size={17} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setOpen(false);
              }}
              aria-label={tr("Fermer")} className="rounded-full p-2 text-white/80 hover:bg-white/10">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-conseil-light/60 px-4 py-4">
            <div className="flex items-start gap-2">
              <ConseillereAvatar size={30} className="mt-0.5 shrink-0 rounded-full" />
              <div className="max-w-[88%] whitespace-pre-line rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm leading-relaxed text-navy shadow-sm">
                {shop && <strong className="mb-2 block">{tr("Vous êtes dans la boutique de {v0}.", { v0: shop.name })}</strong>}
                {tr(WELCOME)}
              </div>
            </div>
            {!messages.length && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border border-conseil/25 bg-white px-3 py-1.5 text-left text-xs text-navy transition hover:border-conseil hover:text-conseil"
                  >
                    {tr(s)}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className="space-y-2">
                <div className={m.role === "user" ? "flex justify-end" : "flex items-start justify-start gap-2"}>
                  {m.role === "assistant" && <ConseillereAvatar size={30} speaking={speakingIndex === i} className="mt-0.5 shrink-0 rounded-full" />}
                  <div
                    className={
                      m.role === "user"
                        ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-conseil px-4 py-2.5 text-sm text-white"
                        : "max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-sm leading-relaxed text-navy shadow-sm"
                    }
                  >
                    {m.role === "user" ? (
                      m.text.startsWith(VOICE_PREFIX) ? (
                        <span className="flex gap-1.5">
                          <Mic size={14} className="mt-0.5 shrink-0 opacity-80" aria-label={tr("Message vocal")} />
                          <span>{m.text.slice(VOICE_PREFIX.length)}</span>
                        </span>
                      ) : (
                        m.text
                      )
                    ) : (
                      <>
                        <ChatMarkdown text={m.text} onNavigate={onNavigate} linkClassName="font-semibold text-conseil-dark underline underline-offset-2" />
                        <button
                          type="button"
                          onClick={() => speakMessage(i, m.text)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-conseil-dark/80 hover:text-conseil-dark"
                        >
                          {speakingIndex === i ? <VolumeX size={13} /> : <Volume2 size={13} />} {speakingIndex === i ? tr("Arrêter") : tr("Écouter")}
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {m.role === "assistant" && m.cartActions && (
                  <div className="ml-1 max-w-[92%] rounded-2xl border border-conseil/25 bg-white p-3 shadow-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-conseil-dark">{m.undone ? tr("Changements annulés") : tr("Panier mis à jour")}</p>
                    <ul className={`mt-1 space-y-0.5 text-xs ${m.undone ? "text-navy/40 line-through" : "text-navy/75"}`}>
                      {m.cartActions.map((a, k) => (
                        <li key={k}>
                          {a.op === "remove" ? `${tr("Retiré")} : ${a.item.name} (${a.item.volumeLabel})` : `${a.op === "set" ? "=" : "+"} ${a.quantity} × ${a.item.name} (${a.item.volumeLabel}) · ${formatPrice(a.item.price * a.quantity)}`}
                        </li>
                      ))}
                    </ul>
                    {!m.undone && (
                      <div className="mt-2 flex gap-2">
                        <Link href="/panier" onClick={onNavigate} className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-navy px-3 text-xs font-semibold text-white">
                          <ShoppingBag size={14} /> {tr("Voir le panier")}
                        </Link>
                        <button type="button" onClick={() => undoCartActions(i)} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-navy">
                          <Undo2 size={14} /> {tr("Annuler")}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {m.role === "assistant" && m.order && (
                  <div className="ml-1 max-w-[92%] rounded-2xl border border-emerald-600/30 bg-emerald-50 p-3 shadow-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">{tr("Commande passée")}</p>
                    <p className="mt-1 text-sm font-semibold text-navy">
                      {tr("Commande n°")} {m.order.numero} · {formatPrice(m.order.total)}
                    </p>
                    <Link href={`/commande/${m.order.id}`} onClick={onNavigate} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-emerald-700 px-3 text-xs font-semibold text-white">
                      <CreditCard size={15} /> {tr("Payer ma commande")}
                    </Link>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm text-navy/60">
                <Loader2 size={16} className="animate-spin" /> {tr("Jamila cherche pour vous…")}
              </div>
            )}
            {error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                {tr(error)}{" "}
                <a href={contactUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                  WhatsApp
                </a>
              </p>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-line bg-white px-3 pb-3 pt-2"
          >
            <div className="flex items-end gap-2">
              {(voice === "rec" || voice === "starting") && (
                <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-2xl bg-rose-50 px-3 text-sm text-rose-800" aria-live="polite">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
                  <span className="tabular-nums font-semibold">{`${Math.floor(voiceSec / 60)}:${String(voiceSec % 60).padStart(2, "0")}`}</span>
                  <span className="truncate text-xs text-rose-800/80">{hold ? tr("◀ Glissez pour annuler · relâchez pour envoyer") : tr("Je vous écoute… touchez ➤ pour envoyer")}</span>
                </div>
              )}
              <textarea
                hidden={voice === "rec" || voice === "starting"}
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                maxLength={1000}
                placeholder={voice === "busy" ? tr("J'écoute votre vocal…") : tr("Écrivez, ou maintenez le micro pour parler…")}
                aria-label={tr("Votre question")}
                className="max-h-28 min-h-[44px] flex-1 resize-none rounded-2xl border border-line px-3 py-2.5 text-sm text-navy outline-none focus:border-conseil"
              />
              {voice === "rec" && !hold && (
                <button type="button" onClick={() => finishVoice("cancel")} aria-label={tr("Annuler le vocal")} className="rounded-2xl border border-line px-3 py-3 text-xs font-semibold text-navy">
                  <X size={16} />
                </button>
              )}
              <button
                type="button"
                onPointerDown={onMicDown}
                onPointerMove={onMicMove}
                onPointerUp={onMicUp}
                onPointerCancel={() => {
                  press.current = null;
                  finishVoice("cancel");
                }}
                onContextMenu={(e) => e.preventDefault()}
                disabled={loading || voice === "busy"}
                aria-label={voice === "rec" ? tr("Envoyer le vocal") : tr("Maintenez pour parler à Jamila")}
                title={tr("Maintenez pour parler à Jamila")}
                style={hold ? { transform: `translateX(${-Math.min(hold.slide, 90)}px) scale(1.15)` } : undefined}
                className={`touch-none select-none rounded-2xl p-3 transition-colors disabled:opacity-40 ${
                  voice === "rec" || voice === "starting" ? "bg-rose-600 text-white shadow-lg shadow-rose-600/30" : "border border-conseil/30 text-conseil hover:bg-conseil-light"
                }`}
              >
                {voice === "busy" ? <Loader2 size={18} className="animate-spin" /> : voice === "rec" && !hold ? <SendHorizontal size={18} /> : <Mic size={18} />}
              </button>
              <button type="submit" hidden={voice === "rec" || voice === "starting"} disabled={loading || !input.trim()} aria-label={tr("Envoyer")} className="rounded-2xl bg-conseil p-3 text-white hover:bg-conseil-dark disabled:opacity-40">
                <SendHorizontal size={18} />
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-navy/55">
              {tr("Assistante IA : vérifiez les informations importantes.")}{" "}
              <a href={contactUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1f8f4e] underline">
                {tr("Parler à un conseiller")}
              </a>
            </p>
          </form>
        </div>
      )}
    </>
  );
}
