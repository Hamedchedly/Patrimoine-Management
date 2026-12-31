import assert from "node:assert/strict";
import { test } from "node:test";

import { activiteRecente, prochainesEcheances } from "../src/lib/pilotage/cockpit.ts";
import type { Facture } from "../src/lib/factures/index.ts";
import type { LigneOperation } from "../src/lib/kanban/lignes.ts";
import type { SuiviOperationVue } from "../src/lib/psp/suivi.foundation.ts";

const ligne = (p: object) =>
  ({
    kind: "op",
    key: "a",
    tranche: "1100",
    nature: "Toiture",
    entreprise: null,
    colonne: "commande_passee",
    debut: null,
    fin: null,
    ...p,
  }) as unknown as LigneOperation;
const facture = (p: Partial<Facture>) =>
  ({ numero_facture: "F1", fournisseur: "ACME", montant: 100, stade: "", ...p }) as Facture;
const op = (devis: object[], commandes = 0) =>
  ({
    identite: { id: "o1", tranche: "1100" },
    programmation: { nature: "Toiture" },
    commandes: { nb_commandes: commandes },
    consultation: { devis_retenu: null, entreprises: [{ entreprise: "ACME", devis }] },
  }) as unknown as SuiviOperationVue;
const jour = { aujourdhui: "2026-12-31" };

test("échéances : travaux, réponses et factures à venir, dans l'ordre, sans le passé ni le clos", () => {
  const r = prochainesEcheances({
    ...jour,
    lignes: [
      ligne({ key: "a", debut: "2027-01-10", fin: "2027-01-20" }),
      ligne({ key: "b", debut: "2026-12-01", fin: "2026-12-30" }),
      ligne({ key: "c", debut: "2027-01-05", colonne: "fin_des_travaux" }),
      ligne({ key: "d", debut: "2027-01-05", nonRealisee: true }),
      ligne({ key: "e", debut: "2027-06-05" }),
    ],
    planning: new Map(),
    operations: [
      op([
        { id: "d1", statut: "demande_envoyee", date_limite_reponse: "2027-01-15" },
        { id: "d2", statut: "recu", date_limite_reponse: "2027-01-15" },
      ]),
    ],
    factures: [
      facture({ date_echeance: "2027-01-02" }),
      facture({ numero_facture: "F2", date_echeance: "2027-01-02", stade: "Payée" }),
    ],
  });
  assert.deepEqual(
    r.map((x) => x.cle),
    ["facture:a_viser:ACME", "debut:a", "reponse:d1", "fin:a"],
  );
});

test("échéances : une opération déjà commandée n'attend plus de réponse", () => {
  const d = [{ id: "d1", statut: "demande_envoyee", date_limite_reponse: "2027-01-15" }];
  const r = prochainesEcheances({
    ...jour,
    lignes: [],
    planning: new Map(),
    operations: [op(d, 1)],
    factures: [],
  });
  assert.equal(r.length, 0);
});

test("activité : du plus récent au plus ancien, regroupée par jour et par type, sans date future", () => {
  const r = activiteRecente({
    ...jour,
    operations: [
      op([
        { id: "d1", statut: "demande_envoyee", created_at: "2026-12-20T10:00:00Z" },
        // 23 h 30 UTC : déjà le 21 à Paris.
        { id: "d2", statut: "recu", created_at: "2026-12-20T23:30:00Z", date_devis: "2027-02-01" },
      ]),
    ],
    commandesPassees: [],
    factures: [
      facture({ date_creation: "2026-12-10" }),
      facture({ numero_facture: "F2", fournisseur: "BETA", date_creation: "2026-12-10" }),
    ],
    dernierImport: "2026-12-30T08:00:00Z",
  });
  assert.deepEqual(
    r.map((x) => [x.date, x.type, x.texte, x.detail]),
    [
      ["2026-12-30", "Import", "Suivi annuel importé", null],
      ["2026-12-21", "Devis demandé", "ACME", "1100 · Toiture"],
      ["2026-12-20", "Devis demandé", "ACME", "1100 · Toiture"],
      ["2026-12-10", "Facture", "ACME, BETA", "2 factures"],
    ],
  );
});

test("échéances : les factures d'un même fournisseur tiennent sur une ligne par état", () => {
  const f = (n: string, date: string, p: Partial<Facture> = {}) =>
    facture({ numero_facture: n, date_echeance: date, ...p });
  const r = prochainesEcheances({
    ...jour,
    lignes: [],
    planning: new Map(),
    operations: [],
    factures: [
      f("F1", "2027-01-20", { date_visa: "2026-12-20" }),
      f("F2", "2027-01-02", { date_visa: "2026-12-20", montant: 50 }),
      f("F3", "2027-01-05"),
    ],
  });
  assert.deepEqual(
    r.map((x) => [x.date, x.type, x.montant]),
    [
      ["2027-01-02", "Paiement", 150],
      ["2027-01-05", "À viser", 100],
    ],
  );
  assert.match(r[0]!.detail!, /^2 factures visées, à payer, jusqu'au 20 janv/);
});
