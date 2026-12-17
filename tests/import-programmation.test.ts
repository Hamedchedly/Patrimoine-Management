import assert from "node:assert/strict";
import test from "node:test";

import * as XLSX from "xlsx";

import {
  cleOperation,
  normaliserCodeTranche,
  planifierImportProgrammation,
} from "../src/lib/psp/import.programmation.ts";
import { parseProgrammationWorkbook } from "../src/lib/psp/prep.data.ts";

const classeur = (lignes: unknown[][]): ArrayBuffer => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lignes), "Prog 2027");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return out;
};

test("normaliserCodeTranche et cleOperation", () => {
  assert.equal(normaliserCodeTranche("TR 1395"), "1395");
  assert.equal(normaliserCodeTranche(" tr1395"), "1395");
  assert.equal(
    cleOperation({
      tranche: "TR1395",
      corps_etat: "(o) Plomberie",
      nature_travaux: "Colonnes  EU",
    }),
    cleOperation({ tranche: "1395", corps_etat: "(o) plomberie", nature_travaux: "colonnes eu" }),
  );
});

test("planifierImportProgrammation : création, doublons, TR inconnue, C déduite", async () => {
  const buf = classeur([
    ["Synthèse", "", "", "", "", "", "", "", "", "", "", ""],
    [
      "TR",
      "Arl/sect",
      "ADRESSE",
      "Ville",
      "C",
      "CORPS D'ETAT",
      "Ch. Op.",
      "Ligne budgétaire",
      "NATURE TRAVAUX",
      "Remarques",
      "2027",
      "2028",
    ],
    ["1395", "", "1 rue A", "Chelles", "GE", "(o) Plomberie", "", "", "Colonnes EU", "", 35000, 0],
    [
      "TR1396",
      "",
      "2 rue B",
      "Chelles",
      "",
      "(j) Couvertures",
      "",
      "",
      "Réfection toiture",
      "",
      0,
      "12 000",
    ],
    ["1395", "", "1 rue A", "Chelles", "GE", "(o) Plomberie", "", "", "Colonnes EU", "", 1000, 0],
    ["9999", "", "", "", "GT", "(e) Divers", "", "", "Inconnue", "", 500, 0],
    ["1397", "", "", "", "GT", "(e) Divers", "", "", "Déjà là", "", 800, 0],
  ]);
  const lu = await parseProgrammationWorkbook(buf, { nom: "prog.xlsx" });
  assert.equal(lu.lignes.length, 5);

  const plan = planifierImportProgrammation({
    lignes: lu.lignes,
    existantes: [{ tranche: "1397", corps_etat: "(e) Divers", nature_travaux: "déjà là" }],
    tranchesConnues: new Set(["1395", "1396", "1397"]),
    annees: [2027, 2028, 2029, 2030, 2031],
    categorieDepuisCorps: () => "GT",
  });
  assert.deepEqual(
    plan.lignes.map((l) => [l.tranche, l.decision]),
    [
      ["1395", "creer"],
      ["1396", "creer"],
      ["1395", "doublon"],
      ["9999", "tranche_inconnue"],
      ["1397", "doublon"],
    ],
  );
  assert.equal(plan.aCreer, 2);
  assert.equal(plan.totalACreer, 47000);
  const toiture = plan.lignes[1];
  assert.equal(toiture?.categorie, "GT");
  assert.equal(toiture?.categorie_deduite, true);
  assert.deepEqual(toiture?.programme, { "2028": 12000 });
});

test("planifierImportProgrammation sans référentiel : aucune TR rejetée", async () => {
  const lu = await parseProgrammationWorkbook(
    classeur([
      ["TR", "C", "CORPS D'ETAT", "NATURE TRAVAUX", "2027"],
      ["42", "CP", "(r) Fermetures", "Portes", 100],
    ]),
  );
  const plan = planifierImportProgrammation({
    lignes: lu.lignes,
    existantes: [],
    tranchesConnues: null,
    annees: [2027],
    categorieDepuisCorps: () => "GT",
  });
  assert.equal(plan.aCreer, 1);
});
