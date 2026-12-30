import { test } from "node:test";
import assert from "node:assert/strict";

import { completerSuivi } from "../src/lib/travaux/suivi.export.ts";
import type { LigneBudget } from "../src/lib/travaux/repartition.ts";

const ligne = (p: Partial<LigneBudget>): LigneBudget =>
  ({
    id: "x",
    annee: 2027,
    numero: null,
    ligne_budget: null,
    travaux: null,
    axes: { tranche: "1000", charge: null },
    ...p,
  }) as LigneBudget;

test("export : commande reconnue par son numéro, ligne sans commande par sa ligne budget", () => {
  const base = { tranche: "1000", charge: "A. Exemple", debut: null, fin: null };
  const [a, b, autre] = completerSuivi(
    [
      ligne({ numero: "42" }),
      ligne({ ligne_budget: "514", travaux: "Portes" }),
      ligne({ numero: "42", annee: 2026 }),
    ],
    2027,
    [
      { ...base, numero: "42", ligne_budget: null, travaux: null, suivi: "Planifié" },
      { ...base, numero: null, ligne_budget: "514", travaux: "Portes", suivi: "Sans devis" },
    ],
    new Map([["1000", "3"]]),
  );
  assert.equal(a?.suivi, "Planifié");
  assert.equal(a?.sous_secteur, "3");
  assert.equal(b?.suivi, "Sans devis");
  assert.equal(b?.axes.charge, "A. Exemple");
  assert.equal(autre?.suivi, null);
});
