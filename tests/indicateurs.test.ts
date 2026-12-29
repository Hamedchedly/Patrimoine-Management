import assert from "node:assert/strict";
import test from "node:test";

import { calculerReperes, cleAdresse } from "../src/lib/travaux/indicateurs.ts";

const lot = (code: string, tranche: string, adresse: string, ville = "TORCY") => ({
  code_patrimoine: code,
  tranche_code: tranche,
  adresse,
  ville,
});
const lots = [
  lot("A", "T1", "3 Rue de la Gare"),
  lot("B", "T1", "13 Rue de la Gare"),
  lot("C", "T2", "1 Rue des Acacias", "CHELLES"),
];

test("une adresse désignée ne marque pas le numéro voisin", () => {
  const r = calculerReperes(
    lots,
    [{ tranche: "T1", adresse: "3 RUE DE LA GARE TORCY", annee: 2025, prevu: false }],
    2026,
  );
  assert.equal(r.lots["A"]?.passe, 2025);
  assert.equal(r.lots["B"], undefined);
  assert.equal(r.adresses[cleAdresse("T1", "3 Rue de la Gare")]?.passeViaTranche, false);
  assert.equal(r.tranches["T1"]?.passe, 2025);
  assert.equal(r.villes["TORCY"]?.passe, 2025);
  assert.equal(r.villes["CHELLES"], undefined);
});

test("sans lot ni adresse, toute la tranche est marquée « via la tranche »", () => {
  const r = calculerReperes(lots, [{ tranche: "T1", annee: 2026, prevu: true }], 2026);
  assert.equal(r.lots["B"]?.prevu, true);
  assert.equal(r.lots["B"]?.prevuViaTranche, true);
  assert.equal(r.tranches["T1"]?.prevuViaTranche, false);
  assert.equal(r.lots["C"], undefined);
});

test("un logement désigné reste précis et les années hors période sont ignorées", () => {
  const r = calculerReperes(
    lots,
    [
      { tranche: "T1", lot: "C", annee: 2024, prevu: false },
      { tranche: "T1", annee: 2020, prevu: false },
      { tranche: "T1", annee: 2028, prevu: true },
    ],
    2026,
  );
  assert.equal(r.lots["C"]?.passe, 2024);
  assert.equal(r.tranches["T2"]?.passe, 2024);
  assert.equal(r.tranches["T1"], undefined);
});
