import assert from "node:assert/strict";
import { test } from "node:test";

import { choixFiltres, filtrerOperations, SANS_CC } from "../src/lib/kanban/filtres.ts";
import type { LigneOperation } from "../src/lib/kanban/lignes.ts";

const ligne = (key: string, p: object) =>
  ({ kind: "cmd", key, tranche: "1100", cc: null, ville: null, ...p }) as unknown as LigneOperation;
const lignes = [
  ligne("a", { cc: "Dupont ", ville: "Valmont", corps_etat: "(i) Peinture", entreprise: "ACME" }),
  ligne("b", { cc: "Dupont", ville: "Rivecourt", corps_etat: "Peinture", nature: "Hall" }),
  ligne("c", { ville: "Valmont", corps_etat: null, nature: "Hall" }),
];
const cles = (f: object) => filtrerOperations(lignes, f).map((l) => l.key);

test("les filtres se cumulent, avec la recherche", () => {
  assert.deepEqual(cles({}), ["a", "b", "c"]);
  assert.deepEqual(cles({ cc: "Dupont" }), ["a", "b"]);
  assert.deepEqual(cles({ cc: SANS_CC }), ["c"]);
  assert.deepEqual(cles({ ville: "Valmont", cc: "Dupont" }), ["a"]);
  assert.deepEqual(cles({ corps: "Peinture" }), ["a", "b"]);
  assert.deepEqual(cles({ q: "hall", ville: "Valmont" }), ["c"]);
  assert.deepEqual(cles({ entreprise: "Absente" }), []);
});

test("les choix proposés sont ceux de l'exercice, sans doublon ni vide", () => {
  assert.deepEqual(choixFiltres(lignes), {
    cc: ["Dupont"],
    ville: ["Rivecourt", "Valmont"],
    corps: ["Peinture"],
    entreprise: ["ACME"],
  });
});
