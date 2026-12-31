import assert from "node:assert/strict";
import test from "node:test";

import {
  completerDepuisPatrimoine,
  decisionImportCommande,
  fusionnerVersion,
} from "../src/lib/travaux/index.ts";

const base = {
  numero_commande: "1000001",
  annee_exercice: 2026,
  tranche_code: "1000",
  nature_analytique: "GT",
  lot_code: "ER.11111",
  descriptif: "Séparatifs - ER.11111",
  budget: 8500,
};

test("un champ vide du fichier n'efface rien et n'est pas un conflit", () => {
  const source = { ...base, lot_code: null, descriptif: "Séparatifs" };
  assert.equal(decisionImportCommande({ source, before: base }), "inchangee");
});

test("le fichier complète et met à jour sans confirmation", () => {
  const source = { ...base, budget: 9000, observations: "Reçu" };
  assert.equal(decisionImportCommande({ source, before: base }), "modification");
  const { version } = fusionnerVersion(base, source);
  assert.equal(version["budget"], 9000);
  assert.equal(version["observations"], "Reçu");
});

test("une autre tranche ou nature reste à valider", () => {
  for (const source of [
    { ...base, tranche_code: "2000" },
    { ...base, nature_analytique: "CP" },
  ]) {
    assert.equal(decisionImportCommande({ source, before: base }), "conflit");
  }
});

test("les champs vides sont remplis depuis le lot cité", () => {
  const lots = new Map([
    [
      "ER.11111",
      {
        code_patrimoine: "ER.11111",
        tranche_code: "1000",
        batiment: "1",
        adresse: "1  RUE EXEMPLE",
        ville: "VILLE",
      },
    ],
  ]);
  const complete = completerDepuisPatrimoine(
    { descriptif: "Porte - ER.11111", tranche_code: "1000", adresse: null },
    lots,
  );
  assert.equal(complete["lot_code"], "ER.11111");
  assert.equal(complete["adresse"], "1 RUE EXEMPLE, VILLE");
  const autre = { descriptif: "ER.11111", tranche_code: "2000" };
  assert.equal(completerDepuisPatrimoine(autre, lots), autre);
});
