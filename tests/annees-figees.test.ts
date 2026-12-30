import assert from "node:assert/strict";
import test from "node:test";

import {
  ajoutHorsProgramme,
  demandeHorsProgramme,
  tranchesGardees,
} from "../src/lib/psp/annees.figees.ts";
import {
  ENTETES_EXPORT_XLSX,
  PSP_ANNEES,
  construireProgrammeDepuisSaisie,
} from "../src/lib/psp/prep.ts";

const reference = {
  date: "2027-01-01",
  lignes: [
    { id: "a", tranche: "1", nature: "VMC", programme: { "2028": 100 } },
    { id: "b", tranche: "1", nature: "Peinture", programme: { "2028": 50 } },
    { id: "c", tranche: "2", nature: "Façade", programme: { "2028": 80 } },
    { id: "d", tranche: "3", nature: "Porte", programme: { "2028": 10 } },
  ],
};

test("tranches gardées : une tranche reste gardée tant qu'une opération y est programmée", () => {
  const r = tranchesGardees(
    reference,
    [
      { id: "a", tranche: "1", nature_travaux: "VMC", programme: { "2028": 120 } },
      { id: "c", tranche: "2", nature_travaux: "Façade", programme: { "2028": 0, "2030": 80 } },
      { id: "e", tranche: "10", nature_travaux: "Gaz", programme: { "2028": 5 } },
    ],
    2028,
  );
  assert.deepEqual(r, {
    total: 3,
    gardees: 1,
    sorties: [
      { tranche: "2", operations: ["Façade : programmée en 2030"] },
      { tranche: "3", operations: ["Porte : retirée"] },
    ],
    entrees: ["10"],
  });
  assert.equal(tranchesGardees(null, [], 2028), null);
});

test("nouvelle demande : hors programme si l'année est en cours ou figée", () => {
  assert.equal(demandeHorsProgramme(2027, 2027, []), true);
  assert.equal(demandeHorsProgramme(2027, 2026, [2027]), true);
  assert.equal(demandeHorsProgramme(2028, 2027, [2027]), false);
  // 2027 est arrêtée dès 2026 : tout ajout y est hors programme.
  assert.equal(demandeHorsProgramme(2027, 2026, []), true);
  assert.equal(ajoutHorsProgramme({ "2027": 2000 }), true);
  assert.equal(ajoutHorsProgramme({ "2027": 0, "2029": 2000 }), false);
});

test("2032 se prépare sans entrer dans l'export officiel à 13 colonnes", () => {
  assert.equal(PSP_ANNEES.at(-1), 2032);
  assert.equal(ENTETES_EXPORT_XLSX.length, 13);
  assert.equal(ENTETES_EXPORT_XLSX.at(-1), "2031");
  assert.equal(construireProgrammeDepuisSaisie([1, 2, 3, 4, 5, 6])["2032"], 6);
});
