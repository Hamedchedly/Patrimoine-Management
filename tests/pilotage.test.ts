import assert from "node:assert/strict";
import test from "node:test";

import { prevuReelParCorpsEtat, programmationSurCinqAns } from "../src/lib/pilotage/ensemble.ts";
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

test("la programmation sur 5 ans additionne les lignes PSP par année et catégorie", () => {
  const op = (origine: string, categorie: string, annees: Array<[number, number]>) =>
    ({
      identite: { origine, categorie },
      programmation: { annees: annees.map(([annee, montant]) => ({ annee, montant })) },
    }) as never;
  const r = programmationSurCinqAns(
    [
      op("psp", "GE", [
        [2027, 100],
        [2032, 9],
      ]),
      op("psp", "CP", [[2027, 50]]),
      op("hors_psp", "GT", [[2027, 999]]),
    ],
    2027,
  );
  assert.equal(r.length, 5);
  assert.deepEqual(r[0], { annee: 2027, total: 150, GE: 100, GT: 0, CP: 50 });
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
