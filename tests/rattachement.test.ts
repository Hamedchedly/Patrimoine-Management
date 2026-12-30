import assert from "node:assert/strict";
import test from "node:test";
import {
  cleLigneBudget,
  ligneSuivieSansCommande,
  rattacheeParLigneBudget,
  trouverLigneDuSuivi,
} from "../src/lib/travaux/rattachement.ts";

const ligne = {
  id: "a",
  origine: "preparation",
  tranche_code: "1396",
  categorie: "GT",
  corps_etat: "(c) Isolation",
  nature_travaux: "Isolation des combles",
  ligne_budget: "522",
  programme: { "2027": 8000, "2028": 1000 },
  annee_exercice: null,
};
const issue = {
  tranche_code: "1396",
  ligne_budget: "522",
  nature: "GT",
  corps_etat: "(e) Divers",
  descriptif: "Titre changé en cours d'année",
};
const rien = new Set<string>();

test("la ligne est retrouvée par tranche, numéro et nature, même si le titre change", () => {
  assert.equal(trouverLigneDuSuivi([ligne], issue, 2027, rien)?.id, "a");
});

test("une autre nature, une autre année ou une ligne déjà prise ne correspondent pas", () => {
  assert.equal(trouverLigneDuSuivi([ligne], { ...issue, nature: "CP" }, 2027, rien), null);
  assert.equal(trouverLigneDuSuivi([ligne], issue, 2029, rien), null);
  assert.equal(trouverLigneDuSuivi([ligne], issue, 2027, new Set(["a"])), null);
  assert.equal(trouverLigneDuSuivi([{ ...ligne, annee_exercice: 2027 }], issue, 2028, rien), null);
});

test("une ligne sans numéro est retrouvée par le même texte", () => {
  const sansNumero = { ...ligne, ligne_budget: null };
  const memeTexte = { ...issue, corps_etat: ligne.corps_etat, descriptif: ligne.nature_travaux };
  assert.equal(trouverLigneDuSuivi([sansNumero], memeTexte, 2027, rien)?.id, "a");
  assert.equal(trouverLigneDuSuivi([sansNumero], issue, 2027, rien), null);
});

test("une ligne suivie ne compte plus seule dès que sa commande est importée", () => {
  const suivie = { ...ligne, annee_exercice: 2027 };
  const commande = {
    annee_exercice: 2027,
    tranche_code: "1396",
    ligne_budget: "522",
    nature_analytique: "gt",
    actif: true,
  };
  assert.equal(ligneSuivieSansCommande(suivie, []), true);
  assert.equal(ligneSuivieSansCommande(suivie, [commande]), false);
  assert.equal(ligneSuivieSansCommande(suivie, [{ ...commande, actif: false }]), true);
  assert.equal(ligneSuivieSansCommande(ligne, []), false);
  assert.equal(cleLigneBudget("1396", "", "GT"), null);
});

test("une commande de la même ligne budgétaire est rattachée, quel que soit le montant", () => {
  const commande = {
    tranche_code: "1396",
    ligne_budget: "522",
    nature_analytique: "GT",
    annee_exercice: 2027,
  };
  assert.equal(rattacheeParLigneBudget(commande, [ligne]), true);
  // Année programmée : un autre numéro, une autre nature ou une autre tranche restent à traiter.
  assert.equal(rattacheeParLigneBudget({ ...commande, ligne_budget: "999" }, [ligne]), false);
  assert.equal(rattacheeParLigneBudget({ ...commande, nature_analytique: "GE" }, [ligne]), false);
  assert.equal(rattacheeParLigneBudget({ ...commande, tranche_code: "1400" }, [ligne]), false);
  // Année sans programmation sur le site : la ligne est celle du suivi importé.
  assert.equal(rattacheeParLigneBudget({ ...commande, annee_exercice: 2026 }, [ligne]), true);
  assert.equal(rattacheeParLigneBudget({ ...commande, ligne_budget: null }, []), false);
});

test("une ligne du fichier dont la ligne budgétaire est commandée ne s'affiche pas en double", () => {
  const suivie = { ...ligne, origine: "suivi", annee_exercice: 2026 };
  const commande = {
    annee_exercice: 2026,
    tranche_code: "1396",
    ligne_budget: "522",
    nature_analytique: "GT",
  };
  assert.equal(ligneSuivieSansCommande(suivie, []), true);
  assert.equal(ligneSuivieSansCommande(suivie, [commande]), false);
  assert.equal(ligneSuivieSansCommande({ ...suivie, montant_engage: 100 }, [commande]), true);
});
