/** Mêmes données, mêmes chiffres : pages Opérations et Budget, année importée ou non. */
import assert from "node:assert/strict";
import test from "node:test";

import { exerciceCourant } from "../src/lib/dates.ts";
import { avecCommandesSaisies, kpiExercice } from "../src/lib/kanban/lignes.ts";
import { colonneDepuisExecution, type CommandePasseeKanban } from "../src/lib/kanban/view.ts";
import { statutExecutionDepuisCommandes } from "../src/lib/psp/suivi.foundation.ts";
import {
  construireLigneRegistreAnnuel,
  deriverEtatSuiviAnnuel,
  type CommandeAnnuelle,
} from "../src/lib/psp/suivi.view.ts";
import { lignesProgrammees } from "../src/lib/travaux/repartition.ts";
import {
  calculerStatsSuiviAnnuel,
  enveloppeBudgetaire,
  estSoldee,
  exerciceLigneSuivi,
  resteAFacturer,
} from "../src/lib/travaux/suivi.stats.ts";

const montants = (s: { budget: number; engage: number; facture: number; reste: number }) => [
  s.budget,
  s.engage,
  s.facture,
  s.reste,
];
const pageBudget = (s: ReturnType<typeof calculerStatsSuiviAnnuel>) => [
  s.budgetTotal,
  s.engage,
  s.paye,
  s.aFacturer,
];

test("année importée : Opérations et Budget donnent les mêmes montants", () => {
  const commandes = [
    { id: "1", ligne_budget: "558", budget: 11000, engage: 8000, paye: 8000 },
    { id: "2", ligne_budget: "558", budget: 11000, engage: 2000, paye: null },
    { id: "3", ligne_budget: null, budget: 700, engage: 650, paye: 100 },
  ];
  const suivi = { id: "s", ligne_budget: "558", budget: 1500, engage: 0, paye: 0 };
  const registre = [
    // Les lignes sans commande sont lues en premier ici, en dernier sur la page Budget.
    construireLigneRegistreAnnuel({
      type: "operation",
      id: "s",
      pspLigneId: "s",
      origine: "psp",
      tranche: "1400",
      ligneBudget: suivi.ligne_budget,
      budget: suivi.budget,
      programmeAnnee: suivi.budget,
    }),
    ...commandes.map((c) =>
      construireLigneRegistreAnnuel({
        type: "commande",
        id: c.id,
        pspLigneId: null,
        origine: "psp",
        tranche: "1400",
        ligneBudget: c.ligne_budget,
        budget: c.budget,
        commande: c as unknown as CommandeAnnuelle,
      }),
    ),
  ];
  const operations = montants(kpiExercice(registre, []));
  assert.deepEqual(operations, pageBudget(calculerStatsSuiviAnnuel(commandes, [suivi])));
  assert.deepEqual(operations, [11000, 10650, 8100, 2550]);
});

test("année programmée : commande saisie comptée, demande hors programme hors budget", () => {
  const lignes = [
    { id: "a", origine: "psp", programme: { "2027": 5000 } },
    { id: "b", origine: "hors_psp", programme: { "2027": 900 } },
  ].map((l) => ({
    ...l,
    tranche_code: "1400",
    categorie: "GT",
    corps_etat: null,
    nature_travaux: null,
    ligne_budget: null,
  }));
  const saisie = {
    psp_ligne_id: "a",
    exercice: 2027,
    montant_prevu: 4200,
    entreprise: "Dupont",
    numero_commande: null,
  };
  const budget = calculerStatsSuiviAnnuel(
    [],
    lignesProgrammees(lignes, [saisie], new Set()).map((l) => ({
      cle_budget: l.origine === "hors_psp" ? null : l.id,
      budget: l.budget,
      engage: l.commande?.montant_prevu ?? 0,
      paye: 0,
    })),
  );
  const registre = lignes.map((l) =>
    construireLigneRegistreAnnuel({
      type: "operation",
      id: l.id,
      pspLigneId: l.id,
      origine: l.origine as "psp" | "hors_psp",
      tranche: "1400",
      cleBudget: l.origine === "hors_psp" ? null : l.id,
      budget: l.programme["2027"],
      programmeAnnee: l.programme["2027"],
    }),
  );
  const saisies = [saisie as unknown as CommandePasseeKanban];
  const operations = kpiExercice(avecCommandesSaisies(registre, saisies, false), []);
  assert.deepEqual(montants(operations), pageBudget(budget));
  assert.deepEqual(montants(operations), [5000, 4200, 0, 4200]);
  // Une fois l'année importée, seul le fichier compte.
  assert.equal(kpiExercice(avecCommandesSaisies(registre, saisies, true), []).engage, 0);
});

test("budget : le total ne dépend pas de l'ordre des lignes", () => {
  const l = [5000, 6000, 1500].map((budget) => ({ ligne_budget: "565", budget }));
  assert.equal(enveloppeBudgetaire(l), 6000);
  assert.equal(enveloppeBudgetaire([...l].reverse()), 6000);
});

test("reste à facturer et solde : même tolérance partout", () => {
  assert.equal(resteAFacturer({ engage: 100, paye: 120 }), 0);
  assert.ok(estSoldee({ engage: 100, paye: 99.5 }));
  assert.ok(!estSoldee({ engage: 0, paye: 0 }));
  const etat = (engage: number, paye: number | null) =>
    deriverEtatSuiviAnnuel({ numeroCommande: "1", engage, paye });
  assert.equal(etat(100, 99.5), "terminee");
  assert.equal(etat(100, 120), "a_verifier");
  assert.equal(etat(100, 50), "en_cours");
});

test("travaux terminés : état du fichier ou commande soldée, sinon en cours", () => {
  const colonne = (etat_travaux: string | null, engage: number | null, paye: number | null) =>
    colonneDepuisExecution(
      statutExecutionDepuisCommandes([{ etat_travaux, etat_commande: null, engage, paye }], 2026),
    );
  assert.equal(colonne("Terminés", 100, null), "fin_des_travaux");
  assert.equal(colonne(null, 100, 100), "fin_des_travaux");
  assert.equal(colonne(null, 100, 20), "travaux_en_cours");
  assert.equal(colonne(null, null, null), "commande_passee");
});

test("exercice d'une ligne de suivi : colonne, puis montant, puis remarque d'import", () => {
  assert.equal(exerciceLigneSuivi({ annee_exercice: 2025, programme: { "2026": 10 } }), 2025);
  assert.equal(exerciceLigneSuivi({ programme: { "2025": 0, "2026": 10 } }), 2026);
  assert.equal(exerciceLigneSuivi({ programme: {}, remarques: "l'import annuel 2023 (x)" }), 2023);
  assert.equal(exerciceLigneSuivi({}), null);
});

test("année en cours : celle de Paris, pas celle du serveur", () => {
  assert.equal(exerciceCourant(new Date("2026-12-31T23:30:00Z")), 2027);
  assert.equal(exerciceCourant(new Date("2026-12-31T22:30:00Z")), 2026);
});
