import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveKwingoTemplateSelection, type MetaApprovedTemplate } from "../whatsapp/auto-templates";

const suiviTpl: MetaApprovedTemplate = {
  id: "meta:jamaal_suivi_commande:fr",
  title: "jamaal_suivi_commande · UTILITY (fr)",
  templateName: "jamaal_suivi_commande",
  language: "fr",
  category: "UTILITY",
  text: "Bonjour {prenom}",
  isMetaApproved: true,
  paramCount: 4,
  exampleParams: ["Awa", "USGSQSGI", "Annulée", "https://www.jamaal.sn/suivi/1"],
};

const otherTpl: MetaApprovedTemplate = {
  id: "meta:jamaal_anniversaire:fr",
  title: "jamaal_anniversaire · MARKETING (fr)",
  templateName: "jamaal_anniversaire",
  language: "fr",
  category: "MARKETING",
  text: "Joyeux anniversaire",
  isMetaApproved: true,
  paramCount: 4,
  exampleParams: [],
};

const helloTpl: MetaApprovedTemplate = {
  id: "meta:hello_world:en_US",
  title: "hello_world · UTILITY (en_US)",
  templateName: "hello_world",
  language: "en_US",
  category: "UTILITY",
  text: "Hello",
  isMetaApproved: true,
  paramCount: 0,
  exampleParams: [],
};

test("KwingoChat : synchro vide conserve le modèle demandé tel quel (jamais hello_world)", () => {
  const res = resolveKwingoTemplateSelection({
    requestedName: "jamaal_suivi_commande",
    requestedLanguage: "fr",
    isWindowOpen: false,
    approvedList: [],
  });
  assert.deepEqual(res, {
    wantsTemplate: true,
    templateName: "jamaal_suivi_commande",
    language: "fr",
    matchedTemplate: null,
  });
});

test("KwingoChat : hors 24 h et modèle absent de la liste n'écrase pas par hello_world ou un autre modèle", () => {
  const res = resolveKwingoTemplateSelection({
    requestedName: "jamaal_suivi_commande",
    requestedLanguage: "fr",
    isWindowOpen: false,
    approvedList: [helloTpl, otherTpl],
  });
  assert.equal(res.wantsTemplate, true);
  assert.equal(res.templateName, "jamaal_suivi_commande");
  assert.equal(res.language, "fr");
  assert.equal(res.matchedTemplate, null);
});

test("KwingoChat : correspondance exacte dans les modèles approuvés", () => {
  const res = resolveKwingoTemplateSelection({
    requestedName: "jamaal_suivi_commande",
    requestedLanguage: "fr",
    isWindowOpen: false,
    approvedList: [otherTpl, suiviTpl],
  });
  assert.equal(res.wantsTemplate, true);
  assert.equal(res.templateName, "jamaal_suivi_commande");
  assert.equal(res.language, "fr");
  assert.equal(res.matchedTemplate, suiviTpl);
});

test("KwingoChat : fenêtre 24 h ouverte et modèle absent bascule en texte libre", () => {
  const res = resolveKwingoTemplateSelection({
    requestedName: "ancien_modele",
    requestedLanguage: "fr",
    isWindowOpen: true,
    approvedList: [suiviTpl],
  });
  assert.equal(res.wantsTemplate, false);
});

test("KwingoChat : repli sans modèle demandé choisit un vrai modèle français et ignore hello_world", () => {
  const res = resolveKwingoTemplateSelection({
    isWindowOpen: false,
    approvedList: [helloTpl, otherTpl],
  });
  assert.equal(res.wantsTemplate, true);
  assert.equal(res.templateName, "jamaal_anniversaire");
  assert.equal(res.language, "fr");
  assert.equal(res.matchedTemplate, otherTpl);
});
