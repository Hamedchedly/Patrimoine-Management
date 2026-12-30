import assert from "node:assert/strict";
import test from "node:test";
import { comparerFactures, etatFacture, lignesVersFactures } from "../src/lib/factures/index.ts";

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
