import assert from "node:assert/strict";
import test from "node:test";

import { calculerAlertes, commandesHorsSuivi } from "../src/lib/pilotage/alertes.ts";

const l = (champs: Record<string, unknown>) =>
  ({
    id: "x",
    annee: 2026,
    tranche: "1400",
    libelle: "Volets",
    corps_etat: null,
    ligne_budget: null,
    numero_commande: null,
    budget: 0,
    engage: 0,
    paye: 1,
    ...champs,
  }) as never;

test("montants différents et dépassement d'une même ligne budget", () => {
  const a = calculerAlertes(
    [
      l({ id: "a", ligne_budget: "5", numero_commande: "1", budget: 1000, engage: 900 }),
      l({ id: "b", ligne_budget: "5", numero_commande: "2", budget: 2000, engage: 1500 }),
    ],
    [],
    2026,
  );
  assert.deepEqual(
    a.map((x) => x.type),
    ["montants", "depassement"],
  );
});

test("une ligne sans commande est signalée une fois : doublon ou non commandée", () => {
  const a = calculerAlertes(
    [
      l({ id: "a", budget: 500 }),
      l({ id: "b", numero_commande: "9", engage: 400 }),
      l({ id: "c", libelle: "Toiture", budget: 800 }),
      l({ id: "d", annee: 2028, libelle: "Futur", budget: 800 }),
    ],
    [],
    2026,
  );
  assert.deepEqual(
    a.map((x) => x.cle),
    ["doublon:a", "non_commandee:c"],
  );
});

test("factures à viser et commandes inconnues", () => {
  const f = (numero_facture: string, etat: string, connue: boolean) =>
    ({ numero_facture, etat, connue, montant: 1, date_echeance: null }) as never;
  const a = calculerAlertes(
    [],
    [f("1", "a_viser", true), f("2", "en_validation", false), f("3", "payee", false)],
    2026,
  );
  assert.deepEqual(
    a.map((x) => x.cle),
    // Payée ou non, une commande absente du suivi est signalée.
    ["a_viser:1", "sans_commande:2", "sans_commande:3"],
  );
});

test("une commande sans facture reste en alerte, même ancienne si elle est encore engagée", () => {
  const sans = (id: string, champs: Record<string, unknown>) =>
    l({ id, numero_commande: id, paye: 0, libelle: id, ...champs });
  const a = calculerAlertes(
    [
      sans("1", { engage: 500 }),
      sans("2", { annee: 2023 }),
      sans("3", { annee: 2023, engage: 100 }),
      sans("4", { annee: 2027, engage: 100 }),
    ],
    [],
    2026,
  );
  assert.deepEqual(
    a.map((x) => [x.cle, x.persiste]),
    [
      ["sans_facture:1", true],
      ["sans_facture:3", true],
    ],
  );
});

test("une commande de l'export absente du suivi est signalée, avec sa facture une seule fois", () => {
  const c = (numero: string, champs: Record<string, unknown> = {}) => ({
    numero,
    nature: "CP",
    descriptif: "Toiture",
    tranche: null,
    montant: 100,
    etat: null,
    date: "Mon Apr 20 2026 23:59:39 GMT+0200",
    importe_le: "2026-12-30",
    ...champs,
  });
  const jour = new Date("2026-12-31");
  const hors = commandesHorsSuivi(
    [
      c("1"),
      c("2"),
      c("3", { nature: "HO" }),
      c("4", { etat: "Annulée" }),
      c("5", { descriptif: "Travaux d'adaptation PMR" }),
      c("6", { date: "Mon Apr 14 2025 10:00:00 GMT+0200" }),
    ],
    new Set(["2"]),
    jour,
  );
  assert.deepEqual(
    hors.map((x) => [x.numero, x.attendue]),
    [
      ["1", true],
      ["3", false],
      ["4", false],
      ["5", false],
    ],
  );
  const f = (numero_facture: string, numero_commande: string) =>
    ({
      numero_facture,
      numero_commande,
      etat: "payee",
      connue: false,
      montant: 1,
      date_echeance: null,
      date_facture: "2026-05-01",
    }) as never;
  const a = calculerAlertes([], [f("F1", "1"), f("F3", "3"), f("F9", "9")], 2026, hors, jour);
  assert.deepEqual(
    a.map((x) => x.cle),
    ["absente_suivi:1", "sans_commande:F9"],
  );
  assert.match(a[0]!.detail, /facture F1/);
});
