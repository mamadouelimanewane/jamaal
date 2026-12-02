import { test } from "node:test";
import assert from "node:assert/strict";
import { asksSkinLightening, SENEGAL_LANGUAGE_GUIDE, senegalSearchTerms } from "../ai/senegal-lexicon";
import { shopSystemPrompt } from "../ai/shop-assistant";
import { whatsappSystemPrompt } from "../ai/whatsapp-sales";

test("vocabulaire sénégalais → mots du catalogue", () => {
  assert.deepEqual(senegalSearchTerms("Dama bëgg xeeñ bu neex pour sama jabar"), ["parfum"]);
  assert.deepEqual(senegalSearchTerms("am nga thiouraye ?"), ["parfum d'ambiance"]);
  assert.deepEqual(senegalSearchTerms("un parfum pour la chambre"), ["parfum d'ambiance"]);
  assert.deepEqual(senegalSearchTerms("lait de toilette et savon"), ["crème corps", "gel douche"]);
  assert.deepEqual(senegalSearchTerms("un produit pour mes mèches"), ["soins cheveux"]);
  assert.deepEqual(senegalSearchTerms("un truc sucré"), ["gourmand"]);
  assert.deepEqual(senegalSearchTerms("un parfum comme Baccarat Rouge 540"), []);
});

test("demande de produit éclaircissant repérée", () => {
  assert.ok(asksSkinLightening("am nga khessal ?"));
  assert.ok(asksSkinLightening("crème pour éclaircir la peau"));
  assert.ok(!asksSkinLightening("crème hydratante visage"));
});

test("le guide couvre wolof, montants en dërëm, adresses et SMS, dans les deux conseillères", () => {
  for (const s of ["ñaari junni", "10 000", "dërëm", "Parcelles", "kmb", "Maalekum salaam", "Wave", "Tabaski", "Khessal"]) assert.ok(SENEGAL_LANGUAGE_GUIDE.includes(s), s);
  assert.ok(shopSystemPrompt().includes("ñaari junni"));
  assert.ok(whatsappSystemPrompt({ phone: "221770000000", origin: "https://www.jamaal.sn" }).includes("ñaari junni"));
});
