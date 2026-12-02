import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseKwingoTemplatesPayload,
  resolveKwingoTemplateSelection,
  type MetaApprovedTemplate,
} from "../whatsapp/auto-templates";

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

test("parseKwingoTemplatesPayload : accepte les différents formats JSON KwingoChat et filtre APPROVED", () => {
  const fromDataTemplates = parseKwingoTemplatesPayload({
    data: {
      templates: [
        {
          name: "jamaal_suivi_commande",
          language: { code: "fr" },
          category: "UTILITY",
          status: "APPROVED",
          components: JSON.stringify([
            {
              type: "BODY",
              text: "Bonjour {{1}}, commande {{2}} : {{3}} ({{4}})",
              example: { body_text: [["Awa", "USGSQSGI", "Confirmée", "https://www.jamaal.sn/suivi/1"]] },
            },
          ]),
        },
        {
          name: "modele_rejete",
          language: "fr",
          category: "MARKETING",
          status: "REJECTED",
          body_text: "Refusé",
        },
      ],
    },
  });
  assert.equal(fromDataTemplates.rawCount, 2);
  assert.equal(fromDataTemplates.templates.length, 1);
  assert.equal(fromDataTemplates.templates[0].templateName, "jamaal_suivi_commande");
  assert.equal(fromDataTemplates.templates[0].language, "fr");
  assert.equal(fromDataTemplates.templates[0].paramCount, 4);
  assert.match(fromDataTemplates.templates[0].text, /Bonjour \{prenom\}, commande USGSQSGI/);

  const fromRootTemplates = parseKwingoTemplatesPayload({
    templates: [
      { template_name: "jamaal_kit_matin", language: "fr", category: "UTILITY", body: "Bonjour {{1}}, {{2}}" },
    ],
  });
  assert.equal(fromRootTemplates.templates.length, 1);
  assert.equal(fromRootTemplates.templates[0].templateName, "jamaal_kit_matin");
  assert.equal(fromRootTemplates.templates[0].paramCount, 2);
});
