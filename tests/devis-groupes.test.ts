import assert from "node:assert/strict";
import test from "node:test";

import {
  cleCorpsEtat,
  compterDemandes,
  grouperParLot,
  listeOperationsMail,
  preselectionnerEntreprises,
} from "../src/lib/psp/devis.groupes.ts";

const op = (key: string, corps_etat: string | null, pspLigneId: string | null = key) => ({
  key,
  pspLigneId,
  tranche: `TR${key}`,
  adresse: "1 rue A",
  ville: "Chelles",
  corps_etat,
  nature: "Remplacement ER.26141",
});

test("cleCorpsEtat lit le code entre parenthèses, sans accents ni casse", () => {
  assert.equal(cleCorpsEtat("(o) Plomberie"), "o");
  assert.equal(cleCorpsEtat("( U ) Étanchéité"), "u");
  assert.equal(cleCorpsEtat("Étanchéité"), "etancheite");
  assert.equal(cleCorpsEtat(null), "sans");
  assert.equal(cleCorpsEtat("—"), "sans");
});

test("grouperParLot regroupe par corps d'état, plus gros lot d'abord, « sans » en dernier", () => {
  const groupes = grouperParLot([
    op("1", "(o) Plomberie"),
    op("2", null),
    op("3", "(j) Couvertures"),
    op("4", "(o)  Plomberie"),
  ]);
  assert.deepEqual(
    groupes.map((g) => [g.cle, g.operations.map((o) => o.key)]),
    [
      ["o", ["1", "4"]],
      ["j", ["3"]],
      ["sans", ["2"]],
    ],
  );
  assert.equal(groupes[2]?.corps_etat, null);
});

test("preselectionnerEntreprises garde les entreprises habituelles du lot avec e-mail", () => {
  const choisies = preselectionnerEntreprises([
    {
      fournisseur_id: "a",
      nom: "A",
      email: "a@x.fr",
      correspondance: "forte",
      commandes_corps_etat: 3,
    },
    {
      fournisseur_id: "b",
      nom: "B",
      email: null,
      correspondance: "forte",
      commandes_corps_etat: 2,
    },
    {
      fournisseur_id: "c",
      nom: "C",
      email: "c@x.fr",
      correspondance: "compatible",
      commandes_corps_etat: 0,
    },
    {
      fournisseur_id: "d",
      nom: "D",
      email: "d@x.fr",
      correspondance: "compatible",
      commandes_corps_etat: 1,
    },
    {
      fournisseur_id: "e",
      nom: "E",
      email: "e@x.fr",
      correspondance: "forte",
      commandes_corps_etat: 1,
    },
    {
      fournisseur_id: "f",
      nom: "F",
      email: "f@x.fr",
      correspondance: "forte",
      commandes_corps_etat: 1,
    },
  ]);
  assert.deepEqual(
    choisies.map((e) => e.fournisseur_id),
    ["a", "d", "e"],
  );
});

test("listeOperationsMail et compterDemandes", () => {
  const texte = listeOperationsMail([op("1", "(o) Plomberie")]);
  assert.match(texte, /1\. Référence patrimoine : TR1/);
  assert.match(texte, /Code lot : ER\.26141/);
  assert.equal(
    compterDemandes([
      { operations: [op("1", "x"), op("2", "x", null)], entreprises: [1, 2, 3] },
      { operations: [op("3", "y")], entreprises: [1] },
    ]),
    4,
  );
});
