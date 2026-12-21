"use client";

import { useLocale, useT, usePrice, useSiteWhatsApp } from "@/components/i18n/LocaleProvider";
import { formatPrice as formatXof } from "@/lib/currency";
import Link from "@/components/i18n/Link";
import { useEffect, useRef, useState } from "react";
import { trackMeta } from "@/lib/meta-pixel";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCartStore } from "@/lib/cart-store";
import { VoiceRecorder } from "@/components/gift/VoiceRecorder";
import { OCCASIONS } from "@/lib/gift/gift";
import { createOrder } from "@/lib/actions/orders";
import { locateFromText } from "@/lib/actions/delivery-quote";
import { getCartPrices, loadSharedSelection, previewCartDiscounts, recoverCartDraft, saveCartDraft, type CartDiscounts } from "@/lib/actions/cart";
import { DeliveryChooser, type DeliveryChoice } from "@/components/DeliveryChooser";
import { getActiveConsultantsForCheckout, getCheckoutPrefill } from "@/lib/actions/public-data";
import { forgetCheckoutMemory, loadCheckoutMemory, saveCheckoutMemory, stashCheckoutHandoff, takeCheckoutHandoff } from "@/lib/checkout-memory";
import { languageForPhone } from "@/lib/phone-country";
import { convertsPrices } from "@/lib/i18n/config";
import { OrderOnWhatsApp } from "@/components/OrderOnWhatsApp";
import { initiatePayment } from "@/lib/actions/payment";
import { listPaymentOptions } from "@/lib/actions/payment-options";
import { getInstallmentOffer } from "@/lib/actions/installments";
import { offeredCounts, planLabel, splitAmounts, type InstallmentSettings } from "@/lib/installments";
import {
  PaymentMethodSelector,
  type PaymentOption,
} from "@/components/PaymentMethodSelector";
import type { PaymentProviderId } from "@/lib/payment/types";
import { trackEvent } from "@/lib/analytics";
import { getAnalyticsSessionId } from "@/lib/analytics-session";

const REF_COOKIE = "jamaal_ref";

function readRefCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${REF_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export default function CartPage() {
  const tr = useT();
  const formatPrice = usePrice();
  const locale = useLocale();
  const siteWa = useSiteWhatsApp();
  const router = useRouter();
  const { items, removeItem, updateQuantity, total, clear, syncPrices, replaceItems } = useCartStore();
  const [pricesUpdated, setPricesUpdated] = useState(false);
  // Version anglaise (Gambie) : remise par le revendeur gambien, pas de livraison JAMAAL depuis Dakar.
  const [delivery, setDelivery] = useState<DeliveryChoice>(locale === "en" ? { mode: "RETRAIT" } : { mode: "LIVRAISON", lat: null, lng: null, quote: null });
  const deliveryFee = delivery.mode === "LIVRAISON" && delivery.quote?.ok ? delivery.quote.fee : 0;
  const [pricesChecked, setPricesChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState({ name: "", phone: "", address: "" });
  // Numéro étranger (Mauritanie, Gambie) : on propose la langue et la monnaie du pays, une fois le numéro saisi.
  const [phoneDone, setPhoneDone] = useState("");
  const [langOfferDismissed, setLangOfferDismissed] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const [consultantId, setConsultantId] = useState("");
  // Destinataire : le client lui-même, ou une autre personne (cadeau, famille…).
  const [forOther, setForOther] = useState(false);
  const [recipient, setRecipient] = useState({ name: "", phone: "" });
  const [acceptCgv, setAcceptCgv] = useState(false);
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  // « Offrir à distance » : occasion, expéditeur et message vocal.
  const [giftOccasion, setGiftOccasion] = useState("");
  const [giftFrom, setGiftFrom] = useState("");
  const [giftVoice, setGiftVoice] = useState<string | null>(null);
  const [consultants, setConsultants] = useState<
    { id: string; name: string; city: string; slug?: string | null }[]
  >([]);
  const [refLocked, setRefLocked] = useState(false);
  // Moyens de paiement autorisés et configurés (Wave, Orange Money…), chargés depuis le serveur.
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[] | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentProviderId | null>(null);
  const [installmentOffer, setInstallmentOffer] = useState<InstallmentSettings | null>(null);
  const [parts, setParts] = useState(1);
  // Remises : offre de fêtes (automatique) et code promo saisi.
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [discounts, setDiscounts] = useState<CartDiscounts>({ offer: null, code: null });
  const codeOk = discounts.code && !("error" in discounts.code) ? discounts.code : null;
  const discountTotal = (discounts.offer?.discount ?? 0) + (codeOk?.discount ?? 0);
  // Paiement en 2 ou 3 fois : proposé à partir du montant fixé par JAMAAL, en paiement en ligne uniquement.
  const grandTotal = Math.max(0, total() - discountTotal) + deliveryFee;

  // Pixel Meta : début de commande, une fois par visite du panier quand il contient des articles.
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || !items.length) return;
    checkoutTracked.current = true;
    trackMeta("InitiateCheckout", { content_ids: items.map((i) => i.productId), value: total(), num_items: items.reduce((s, i) => s + i.quantity, 0) });
  }, [items, total]);
  const onlineOptions = (paymentOptions ?? []).filter((o) => o.id !== "cod");
  const orangePreview = paymentOptions !== null && !paymentOptions.some((o) => o.id === "orange_money");
  const orangeSelectedPreview = orangePreview && paymentMethod === "orange_money";
  const partChoices = installmentOffer && onlineOptions.length ? offeredCounts(grandTotal, installmentOffer) : [];
  const chosenParts = partChoices.includes(parts) ? parts : 1;
  const checkoutOptions: PaymentOption[] = [
    ...(chosenParts > 1 ? onlineOptions : paymentOptions ?? []),
    ...(orangePreview && chosenParts === 1 ? [{ id: "orange_money" as const, label: "Orange Money", description: "Paiement web bientôt disponible.", preview: true }] : []),
  ];
  const cartKey = items.map((i) => `${i.productId}|${i.volumeLabel}|${i.quantity}|${i.price}`).join(",");
  const hasItems = items.length > 0;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedCoupon = params.get("coupon");
    if (sharedCoupon && /^[A-Z0-9_-]{4,32}$/i.test(sharedCoupon)) {
      setCouponInput(sharedCoupon.toUpperCase());
      setCouponCode(sharedCoupon.toUpperCase());
    }
    const recoveryId = params.get("reprise");
    const sharedSelection = params.get("selection");
    if (!recoveryId && !sharedSelection) {
      if (sharedCoupon) window.history.replaceState(null, "", "/panier");
      return;
    }
    let cancelled = false;
    const recovery = recoveryId
      ? recoverCartDraft(recoveryId)
      : (() => {
          try { return loadSharedSelection(JSON.parse(sharedSelection!)); }
          catch { return Promise.resolve(null); }
        })();
    recovery.then((recovered) => {
      if (cancelled) return;
      if (recovered?.length) {
        replaceItems(recovered);
        setError(null);
      } else {
        setError(recoveryId ? "Ce lien de reprise a expiré ou la commande a déjà été passée." : "Les produits partagés ne sont plus disponibles. Votre panier n’a pas été modifié.");
      }
      window.history.replaceState(null, "", "/panier");
    }).catch(() => {
      if (!cancelled) setError("Impossible de recharger ce panier. Réessayez ou contactez JAMAAL sur WhatsApp.");
      window.history.replaceState(null, "", "/panier");
    });
    return () => { cancelled = true; };
  }, [replaceItems]);

  useEffect(() => {
    if (hasItems) void trackEvent({ name: "cart_view", path: "/panier", sessionId: getAnalyticsSessionId() });
  }, [hasItems]);

  useEffect(() => {
    if (!items.length) return;
    let cancelled = false;
    const t = setTimeout(() => {
      previewCartDiscounts(items.map((i) => ({ productId: i.productId, volumeLabel: i.volumeLabel, price: i.price, quantity: i.quantity })), couponCode, { consultantId: consultantId || null })
        .then((d) => !cancelled && setDiscounts(d))
        .catch(() => {});
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartKey résume les articles
  }, [cartKey, couponCode, consultantId]);

  // Lien de code promo (…/panier?code=XXX) : le code s'applique tout seul.
  useEffect(() => {
    let fromLink = "";
    try {
      fromLink = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase().slice(0, 40) ?? "";
    } catch {}
    if (!fromLink) return;
    const t = setTimeout(() => {
      setCouponInput(fromLink);
      setCouponCode(fromLink);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Panier commencé (nom + téléphone) : gardé pour un rappel WhatsApp s'il n'est pas commandé.
  useEffect(() => {
    if (!items.length || customer.name.trim().length < 2 || customer.phone.replace(/\D/g, "").length < 9) return;
    const t = setTimeout(() => {
      saveCartDraft({
        name: customer.name,
        phone: customer.phone,
        consultantId: consultantId || null,
        lines: items.map((i) => ({ productId: i.productId, volumeLabel: i.volumeLabel, price: i.price, quantity: i.quantity })),
      }).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartKey résume les articles
  }, [cartKey, customer.name, customer.phone, consultantId]);

  // Le panier est conservé dans le navigateur : on y remet les prix actuels du catalogue.
  useEffect(() => {
    if (pricesChecked || items.length === 0) return;
    let cancelled = false;
    getCartPrices(items.map((i) => ({ productId: i.productId, volumeLabel: i.volumeLabel })))
      .then((prices) => {
        if (cancelled) return;
        if (syncPrices(prices) > 0) setPricesUpdated(true);
        setPricesChecked(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [items, pricesChecked, syncPrices]);

  // Nom et téléphone pré-remplis : compte client connecté, sinon le dernier achat fait sur cet appareil.
  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => {
      // Arrivée depuis l'autre langue (proposition « numéro mauritanien ») : on reprend ce qui était saisi.
      const handoff = takeCheckoutHandoff();
      if (alive && handoff) setCustomer((c) => ({ ...c, name: c.name || handoff.name, phone: c.phone || handoff.phone }));
      const memory = loadCheckoutMemory();
      if (alive && memory) {
        setCustomer((c) => ({ ...c, name: c.name || memory.name, phone: c.phone || memory.phone }));
        setPrefilled(true);
      }
    });
    getCheckoutPrefill()
      .then((p) => {
        if (alive && p) {
          setCustomer((c) => ({ ...c, name: c.name || p.name, phone: c.phone || p.phone }));
          setPrefilled(true);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    getActiveConsultantsForCheckout().then((list) => {
      setConsultants(list);

      const refSlug = readRefCookie();
      if (refSlug) {
        const match = list.find(
          (c) => (c as { slug?: string }).slug?.toLowerCase() === refSlug.toLowerCase()
        );
        if (match) {
          setConsultantId(match.id);
          setRefLocked(true);
        }
      }
    });
    listPaymentOptions()
      .then((opts) => {
        setPaymentOptions(opts);
        // Gambie : paiement au revendeur à la remise (espèces, Wave Gambia, QMoney, Afrimoney) proposé d'abord.
        const cod = locale === "en" ? opts.find((o) => o.id === "cod") : undefined;
        if (opts.length) setPaymentMethod(cod ? cod.id : opts[0].id);
      })
      .catch(() => setPaymentOptions([]));
    getInstallmentOffer().then(setInstallmentOffer).catch(() => setInstallmentOffer(null));
  }, [locale]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer.name || !customer.phone) {
      setError("Merci de renseigner votre nom et prénom, et votre téléphone.");
      return;
    }
    if (!acceptCgv) {
      setError("Vous devez accepter les Conditions Générales de Vente.");
      return;
    }
    if (!paymentMethod) {
      setError("Aucun moyen de paiement n'est disponible pour le moment.");
      return;
    }
    if (orangeSelectedPreview) {
      setError("Orange Money sera disponible après activation par Sonatel. Choisissez un autre moyen de paiement ou WhatsApp.");
      return;
    }
    if (delivery.mode === "LIVRAISON") {
      if (delivery.lat == null || delivery.lng == null) {
        // Pas de repère : on tente de localiser l'adresse écrite, puis on laisse vérifier les frais.
        if (customer.address.trim()) {
          setSubmitting(true);
          const r = await locateFromText(customer.address).catch(() => null);
          setSubmitting(false);
          if (r?.ok) {
            setDelivery({ mode: "LIVRAISON", lat: r.lat, lng: r.lng, quote: null, approx: r.approx, place: r.label });
            setError("Position estimée à partir de votre adresse : vérifiez le repère et les frais, puis validez à nouveau.");
            return;
          }
        }
        setError("Indiquez où livrer : écrivez votre adresse, ou utilisez votre position, un lien de localisation ou la carte.");
        return;
      }
      if (forOther && (!recipient.name.trim() || recipient.phone.replace(/\D/g, "").length < 8)) {
        setError("Indiquez le nom et le téléphone de la personne qui reçoit le colis.");
        return;
      }
      if (delivery.quote && !delivery.quote.ok) {
        setError(delivery.quote.error);
        return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await createOrder(
        {
          name: customer.name,
          phone: customer.phone,
          // L'adresse vient du champ « coller une localisation ou écrire une adresse » ; à défaut, le lieu repéré ou la position GPS.
          address: customer.address.trim() || (delivery.mode === "LIVRAISON" ? delivery.place || "Position GPS partagée" : ""),
        },
        items.map((i) => ({
          productId: i.productId,
          productName: i.name,
          volumeLabel: i.volumeLabel,
          price: i.price,
          quantity: i.quantity,
        })),
        consultantId || null,
        acceptCgv,
        giftWrap,
        giftMessage,
        delivery.mode === "LIVRAISON"
          ? {
              mode: "LIVRAISON",
              lat: delivery.lat,
              lng: delivery.lng,
              approx: delivery.approx === true,
              place: delivery.place ?? null,
              recipientName: forOther ? recipient.name : null,
              recipientPhone: forOther ? recipient.phone : null,
            }
          : { mode: "RETRAIT" },
        false,
        codeOk ? couponCode : "",
        giftWrap ? { occasion: giftOccasion, from: giftFrom, voiceUrl: giftVoice } : null,
        chosenParts,
        getAnalyticsSessionId()
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const id = res.id;
      saveCheckoutMemory({ name: customer.name, phone: customer.phone });
      clear();

      const pay = await initiatePayment(id, paymentMethod);
      if (pay.error) {
        // La commande est enregistrée : le paiement pourra être relancé depuis sa page.
        router.push(`/commande/${id}?canceled=1`);
        return;
      }
      if (pay.redirect && pay.url) {
        window.location.href = pay.url;
        return;
      }
      router.push(`/commande/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue, merci de réessayer.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="font-serif-display text-2xl font-semibold text-navy">{tr("Votre panier")}</h1>

      {items.length === 0 ? (
        <div className="mt-10 text-center">
          <p className="text-sm text-navy/60">{tr("Votre panier est vide pour le moment.")}</p>
          <Link href="/" className="mt-4 inline-block text-sm font-semibold text-rose-dark">
            {tr("Continuer mes achats →")}
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3 [&>*]:min-w-0">
          {pricesUpdated && (
            <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 lg:col-span-3">
              {tr("Les prix de certains articles ont changé depuis votre dernière visite. Votre panier affiche les prix actuels.")}
            </p>
          )}
          <ul className="flex flex-col gap-4 lg:col-span-2">
            {items.map((item) => (
              <li
                key={item.productId + item.volumeLabel}
                className="flex gap-4 rounded-2xl border border-line bg-white p-4"
              >
                <div
                  className="h-20 w-20 shrink-0 rounded-xl"
                  style={{
                    background: `linear-gradient(135deg, ${item.colorFrom}, ${item.colorTo})`,
                  }}
                />
                <div className="flex flex-1 flex-col gap-1">
                  <Link href={`/produits/${item.slug}`} className="text-sm font-semibold text-navy">
                    {item.name}
                  </Link>
                  <p className="text-xs text-navy/60">{item.volumeLabel}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.productId, item.volumeLabel, item.quantity - 1)
                      }
                      className="rounded border border-line p-1"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-5 text-center text-sm">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.productId, item.volumeLabel, item.quantity + 1)
                      }
                      className="rounded border border-line p-1"
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.productId, item.volumeLabel)}
                      className="ml-auto flex items-center gap-1 text-xs text-rose-dark"
                    >
                      <Trash2 size={13} /> {tr("Retirer")}
                    </button>
                  </div>
                </div>
                <p className="text-sm font-semibold text-navy">
                  {formatPrice(item.price * item.quantity)}
                </p>
              </li>
            ))}
          </ul>

          <form id="commander" onSubmit={handleSubmit} className="h-fit scroll-mt-24 rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between text-sm text-navy/70">
              <span>{tr("Sous-total")}</span>
              <span>{formatPrice(total())}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm text-navy/70">
              <span>{tr("Livraison")}</span>
              <span>
                {delivery.mode === "RETRAIT"
                  ? tr("Retrait, sans frais")
                  : delivery.quote?.ok
                    ? delivery.quote.free ? tr("Offerte") : formatPrice(deliveryFee)
                    : tr("Selon votre position")}
              </span>
            </div>
            {discounts.offer && (
              <div className="mt-2 flex items-center justify-between gap-3 text-sm text-ia-dark">
                <span>🎁 {tr(discounts.offer.title)}</span>
                <span className="shrink-0">−{formatPrice(discounts.offer.discount)}</span>
              </div>
            )}
            {codeOk && codeOk.discount > 0 && (
              <div className="mt-2 flex items-center justify-between gap-3 text-sm text-ia-dark">
                <span>{tr("Code")} {codeOk.code} ({tr(codeOk.label)})</span>
                <span className="shrink-0">−{formatPrice(codeOk.discount)}</span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between text-base font-semibold text-navy">
              <span>{tr("Total")}</span>
              <span>{formatPrice(Math.max(0, total() - discountTotal) + deliveryFee)}</span>
            </div>
            {convertsPrices(locale) && (
              <p className="mt-1 text-xs text-navy/70">{tr("Montant payé en francs CFA : {v0}", { v0: formatXof(Math.max(0, total() - discountTotal) + deliveryFee) })}</p>
            )}
            <div className="mt-3">
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setCouponCode(couponInput.trim());
                    }
                  }}
                  placeholder={tr("Code promo")}
                  aria-label={tr("Code promo")}
                  className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm uppercase outline-none focus:border-navy"
                />
                <button type="button" onClick={() => setCouponCode(couponInput.trim())} disabled={!couponInput.trim()} className="shrink-0 rounded-lg border border-line px-3 text-sm font-semibold text-navy hover:bg-cream disabled:opacity-50">
                  {tr("Appliquer")}
                </button>
              </div>
              {discounts.code && "error" in discounts.code && <p className="mt-1 text-xs text-rose-dark">{tr(discounts.code.error)}</p>}
              {codeOk && <button type="button" onClick={() => { setCouponCode(""); setCouponInput(""); }} className="mt-1 text-xs text-navy/60 underline">{tr("Retirer le code")}</button>}
            </div>

            <div className="mt-4 flex flex-col gap-3">
              <input
                required
                placeholder={tr("Nom et prénom")}
                value={customer.name}
                onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
                className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-navy"
              />
              <input
                required
                placeholder={tr("Téléphone")}
                value={customer.phone}
                onChange={(e) => setCustomer((c) => ({ ...c, phone: e.target.value }))}
                onBlur={(e) => setPhoneDone(e.target.value)}
                className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-navy"
              />
              {(() => {
                // Vérifié à la sortie du champ (pas pendant la frappe : un numéro sénégalais incomplet ressemblerait à un autre pays).
                const target = phoneDone === customer.phone ? languageForPhone(customer.phone) : null;
                if (!target || target === locale || langOfferDismissed) return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    <span className="min-w-0 flex-1">
                      {target === "ar"
                        ? tr("Numéro mauritanien : voulez-vous continuer en arabe, avec les prix en ouguiya ?")
                        : tr("Numéro gambien : voulez-vous continuer en anglais, avec les prix en dalasi ?")}
                    </span>
                    {/* Lien classique (rechargement complet) : la langue et la monnaie viennent de la mise en page du site. */}
                    <a
                      href={`/${target}/panier`}
                      lang={target}
                      onClick={() => stashCheckoutHandoff({ name: customer.name, phone: customer.phone })}
                      className="rounded-full bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
                    >
                      {target === "ar" ? "العربية · MRU" : "English · GMD"}
                    </a>
                    <button type="button" onClick={() => setLangOfferDismissed(true)} className="font-semibold underline">
                      {tr("Non merci")}
                    </button>
                  </div>
                );
              })()}
              {prefilled && (
                <p className="-mt-1 text-xs text-navy/65">
                  {tr("Informations pré-remplies, modifiables si vous commandez pour quelqu'un d'autre.")}{" "}
                  <button
                    type="button"
                    onClick={() => {
                      forgetCheckoutMemory();
                      setCustomer((c) => ({ ...c, name: "", phone: "" }));
                      setPrefilled(false);
                    }}
                    className="font-semibold text-rose-dark underline"
                  >
                    {tr("Effacer")}
                  </button>
                </p>
              )}

              {delivery.mode === "LIVRAISON" && (
                <fieldset className="space-y-2 rounded-xl border border-line px-3 py-2.5">
                  <legend className="px-1 text-sm font-semibold text-navy">{tr("Qui reçoit le colis ?")}</legend>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2"><input type="radio" name="recipient" checked={!forOther} onChange={() => setForOther(false)} /> {tr("Moi-même")}</label>
                    <label className="flex items-center gap-2"><input type="radio" name="recipient" checked={forOther} onChange={() => setForOther(true)} /> {tr("Une autre personne")}</label>
                  </div>
                  {forOther && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input placeholder={tr("Nom du destinataire")} value={recipient.name} onChange={(e) => setRecipient((r) => ({ ...r, name: e.target.value }))} className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-navy" />
                      <input placeholder={tr("Téléphone du destinataire")} inputMode="tel" value={recipient.phone} onChange={(e) => setRecipient((r) => ({ ...r, phone: e.target.value }))} className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-navy" />
                    </div>
                  )}
                </fieldset>
              )}

              <DeliveryChooser productsTotal={Math.max(0, total() - discountTotal)} value={delivery} onChange={setDelivery} recipientPhone={forOther ? recipient.phone : customer.phone} onAddressText={(t) => setCustomer((c) => ({ ...c, address: t }))} />

              {consultants.length > 0 && (
                <div>
                  <select
                    value={consultantId}
                    onChange={(e) => setConsultantId(e.target.value)}
                    disabled={refLocked}
                    className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-navy disabled:bg-navy/5"
                  >
                    <option value="">{tr("Consultant·e qui vous a recommandé JAMAAL (optionnel)")}</option>
                    {consultants.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.city})
                      </option>
                    ))}
                  </select>
                  {refLocked && (
                    <p className="mt-1 text-xs text-navy/50">
                      {tr("Commande rattachée automatiquement à votre consultant.")}
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-line bg-cream/50 p-3">
                <label className="flex items-center gap-2 text-sm font-medium text-navy"><input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} />{tr("Préparer cette commande comme un cadeau")}</label>
                {giftWrap && (
                  <div className="mt-3 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-medium text-navy">{tr("Occasion")}
                        <select value={giftOccasion} onChange={(e) => setGiftOccasion(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">
                          <option value="">{tr("Choisir (facultatif)")}</option>
                          {OCCASIONS.map((o) => <option key={o.id} value={o.id}>{tr(o.label)}</option>)}
                        </select>
                      </label>
                      <label className="text-xs font-medium text-navy">{tr("De la part de")}
                        <input value={giftFrom} onChange={(e) => setGiftFrom(e.target.value)} maxLength={80} placeholder={tr("Ex. Moussa, depuis Paris")} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm" />
                      </label>
                    </div>
                    <textarea maxLength={300} placeholder={tr("Message cadeau (facultatif, 300 caractères maximum)")} value={giftMessage} onChange={(e) => setGiftMessage(e.target.value)} rows={3} className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm" />
                    <VoiceRecorder value={giftVoice} onChange={setGiftVoice} />
                    {!forOther && <p className="text-xs text-navy/70">{tr("Vous offrez depuis l'étranger ou à un proche ? Choisissez la livraison et choisissez « Une autre personne » comme destinataire : nous le livrons chez lui, avec votre message.")}</p>}
                  </div>
                )}
              </div>

              {paymentOptions === null ? (
                <p className="text-sm text-navy/70">{tr("Chargement des moyens de paiement…")}</p>
              ) : checkoutOptions.length ? (
                <>
                  <div id="choix-paiement" className="scroll-mt-24">
                    <PaymentMethodSelector options={checkoutOptions} value={paymentMethod} onChange={setPaymentMethod} />
                    {orangeSelectedPreview && <p role="status" className="mt-2 rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-900">{tr("Orange Money sera disponible après activation par Sonatel. Choisissez un autre moyen ou contactez-nous sur WhatsApp.")}</p>}
                  </div>
                  {partChoices.length > 0 && installmentOffer && (
                    <fieldset className="rounded-xl border border-line bg-cream/40 px-3 py-3">
                      <legend className="px-1 text-xs font-semibold text-navy">{tr("Payer en plusieurs fois, sans frais")}</legend>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr("Nombre de paiements")}>
                        {[1, ...partChoices].map((n) => (
                          <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={chosenParts === n}
                            onClick={() => {
                              setParts(n);
                              if (n > 1 && (paymentMethod === "cod" || orangeSelectedPreview) && onlineOptions[0]) setPaymentMethod(onlineOptions[0].id);
                            }}
                            className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-semibold ${chosenParts === n ? "bg-navy text-white" : "border border-line bg-white text-navy hover:bg-cream"}`}
                          >
                            {n === 1 ? tr("En 1 fois") : tr("En {n} fois · {v1}", { n, v1: planLabel(grandTotal, n) })}
                          </button>
                        ))}
                      </div>
                      {chosenParts > 1 && (
                        <p className="mt-2 text-xs leading-relaxed text-navy/75">
                          {tr("Aujourd'hui")} {formatPrice(splitAmounts(grandTotal, chosenParts)[0])}{tr(", puis une échéance tous les")} {installmentOffer.intervalDays} {tr("jours, avec un rappel WhatsApp. Votre commande est préparée et livrée dès qu'elle est entièrement réglée.")}
                        </p>
                      )}
                    </fieldset>
                  )}
                </>
              ) : (
                <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                  {tr("Le paiement en ligne n'est pas encore disponible. Contactez-nous sur WhatsApp pour passer votre commande.")}
                </p>
              )}
              {locale === "en" && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-relaxed text-emerald-900">
                  {siteWa.number.startsWith("220")
                    ? tr("Vous payez depuis la Gambie ? Choisissez « Paiement à la livraison » : vous réglez votre revendeur JAMAAL en dalasi, en espèces ou par Wave Gambia, QMoney ou Afrimoney au {v0}. Votre commande est confirmée dès réception du paiement. Wave et Orange Money Sénégal (en FCFA) restent possibles.", { v0: siteWa.phone })
                    : tr("Vous payez depuis la Gambie ? Choisissez « Paiement à la livraison » : vous réglez votre revendeur JAMAAL en dalasi, en espèces ou par Wave Gambia, QMoney ou Afrimoney. Votre commande est confirmée dès réception du paiement. Wave et Orange Money Sénégal (en FCFA) restent possibles.")}
                </p>
              )}

              <label className="flex items-start gap-2 text-xs text-navy/70">
                <input
                  type="checkbox"
                  checked={acceptCgv}
                  onChange={(e) => setAcceptCgv(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  {tr("J'accepte les")}{" "}
                  <Link href="/cgv" className="font-semibold text-rose-dark underline">
                    {tr("Conditions Générales de Vente")}
                  </Link>
                </span>
              </label>
            </div>

            {error && <p className="mt-3 text-xs text-rose-dark">{tr(error)}</p>}

            <button
              type="submit"
              disabled={submitting || !paymentMethod || orangeSelectedPreview}
              className="mt-5 w-full rounded-full bg-navy py-3 text-sm font-semibold text-white transition hover:bg-navy-light disabled:opacity-60"
            >
              {submitting ? tr("Redirection vers le paiement…") : paymentMethod === "cod" ? tr("Passer la commande") : chosenParts > 1 ? tr("Payer la 1re échéance ({v0})", { v0: formatPrice(splitAmounts(grandTotal, chosenParts)[0]) }) : tr("Payer")}
            </button>

            <p className="mt-3 text-center text-[11px] text-navy/40">
              {orangeSelectedPreview ? tr("Orange Money est en attente d’activation.") : paymentMethod === "cod"
                ? tr("Règlement à la livraison.")
                : tr("Vous serez dirigé directement vers le moyen de paiement choisi, avec le montant déjà indiqué : rien à ressaisir.")}
            </p>
            <div className="mt-4 border-t border-line pt-4 text-center">
              <p className="mb-2 text-[11px] text-navy/50">{tr("Vous préférez finaliser avec une conseillère ?")}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={paymentOptions === null} aria-pressed={paymentMethod === "orange_money" && chosenParts === 1} onClick={() => {
                  setParts(1);
                  setPaymentMethod("orange_money");
                  setError(null);
                  document.getElementById("choix-paiement")?.scrollIntoView({ behavior: "smooth", block: "center" });
                }} className="rounded-full bg-orange-600 px-3 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60">
                  {tr("Orange Money")}{orangePreview && <span className="block text-[11px] font-normal">{tr("En attente d’activation")}</span>}
                </button>
                <OrderOnWhatsApp lines={items.map((i) => `${i.quantity} × ${i.name} (${i.volumeLabel})`).concat(couponCode ? [`Code promo : ${couponCode}`] : [])} label={tr("Envoyer ce panier sur WhatsApp")} className="w-full px-2 text-xs sm:text-sm" />
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
