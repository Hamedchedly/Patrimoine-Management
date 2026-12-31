import assert from "node:assert/strict";
import { test } from "node:test";

import { anneeDuReport, estCommandeReportee, reporteeSur } from "../src/lib/psp/reports.ts";

const c = { numero_commande: "1", annee_exercice: 2026, paye: 0, etat_commande: null };
const f = (date_visa: string | null, stade = "A payer") => ({
  numero_commande: "1",
  date_visa,
  stade,
});

test("une commande 2026 sans facturation est reportée sur 2027", () => {
  assert.equal(estCommandeReportee(c, [], 2027), true);
  assert.equal(estCommandeReportee(c, [f("2026-05-02", "Annulée")], 2027), true);
  assert.equal(estCommandeReportee(c, [f("2026-05-02")], 2027), false);
  // La première semaine de janvier compte encore pour 2026.
  assert.equal(estCommandeReportee({ ...c, paye: 100 }, [f("2027-01-07")], 2027), false);
  // Facturée en 2027 : elle reste suivie dans le report.
  assert.equal(estCommandeReportee({ ...c, paye: 100 }, [f("2027-02-01")], 2027), true);
  assert.equal(estCommandeReportee({ ...c, paye: 100 }, [], 2027), false);
  assert.equal(estCommandeReportee({ ...c, etat_commande: "Annulée" }, [], 2027), false);
  assert.equal(estCommandeReportee({ ...c, annee_exercice: 2025 }, [], 2026), false);
});

test("les mentions de report se relisent", () => {
  assert.equal(anneeDuReport("Report 2026"), 2026);
  assert.equal(anneeDuReport("Reportée sur 2027"), null);
  assert.equal(reporteeSur("Matérialisée · Reportée sur 2027"), 2027);
});
