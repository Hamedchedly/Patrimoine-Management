import assert from "node:assert/strict";
import test from "node:test";

import {
  alertesChantier,
  pointsDeOperation,
  type PointAvantTravaux,
} from "../src/lib/psp/chantier.ts";

const point = (p: Partial<PointAvantTravaux>): PointAvantTravaux => ({
  psp_ligne_id: "x",
  cle: "plan_prevention",
  libelle: null,
  statut: "a_faire",
  echeance: null,
  note: null,
  ...p,
});
const alertes = (p: Partial<Parameters<typeof alertesChantier>[0]>) =>
  alertesChantier({
    colonne: "sans_devis",
    terminee: false,
    points: [],
    planning: null,
    aujourdhui: "2027-03-01",
    ...p,
  }).map((a) => `${a.niveau}:${a.cle}`);
const debut = (d: string) => ({ psp_ligne_id: "x", debut_prevu: d, fin_prevue: null });

test("aucune alerte tant que rien n'est engagé, ni une fois les travaux finis", () => {
  assert.deepEqual(alertes({}), []);
  assert.deepEqual(alertes({ colonne: "fin_des_travaux" }), []);
  assert.deepEqual(alertes({ colonne: "travaux_en_cours", terminee: true }), []);
});

test("plan de prévention : urgent dès la commande ou à 15 jours du début", () => {
  assert.deepEqual(alertes({ colonne: "travaux_en_cours" }), [
    "urgent:plan_prevention",
    "urgent:amiante",
  ]);
  assert.ok(alertes({ planning: debut("2027-03-16") }).includes("urgent:plan_prevention"));
  assert.ok(alertes({ planning: debut("2027-03-17") }).includes("a_prevoir:plan_prevention"));
  assert.deepEqual(alertes({ planning: debut("2027-05-01") }), []);
});

test("un point fait ou sans objet ne déclenche plus d'alerte", () => {
  const points = [point({ statut: "fait" }), point({ cle: "amiante", statut: "sans_objet" })];
  assert.deepEqual(alertes({ colonne: "travaux_en_cours", points }), []);
  assert.deepEqual(alertes({ colonne: "commande_passee", points }), ["a_prevoir:dates"]);
});

test("amiante : à prévoir dès la consultation ; échéance dépassée : urgent", () => {
  assert.deepEqual(alertes({ colonne: "demande_devis" }), ["a_prevoir:amiante"]);
  const points = [point({ cle: "abc", libelle: "Clés du local", echeance: "2027-02-28" })];
  assert.deepEqual(alertes({ points }), ["urgent:abc"]);
});

test("les deux points systématiques sont toujours listés en premier", () => {
  const cles = pointsDeOperation([point({ cle: "abc" }), point({ cle: "plomb" })]).map(
    (p) => p.cle,
  );
  assert.deepEqual(cles, ["plan_prevention", "amiante", "plomb", "abc"]);
});
