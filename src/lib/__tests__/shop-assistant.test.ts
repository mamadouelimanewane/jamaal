import { test } from "node:test";
import assert from "node:assert/strict";
import { availability, phoneKey, SHOP_TOOLS, shopSystemPrompt } from "../ai/shop-assistant";
import { runChat, type Generate } from "../ai/assistant";
import type { GeminiContent, GeminiRequest } from "../ai/gemini";

test("le téléphone est comparé sur ses 9 derniers chiffres", () => {
  assert.equal(phoneKey("+221 77 000 11 22"), "770001122");
  assert.equal(phoneKey("00221770001122"), "770001122");
  assert.equal(phoneKey("77 000 11 22"), "770001122");
  assert.equal(phoneKey("1234"), "");
});

test("la disponibilité ne dit jamais « rupture » et ne détaille pas un gros stock", () => {
  assert.equal(availability(0), "produit en cours de commande (réservable)");
  assert.equal(availability(-2), "produit en cours de commande (réservable)");
  assert.equal(availability(2), "plus que 2 en stock");
  assert.equal(availability(40), "en stock");
});

test("le suivi de commande exige numéro et téléphone", () => {
  const suivi = SHOP_TOOLS.find((t) => t.name === "suivi_commande");
  assert.deepEqual((suivi?.parameters as { required: string[] }).required, ["numero", "telephone"]);
  assert.deepEqual(SHOP_TOOLS.map((t) => t.name).sort(), ["infos_boutique", "rechercher_produits", "suivi_commande"]);
});

test("aucun outil ne déclare un objet de paramètres vide (refusé par Gemini)", () => {
  for (const t of SHOP_TOOLS) {
    const props = (t.parameters as { properties?: Record<string, unknown> } | undefined)?.properties;
    if (t.parameters) assert.ok(props && Object.keys(props).length > 0, t.name);
  }
});

test("les consignes cadrent la conseillère", () => {
  const p = shopSystemPrompt(new Date("2026-10-11"));
  assert.match(p, /2026-10-11/);
  assert.match(p, /n'invente jamais/);
  assert.match(p, /en cours de commande/);
  assert.match(p, /WhatsApp/);
  assert.match(p, /mot de passe/);
});

test("les consignes couvrent les tournures sénégalaises, le budget et le consentement panier", () => {
  const p = shopSystemPrompt();
  assert.match(p, /français parlé au Sénégal/);
  assert.match(p, /budgetMaxFCFA/);
  assert.match(p, /budgetCibleFCFA/);
  assert.match(p, /sama jabar/);
  assert.match(p, /Mets-moi celui-là/);
  assert.match(p, /ne confirment pas encore l'ajout au panier/);
});

test("boucle boutique : outil appelé puis réponse", async () => {
  const seen: GeminiRequest[] = [];
  const replies: GeminiContent[] = [
    { role: "model", parts: [{ functionCall: { name: "rechercher_produits", args: { requete: "frais homme" } } }] },
    { role: "model", parts: [{ text: "Je vous conseille [Aftertouch](/produits/aftertouch)." }] },
  ];
  const generate: Generate = async (req) => {
    seen.push(req);
    return replies.shift()!;
  };
  const calls: string[] = [];
  const answer = await runChat({
    system: shopSystemPrompt(),
    tools: SHOP_TOOLS,
    exec: async (name, args) => {
      calls.push(`${name}:${JSON.stringify(args)}`);
      return { resultat: { produits: [] } };
    },
    history: [{ role: "user", text: "Un parfum frais pour homme" }],
    generate,
  });
  assert.equal(answer.text, "Je vous conseille [Aftertouch](/produits/aftertouch).");
  assert.deepEqual(calls, ['rechercher_produits:{"requete":"frais homme"}']);
  assert.equal(seen[0].tools?.length, 3);
});

import { applyCartOp, cleanCart, SHOP_CART_TOOLS } from "../ai/shop-cart";

test("panier de l'assistant : ajout, quantité fixée, retrait", () => {
  let cart = cleanCart([{ productId: "p1", volumeLabel: "70 ml", quantity: 1 }, { productId: "p1", volumeLabel: "70 ml", quantity: 2 }, { productId: "", volumeLabel: "x", quantity: 1 }, "n'importe quoi"]);
  assert.deepEqual(cart, [{ productId: "p1", volumeLabel: "70 ml", quantity: 3, name: undefined }]);
  cart = applyCartOp(cart, "add", { productId: "p2", volumeLabel: "30 ml", quantity: 1 });
  cart = applyCartOp(cart, "add", { productId: "p2", volumeLabel: "30 ml", quantity: 2 });
  assert.equal(cart.find((l) => l.productId === "p2")?.quantity, 3);
  cart = applyCartOp(cart, "set", { productId: "p1", volumeLabel: "70 ml", quantity: 1 });
  assert.equal(cart.find((l) => l.productId === "p1")?.quantity, 1);
  cart = applyCartOp(cart, "set", { productId: "p2", volumeLabel: "30 ml", quantity: 0 });
  assert.deepEqual(cart.map((l) => l.productId), ["p1"]);
  cart = applyCartOp(cart, "remove", { productId: "p1", volumeLabel: "70 ml", quantity: 0 });
  assert.equal(cart.length, 0);
});

test("l'assistant du site passe commande seulement après confirmation et total exact", () => {
  const p = shopSystemPrompt();
  assert.match(p, /Faire le marché/);
  assert.match(p, /voir_panier/);
  assert.match(p, /passer_commande avec confirme=true/);
  assert.match(p, /Ne donne jamais un total que tu as calculé toi-même/);
  const order = SHOP_CART_TOOLS.find((t) => t.name === "passer_commande");
  assert.ok((order?.parameters?.required as string[] | undefined)?.includes("confirme"));
});

import { speakableText } from "../speakable-text";

test("réponse lue à voix haute : sans liens ni mise en forme", () => {
  assert.equal(speakableText("**Aqua Soul** à 25 000 FCFA : [voir](/produits/aqua-soul)\n- 30 ml\n- 70 ml"), "Aqua Soul à 25 000 francs CFA : voir 30 ml 70 ml");
});

test("Jamila : guide d'achat complet, écrit et vocal", () => {
  const p = shopSystemPrompt();
  assert.match(p, /Tu es Jamila/);
  assert.match(p, /jamais une vraie personne/);
  assert.match(p, /Guide d'achat en ligne/);
  assert.match(p, /\[vocal\]/);
});

import { withDisplayPrices } from "../ai/shop-cart";

test("versions anglaise et arabe : montants affichés dans la monnaie du visiteur, calculés par le site", () => {
  const out = withDisplayPrices({ resultat: { lignes: [{ prixUnitaire: 28_700, quantite: 2, sousTotal: 57_400 }], totalAPayer: 57_400, livraison: { frais: "à calculer" } } }, (n) => `${Math.round(n / 8.1)} GMD`);
  assert.equal(out.resultat.lignes[0].prixUnitaire, 28_700);
  assert.equal((out.resultat.lignes[0] as Record<string, unknown>).prixUnitaireAffiche, "3543 GMD");
  assert.equal((out.resultat as Record<string, unknown>).totalAPayerAffiche, "7086 GMD");
  assert.equal((out.resultat.lignes[0] as Record<string, unknown>).quantiteAffiche, undefined);
  assert.equal((out.resultat.livraison as Record<string, unknown>).fraisAffiche, undefined);
  assert.match(shopSystemPrompt(new Date(), "en"), /GMD/);
  assert.doesNotMatch(shopSystemPrompt(new Date(), "fr"), /Version du site/);
});

import { pcmToWav } from "../ai/tts";

test("voix de Jamila : PCM 24 kHz emballé en WAV lisible par le téléphone", () => {
  const wav = pcmToWav(new Uint8Array(480), 24_000);
  const txt = (a: number, b: number) => String.fromCharCode(...wav.slice(a, b));
  assert.equal(txt(0, 4), "RIFF");
  assert.equal(txt(8, 12), "WAVE");
  assert.equal(wav.length, 44 + 480);
  const v = new DataView(wav.buffer);
  assert.equal(v.getUint32(24, true), 24_000);
  assert.equal(v.getUint32(40, true), 480);
});

import { phoneticMatches } from "../ai/phonetic";

test("nom de produit mal transcrit à l'oral : retrouvé à l'oreille", () => {
  const names = ["Abyss Parfum homme", "Aqua Soul for Him Parfum homme", "Revenant Parfum homme", "Aftertouch Parfum homme", "Black Addiction Parfum femme"];
  assert.deepEqual(phoneticMatches("je veux Habis en 70 ml", names), ["Abyss"]);
  assert.deepEqual(phoneticMatches("Abis", names), ["Abyss"]);
  assert.deepEqual(phoneticMatches("akwa soul pour homme", names), ["Aqua Soul"]);
  assert.deepEqual(phoneticMatches("afteur touch", names), ["Aftertouch"]);
  assert.deepEqual(phoneticMatches("un parfum frais", names), []);
});

import { speechChunks } from "../speakable-text";

test("voix de Jamila : réponse lue par morceaux, le premier court pour démarrer vite", () => {
  const t = "Bonjour ! Je vous propose Abyss, un parfum boisé inspiré de Bleu de Chanel. Il est à 28 700 francs CFA en 70 ml et il en reste 3. Vous voulez que je l'ajoute à votre panier ? Je peux aussi vous proposer le 30 ml à 14 800 francs CFA si vous préférez un plus petit format pour commencer.";
  const c = speechChunks(t);
  assert.ok(c.length >= 2);
  assert.ok(c[0].length <= 140);
  assert.equal(c.join(" "), t);
  assert.deepEqual(speechChunks("Oui."), ["Oui."]);
});

test("boutique d'un revendeur : Jamila accueille en son nom et renvoie vers son WhatsApp", () => {
  const p = shopSystemPrompt(new Date(), "fr", { name: "Aïssatou", city: "Dakar", whatsappUrl: "https://wa.me/221770000000" });
  assert.match(p, /boutique de Aïssatou/);
  assert.match(p, /rattachées à Aïssatou/);
  assert.match(p, /wa\.me\/221770000000/);
  assert.doesNotMatch(shopSystemPrompt(), /Boutique d'un revendeur/);
});
