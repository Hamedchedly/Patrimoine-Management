import assert from "node:assert/strict";
import { test } from "node:test";

import { feuilleIndices, indices } from "../src/lib/pilotage/indices.ts";
import type { LigneAnalyse } from "../src/lib/pilotage/analyse.ts";

const ligne = (p: Partial<LigneAnalyse>): LigneAnalyse =>
  ({
    annee: 2026,
    categorie: "GE",
    apart: null,
    budget: 0,
    engage: 0,
    paye: 0,
    ...p,
  }) as LigneAnalyse;

test("engagement par nature, hors programme et syndic rapportés au budget", () => {
  const i = indices(
    [
      ligne({ ligne_budget: "LB1", budget: 1000, engage: 600, paye: 200 }),
      ligne({ ligne_budget: null, cle_budget: null, engage: 100 }),
    ],
    2026,
    50,
    [
      { categorie: "syndic", montant: 80, date_facture: "2026-03-01" },
      { categorie: "syndic", montant: 999, date_facture: "2025-03-01" },
      { categorie: null, montant: 500, date_facture: "2026-03-01" },
    ],
  );
  assert.equal(i.budget, 1000);
  assert.equal(i.natures[0]!.engage, 700);
  assert.equal(i.horsProg.montant, 150);
  assert.equal(i.syndic.montant, 80);
  assert.deepEqual(feuilleIndices([i]).lignes[4]!.slice(0, 4), [2026, "Hors Prog", null, 150]);
});
