"use client";

import { useT, useSiteWhatsApp, usePrice } from "@/components/i18n/LocaleProvider";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2, RotateCcw, SendHorizontal, ShoppingBag, Sparkles, X } from "lucide-react";
import { askAssistantApi, type AssistantCartAction } from "@/lib/assistant-client";
import type { ChatMessage } from "@/lib/ai/assistant";
import { useCartStore } from "@/lib/cart-store";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { whatsappLink } from "@/lib/contact";

const SUGGESTIONS = [
  "Un parfum frais pour homme",
  "Un parfum comme Baccarat Rouge 540",
  "Un cadeau pour une femme qui aime la vanille",
  "Combien coûte la livraison ?",
  "Suivre ma commande",
  "Comment réserver un produit en commande ?",
];

const STORAGE_KEY = "jamaal_conseil_v1";
const WELCOME =
  "Bonjour et bienvenue chez JAMAAL ! Décrivez-moi ce que vous cherchez : senteur, budget, occasion, personne à qui l'offrir ou produit déjà aimé. Je peux vous conseiller, comparer des produits du catalogue, puis préparer votre panier.";

type AssistantUiMessage = ChatMessage & { cartActions?: AssistantCartAction[]; addedCartActions?: string[] };

/** Conseillère virtuelle de la boutique : bulle flottante au-dessus du bouton WhatsApp. */
export function ShopAssistant() {
  const tr = useT();
  const formatPrice = usePrice();
  const siteWa = useSiteWhatsApp();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantUiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Conversation gardée pendant la visite (changement de page compris), confort uniquement.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture unique du stockage du navigateur
      if (saved) setMessages(JSON.parse(saved) as AssistantUiMessage[]);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30).map(({ role, text }) => ({ role, text }))));
    } catch {}
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading, open]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function send(question: string) {
    const q = question.trim();
    if (!q || loading) return;
    const next: AssistantUiMessage[] = [...messages, { role: "user", text: q.slice(0, 1000) }];
    setMessages(next);
    setInput("");
    setError(null);
    setLoading(true);
    try {
      const res = await askAssistantApi("/api/assistant/boutique", next);
      if (res.ok) setMessages([...next, { role: "assistant", text: res.text, ...(res.cartActions?.length ? { cartActions: res.cartActions } : {}) }]);
      else setError(res.error);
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

  function addSuggestedItem(messageIndex: number, actionIndex: number, action: AssistantCartAction) {
    useCartStore.getState().addItem(action.item, action.quantity);
    setOpen(false);
    const key = `${action.item.productId}|${action.item.volumeLabel}`;
    setMessages((current) => current.map((message, index) => index !== messageIndex ? message : {
      ...message,
      addedCartActions: [...new Set([...(message.addedCartActions ?? []), `${actionIndex}:${key}`])],
    }));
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
          className="fixed bottom-[5.5rem] right-5 z-40 flex h-14 items-center gap-2 rounded-full bg-conseil pl-4 pr-5 text-white shadow-lg shadow-conseil/30 transition hover:scale-105"
        >
          <Sparkles size={20} className="text-conseil-accent" />
          <span className="text-sm font-semibold">{tr("Conseil")}</span>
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
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
              <Sparkles size={20} className="text-conseil-accent" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-serif-display text-lg font-semibold leading-tight">{tr("Conseillère JAMAAL")}</p>
              <p className="text-xs text-white/70">{tr("Assistante IA · parfums, commandes, livraison")}</p>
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
            <button type="button" onClick={() => setOpen(false)} aria-label={tr("Fermer")} className="rounded-full p-2 text-white/80 hover:bg-white/10">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-conseil-light/60 px-4 py-4">
            <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm leading-relaxed text-navy shadow-sm">{WELCOME}</div>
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
                <div className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                  <div
                    className={
                      m.role === "user"
                        ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-conseil px-4 py-2.5 text-sm text-white"
                        : "max-w-[92%] rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-sm leading-relaxed text-navy shadow-sm"
                    }
                  >
                    {m.role === "user" ? m.text : <ChatMarkdown text={m.text} onNavigate={onNavigate} linkClassName="font-semibold text-conseil-dark underline underline-offset-2" />}
                  </div>
                </div>
                {m.role === "assistant" && m.cartActions?.map((action, actionIndex) => {
                  const actionKey = `${actionIndex}:${action.item.productId}|${action.item.volumeLabel}`;
                  const added = m.addedCartActions?.includes(actionKey) ?? false;
                  return <div key={actionKey} className="ml-1 max-w-[92%] rounded-2xl border border-conseil/25 bg-white p-3 shadow-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-conseil-dark">{tr("Proposition pour votre panier")}</p>
                    <p className="mt-1 text-sm font-semibold text-navy">{action.item.name}</p>
                    <p className="text-xs text-navy/65">{action.quantity} × {action.item.volumeLabel} · {formatPrice(action.item.price * action.quantity)}</p>
                    <button type="button" disabled={added} onClick={() => addSuggestedItem(i, actionIndex, action)} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-navy px-3 py-2 text-xs font-semibold text-white disabled:bg-emerald-700">
                      <ShoppingBag size={15} /> {added ? tr("Ajouté à votre panier") : tr("Ajouter au panier")}
                    </button>
                  </div>;
                })}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm text-navy/60">
                <Loader2 size={16} className="animate-spin" /> {tr("La conseillère cherche pour vous…")}
              </div>
            )}
            {error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                {tr(error)}{" "}
                <a href={whatsappLink(siteWa.number)} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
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
              <textarea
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
                placeholder={tr("Posez votre question…")}
                aria-label={tr("Votre question")}
                className="max-h-28 min-h-[44px] flex-1 resize-none rounded-2xl border border-line px-3 py-2.5 text-sm text-navy outline-none focus:border-conseil"
              />
              <button type="submit" disabled={loading || !input.trim()} aria-label={tr("Envoyer")} className="rounded-2xl bg-conseil p-3 text-white hover:bg-conseil-dark disabled:opacity-40">
                <SendHorizontal size={18} />
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-navy/55">
              {tr("Assistante IA : vérifiez les informations importantes.")}{" "}
              <a href={whatsappLink(siteWa.number)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1f8f4e] underline">
                {tr("Parler à un conseiller")}
              </a>
            </p>
          </form>
        </div>
      )}
    </>
  );
}
