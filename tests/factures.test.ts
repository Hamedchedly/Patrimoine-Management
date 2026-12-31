import assert from "node:assert/strict";
import test from "node:test";
import {
  motifAPart,
  avecFacturesVisees,
  comparerFactures,
  etatFacture,
  lignesVersFactures,
} from "../src/lib/factures/index.ts";

const entetes = [
  "FTUN_NUM",
  "TRAN_NUM",
  "CEFC_LIB_COURT",
  "FTUN_MTAPAYER",
  "FTUD_VISA",
  "FTUD_CPT",
].map((h) => `${h}.co_v_fact_ged`);

test("les factures sont lues par numéro, dates Excel comprises", () => {
  const [f] = lignesVersFactures([entetes, [2314931, 5156344, "Att. ana.", 1175.63, 46386, null]]);
  assert.equal(f!.numero_commande, "5156344");
  assert.equal(f!.date_visa, "2026-12-30");
  assert.equal(etatFacture(f!), "en_validation");
  assert.equal(etatFacture({ stade: "Saisie", date_visa: null }), "a_viser");
  assert.equal(etatFacture({ stade: "Payée", date_visa: null }), "payee");
});

test("un autre fichier est refusé", () => {
  assert.throws(() => lignesVersFactures([["A"], [1]]), /export des factures/);
});

test("un réimport compte les nouveautés et les changements de stade", () => {
  const lues = lignesVersFactures([entetes, [1, 10, "Payée", 5, null, 2026], [2, 11, "Saisie", 6]]);
  assert.deepEqual(comparerFactures(lues, [{ ...lues[0]!, stade: "Saisie" }]), {
    nouvelles: 1,
    modifiees: 1,
    inchangees: 0,
  });
});

test("une facture visée compte comme facturée, sans dépasser l'engagé", () => {
  const f = (
    numero_commande: string,
    montant: number,
    stade: string,
    date_visa: string | null,
  ) => ({
    numero_commande,
    montant,
    stade,
    date_visa,
  });
  const r = avecFacturesVisees(
    [
      { numero_commande: "1", engage: 1000, paye: null },
      { numero_commande: "2", engage: 500, paye: 100 },
      { numero_commande: "3", engage: 800, paye: null },
    ],
    [
      f("1", 600, "Att. ana.", "2026-12-30"),
      f("2", 900, "Payée", "2026-12-01"),
      f("3", 800, "Saisie", null),
      f("3", 800, "Annulée", null),
    ],
  );
  assert.deepEqual(
    r.map((c) => c.paye),
    [600, 500, null],
  );
  // Visée en totalité : travaux réalisés. Un acompte ne change pas leur état.
  assert.deepEqual(
    r.map((c) => (c as { etat_travaux?: string }).etat_travaux),
    [undefined, "Terminés", undefined],
  );
});

test("factures à part : syndic, HO, PMR et autre secteur", () => {
  const exportees = new Map([
    ["1", { nature_analytique: "HO", descriptif: "Recherche de fuite" }],
    ["2", { nature_analytique: "CP", descriptif: "Travaux d'adaptation PMR" }],
    ["3", { nature_analytique: "CP", descriptif: "Pompe de relevage" }],
  ]);
  const motif = (numero_commande: string, dansSuivi = false) =>
    motifAPart({ numero_commande }, dansSuivi, exportees);
  assert.equal(motif("1"), "HO");
  assert.equal(motif("2"), "PMR");
  assert.equal(motif("3"), null); // vraie commande manquante au suivi
  assert.equal(motif("9"), "autre_secteur");
  assert.equal(motif("9", true), null);
  assert.equal(motifAPart({ numero_commande: "9" }, false, new Map()), null);
  assert.equal(
    motifAPart({ numero_commande: "3", categorie: "syndic" }, true, exportees),
    "syndic",
  );
});
