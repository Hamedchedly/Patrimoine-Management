import assert from "node:assert/strict";
import test from "node:test";
import { bornesTrimestre, engagementDe, trimestresDe } from "../src/lib/pilotage/planning.ts";

import { correspond, lignesAnalyse, parAnnee, parExercice } from "../src/lib/pilotage/analyse.ts";
import { prevuReelPar, prevuReelParCorpsEtat } from "../src/lib/pilotage/ensemble.ts";
import { placerSurAnnee } from "../src/lib/pilotage/planning.ts";
import { relancesParEntreprise } from "../src/lib/pilotage/relances.ts";
import { aFaire } from "../src/lib/pilotage/semaine.ts";

const devis = (id: string, p: Record<string, unknown> = {}) => ({
  id,
  psp_ligne_id: "l",
  fournisseur_id: "f1",
  entreprise: "Façades Test",
  statut: "demande_envoyee",
  created_at: "2026-11-01T10:00:00Z",
  date_limite_reponse: "2026-11-20",
  commentaire: null,
  ...p,
});
const operation = (id: string, liste: ReturnType<typeof devis>[], nb_commandes = 0) =>
  ({
    identite: { id, tranche: "2003" },
    programmation: { adresse: "1 RUE X", adresse_rue: null, nature: "Toiture" },
    consultation: {
      devis_retenu: null,
      entreprises: [
        {
          fournisseur_id: "f1",
          entreprise: "Façades Test",
          relance_necessaire: true,
          devis: liste,
        },
      ],
    },
    commandes: { nb_commandes },
  }) as never;

test("une entreprise reçoit une seule relance pour toutes ses demandes en retard", () => {
  const r = relancesParEntreprise(
    [
      operation("a", [devis("d1")]),
      operation("b", [devis("d2"), devis("d3", { derniere_relance_at: "2026-12-28T10:00:00Z" })]),
      operation("c", [devis("d4")], 1),
      operation("d", [devis("d5", { date_limite_reponse: "2027-02-01" })]),
    ],
    new Date("2026-12-29T12:00:00Z"),
  );
  assert.equal(r.length, 1);
  assert.deepEqual(
    r[0]?.demandes.map((d) => d.devisId),
    ["d1", "d2"],
  );
});

test("à faire : urgences, commandes, retards et factures", () => {
  const ligne = (key: string, colonne: string, engage = 0, paye = 0) =>
    ({ key, colonne, engage, paye, signaleeTerminee: false }) as never;
  const s = aFaire(
    [
      ligne("a", "commande_a_passer"),
      ligne("b", "travaux_en_cours"),
      ligne("c", "fin_des_travaux", 1000, 400),
    ],
    new Map([["a", [{ cle: "plan_prevention", niveau: "urgent", texte: "PP" }]]]),
    (cle) => (cle === "b" ? "2026-12-01" : null),
    "2026-12-29",
  );
  assert.equal(s.urgences.length, 1);
  assert.equal(s.commandesAPasser.length, 1);
  assert.equal(s.retards.length, 1);
  assert.equal(s.facturesAttendues[0]?.reste, 600);
});

test("une période est placée sur la frise de l'année, ou écartée", () => {
  assert.equal(placerSurAnnee(2027, "2026-01-01", "2026-12-31"), null);
  const p = placerSurAnnee(2027, "2026-12-01", "2027-01-31");
  assert.equal(p?.gauche, 0);
  assert.ok(p && p.large > 8 && p.large < 9);
});

test("le budget par année compte une ligne partagée une fois, année par année", () => {
  const l = (annee: number, categorie: string, lb: string, budget: number, engage = 0) =>
    ({ annee, categorie, ligne_budget: lb, cle_budget: null, budget, engage, paye: 0 }) as never;
  const lignes = [
    l(2025, "GE", "10", 100, 40),
    l(2025, "GE", "10", 100, 30),
    l(2026, "GE", "10", 80),
    l(2026, "CP", "11", 20),
  ];
  assert.deepEqual(parAnnee(lignes, "budget"), [
    { annee: 2025, total: 100, GE: 100, GT: 0, CP: 0 },
    { annee: 2026, total: 100, GE: 80, GT: 0, CP: 20 },
  ]);
  assert.equal(parAnnee(lignes, "engage")[0]?.total, 70);
});

test("la recherche ignore accents et casse et exige tous les mots", () => {
  assert.ok(correspond("ETANCHEITE reims", ["Étanchéité toiture", "Reims"]));
  assert.ok(!correspond("toiture epernay", ["Étanchéité toiture", "Reims"]));
});

test("une année au suivi importé prend les commandes, les autres la programmation", () => {
  const data = {
    commandes: [
      {
        id: "c1",
        actif: true,
        annee_exercice: 2026,
        nature_analytique: "GE",
        ligne_budget: "1",
        budget: 50,
        engage: 45,
        paye: 0,
      },
    ],
    tranchesDetails: [],
    adresseRuesParTranche: {},
    lignesSuivi: [],
    lignesProgrammation: [
      { id: "p1", categorie: "GE", programme: { "2026": 999, "2027": 70 }, origine: "preparation" },
    ],
    commandesSaisies: [],
  } as never;
  assert.deepEqual(
    parAnnee(lignesAnalyse(data), "budget").map((a) => [a.annee, a.total]),
    [
      [2026, 50],
      [2027, 70],
    ],
  );
});

test("au-delà de la limite, les petits corps d'état sont regroupés", () => {
  const l = (corps_etat: string, budget: number) =>
    ({
      corps_etat,
      budget,
      ligne_budget: corps_etat,
      cle_budget: null,
      engage: 0,
      paye: 0,
    }) as never;
  const r = prevuReelParCorpsEtat([l("a", 30), l("b", 20), l("c", 10)], 2);
  assert.deepEqual(
    r.map((x) => x.libelle),
    ["a", "Autres (2)"],
  );
});

test("planning : trimestres et dates promises", () => {
  assert.deepEqual(bornesTrimestre(2027, 2), { debut: "2027-04-01", fin: "2027-06-30" });
  assert.deepEqual(trimestresDe(2027, "2027-05-10", "2027-08-02"), [2, 3]);
  assert.deepEqual(trimestresDe(2027, "2026-05-10", "2026-06-02"), []);
  assert.equal(
    engagementDe("Programmation retenue. [Promis 2027] Confirmé le 01/12."),
    "Promis 2027 : Confirmé le 01/12.",
  );
  assert.equal(engagementDe("Programmation retenue."), null);
});

test("évolution : une ligne budget partagée compte une fois, HO et PMR restent à part", () => {
  const l = (p: Record<string, unknown>) =>
    ({
      apart: null,
      ligne_budget: null,
      cle_budget: null,
      budget: 0,
      engage: 0,
      paye: 0,
      ...p,
    }) as never;
  const lignes = [
    l({ annee: 2026, ligne_budget: "12", budget: 100, engage: 60, paye: 60, ville: "A" }),
    l({ annee: 2026, ligne_budget: "12", budget: 100, engage: 70, paye: 20, ville: "A" }),
    l({ annee: 2026, engage: 30, ville: "B" }),
    l({ annee: 2026, apart: "HO", engage: 500 }),
    l({ annee: 2025, ligne_budget: "12", budget: 80, engage: 80, paye: 80, ville: "B" }),
  ];
  assert.deepEqual(parExercice(lignes), [
    { annee: 2025, budget: 80, engage: 80, paye: 80, aFacturer: 0 },
    { annee: 2026, budget: 100, engage: 160, paye: 80, aFacturer: 80 },
  ]);
  // Répartition : les lignes hors programme n'y comptent pas.
  assert.deepEqual(
    prevuReelPar(lignes.slice(0, 3), (x: { ville: string }) => x.ville),
    [{ libelle: "A", prevu: 100, engage: 130 }],
  );
});
