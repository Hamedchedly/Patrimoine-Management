import assert from "node:assert/strict";
import test from "node:test";

import {
  cleLigne,
  correspondRecherche,
  groupeDeLigne,
  kpiExercice,
  libelleEtat,
  trierLignes,
  type LigneOperation,
} from "../src/lib/kanban/lignes.ts";

const ligne = (p: Partial<LigneOperation> & { key: string }): LigneOperation =>
  ({
    kind: "cmd",
    carte: { key: p.key, dateFin: null, dateDebut: null },
    tranche: "1426",
    adresse: "2 rue du Pressoir",
    ville: "Chelles",
    nature: "Étanchéité",
    corps_etat: null,
    ligne_budget: "GT",
    cc: null,
    montant: null,
    entreprise: "Dupont",
    numero: "218021",
    engage: null,
    paye: null,
    colonne: "commande_passee",
    signaleeTerminee: false,
    ...p,
  }) as LigneOperation;

test("recherche : tous les mots, sans accents, sur tous les champs", () => {
  const l = ligne({ key: "a" });
  assert.ok(correspondRecherche(l, ""));
  assert.ok(correspondRecherche(l, "etancheite chelles"));
  assert.ok(correspondRecherche(l, "218021 dupont"));
  assert.ok(!correspondRecherche(l, "chelles martin"));
});

test("une ligne signalée terminée change de groupe et de libellé", () => {
  const l = ligne({ key: "a", signaleeTerminee: true });
  assert.equal(groupeDeLigne(l), "termines");
  assert.equal(libelleEtat(l), "Terminée, à confirmer");
  assert.equal(groupeDeLigne(ligne({ key: "b" })), "commande_travaux");
  assert.equal(cleLigne(l), "a");
});

test("tris : tranche numérique puis état, sans modifier la liste d'origine", () => {
  const lignes = [
    ligne({ key: "c", tranche: "900" }),
    ligne({ key: "a", tranche: "1426", colonne: "sans_devis" }),
    ligne({ key: "b", tranche: "88" }),
  ];
  assert.deepEqual(
    trierLignes(lignes, "tranche").map((l) => l.key),
    ["b", "c", "a"],
  );
  assert.equal(trierLignes(lignes, "etat")[0]?.key, "a");
  assert.equal(lignes[0]?.key, "c");
});

test("indicateurs d'un exercice vide : zéro partout", () => {
  const k = kpiExercice([]);
  assert.equal(k.totalOperations, 0);
  assert.equal(k.budgetProgramme, 0);
  assert.equal(k.devisSans, 0);
});
