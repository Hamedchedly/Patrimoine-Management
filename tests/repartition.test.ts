import assert from "node:assert/strict";
import test from "node:test";

import { secteurDe } from "../src/lib/travaux/index.ts";
import {
  feuillesFacturation,
  lignesProgrammees,
  repartir,
  situationFacturation,
  totalLignes,
  type LigneBudget,
} from "../src/lib/travaux/repartition.ts";
import { calculerStatsSuiviAnnuel } from "../src/lib/travaux/suivi.stats.ts";

const ligne = (id: string, corps: string | null, p: Partial<LigneBudget> = {}): LigneBudget => ({
  id,
  annee: 2026,
  numero: id,
  commandeImportee: true,
  travaux: null,
  etat: null,
  nature_analytique: "GE",
  ligne_budget: "565",
  budget: 5000,
  engage: 1000,
  paye: 400,
  axes: {
    nature: "GE",
    corps_etat: corps,
    ligne_budget: "565",
    tranche: "1426",
    ville: "Chelles",
    adresse: null,
    logement: null,
    entreprise: "Dupont",
    charge: null,
  },
  ...p,
});

test("répartition : une ligne budgétaire partagée compte une fois, le non renseigné en dernier", () => {
  const lignes = [
    ligne("1", "Peinture"),
    ligne("2", "Peinture"),
    ligne("3", null, { engage: 9000 }),
  ];
  const groupes = repartir(lignes, "corps_etat");
  assert.deepEqual(
    groupes.map((g) => [g.label, g.budget, g.engage, g.facture, g.reste]),
    [
      ["Peinture", 5000, 2000, 800, 1200],
      ["Corps d'état non renseigné", 5000, 9000, 400, 8600],
    ],
  );
  assert.equal(totalLignes(lignes).budget, 5000);
});

test("un trop-payé ne réduit pas le reste à facturer des autres commandes", () => {
  const lignes = [ligne("1", "a", { paye: 1500 }), ligne("2", "a", { paye: 0 })];
  assert.equal(totalLignes(lignes).reste, 1000);
});

test("export : soldées, partielles et sans commande dans les bonnes feuilles", () => {
  const lignes = [
    ligne("soldee", "a", { paye: 1000 }),
    ligne("partielle", "a"),
    ligne("neuve", "a", { paye: 0 }),
    ligne("vide", "a", { engage: 0, paye: 0, numero: null }),
  ];
  assert.deepEqual(lignes.map(situationFacturation), [
    "Soldée",
    "Facturée en partie",
    "À facturer",
    "Pas de commande",
  ]);
  const [reste, facture, toutes, entreprises] = feuillesFacturation(lignes);
  assert.deepEqual(
    reste?.lignes.map((l) => l[1]),
    ["neuve", "partielle"],
  );
  assert.deepEqual(
    facture?.lignes.map((l) => l[1]),
    ["soldee", "partielle"],
  );
  assert.equal(toutes?.lignes.length, 4);
  assert.deepEqual(entreprises?.lignes, [["Dupont", 4, 3000, 1400, 1600]]);
  for (const f of [reste, facture, toutes])
    for (const l of f?.lignes ?? []) assert.equal(l.length, f?.entetes.length);
});

test("programmation : visible seulement pour les années sans suivi importé", () => {
  const psp = {
    id: "p1",
    tranche_code: "1426",
    categorie: "GT",
    corps_etat: null,
    nature_travaux: null,
    ligne_budget: null,
    programme: { "2026": 100, "2027": 3000, "2028": 0 },
  };
  const commande = {
    psp_ligne_id: "p1",
    exercice: 2027,
    montant_prevu: 2800,
    entreprise: "Dupont",
    numero_commande: null,
  };
  const r = lignesProgrammees([psp], [commande], new Set([2026]));
  assert.deepEqual(
    r.map((l) => [l.annee, l.budget, l.commande?.montant_prevu]),
    [[2027, 3000, 2800]],
  );
  assert.deepEqual(lignesProgrammees([psp], [], new Set([2026, 2027])), []);
});

test("budget : une ligne programmée sans numéro compte dans l'enveloppe", () => {
  const s = calculerStatsSuiviAnnuel(
    [],
    [
      { nature_analytique: "GT", cle_budget: "p1", budget: 3000, engage: 0 },
      { nature_analytique: "GT", cle_budget: "p2", budget: 2000, engage: 0 },
      { nature_analytique: "GT", budget: 700, engage: 700 },
    ],
  );
  assert.equal(s.budgetTotal, 5000);
  assert.equal(s.nProg, 2);
  assert.equal(s.engHors, 700);
});

test("nature du budget : la valeur importée prime sur les mots-clés du corps d'état", () => {
  assert.equal(secteurDe({ nature_analytique: "CP", corps_etat: "Electricite" }), "CP");
  assert.equal(secteurDe({ nature_analytique: null, corps_etat: "Electricite" }), "GE");
});
