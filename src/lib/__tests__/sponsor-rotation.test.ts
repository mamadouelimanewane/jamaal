import { test } from "node:test";
import assert from "node:assert/strict";
import { rotationOrder } from "../sponsor-rotation";
import { acceptanceMessage } from "../acceptance-message";
import { applicationSchema } from "../validations/application";

const m = (slug: string, city: string, day: number) => ({ id: slug, name: slug, slug, city, createdAt: new Date(2026, 0, day) });

test("parrain automatique : même ville d'abord, puis à tour de rôle, puis le plus ancien", () => {
  const members = [m("awa", "Dakar", 5), m("fatou", "Thiès", 1), m("moussa", "dakar", 3), m("ndeye", "Dakar ", 9)];
  // Personne n'a encore reçu de candidat : même ville, plus ancien d'abord.
  assert.deepEqual(rotationOrder(members, new Map(), "Dakar").map((x) => x.slug), ["moussa", "awa", "ndeye", "fatou"]);
  // Moussa et Awa en ont déjà reçu : c'est le tour de Ndèye.
  assert.deepEqual(rotationOrder(members, new Map([["moussa", 2], ["awa", 1]]), "DAKAR").map((x) => x.slug), ["ndeye", "awa", "moussa", "fatou"]);
  // Ville sans membre : tout le monde, à tour de rôle.
  assert.equal(rotationOrder(members, new Map([["fatou", 3]]), "Ziguinchor")[0].slug, "moussa");
});

test("candidature sans code de parrainage acceptée ; le nouveau membre reçoit son propre code", () => {
  const base = { name: "Awa Test", email: "awa@test.sn", phone: "77 000 00 00", city: "Dakar", acceptTerms: true, address: "Parcelles U17, Dakar", idType: "CNI", idNumber: "1234567890", acceptProtocol: true };
  const r = applicationSchema.safeParse(base);
  assert.ok(r.success);
  assert.equal(r.data.sponsorCode, "");
  const msg = acceptanceMessage({ name: "Awa Test", sponsorName: "Moussa", activationUrl: "https://www.jamaal.sn/admin/reset-password?token=x", shopUrl: "https://www.jamaal.sn/c/awa-test", code: "awa-test" });
  assert.match(msg, /Votre code de parrainage : awa-test/);
  assert.match(msg, /équipe de Moussa/);
});
