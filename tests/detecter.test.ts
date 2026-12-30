import assert from "node:assert/strict";
import test from "node:test";

import { detecterType } from "../src/lib/imports/detecter.ts";

test("chaque export est reconnu à ses en-têtes", () => {
  assert.equal(detecterType([["FTUN_NUM.co_v_fact_ged", "TRAN_NUM"]]), "factures");
  assert.equal(detecterType([[], ["SECT.ANA_SUIVTRXSECT"]]), "suivi");
  assert.equal(detecterType([["COMN_NUM", "COMC_NOLIG"]]), "commandes");
  assert.equal(detecterType([["TRANCHE", "TYPE DU LOT"]]), "patrimoine");
  assert.equal(detecterType([["", "No  commande"]]), "suivi");
  assert.equal(detecterType([[1, 2, 3, 4, "S11", 1400, 0, 0, "GE"]]), "suivi");
  assert.equal(detecterType([["Bonjour"]]), null);
});
