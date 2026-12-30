import { test } from "node:test";
import assert from "node:assert/strict";

import { avancement, type LigneAnalyse } from "../src/lib/pilotage/analyse.ts";
import { categorieAPart } from "../src/lib/travaux/suivi.stats.ts";
import { suggerer, suggestions } from "../src/lib/pilotage/suggestions.ts";

test("suggestions : sans doublon, début de mot d'abord, accents ignorés", () => {
  const liste = suggestions([
    ["Ville", "Épernay"],
    ["Ville", "epernay "],
    ["Travaux", "Peinture à Épernay"],
    ["Ville", null],
  ]);
  assert.equal(liste.length, 2);
  assert.deepEqual(
    suggerer(liste, "eper").map((s) => s.valeur),
    ["Épernay", "Peinture à Épernay"],
  );
  assert.deepEqual(suggerer(liste, ""), []);
  // La valeur déjà saisie en entier ne se propose plus.
  assert.equal(suggerer(liste, "épernay").length, 1);
});

test("avancement par nature : reste à commander, à facturer et dépassement", () => {
  const ligne = (p: Partial<LigneAnalyse>) =>
    ({ budget: null, engage: null, paye: null, cle_budget: null, ...p }) as LigneAnalyse;
  const [total, ge, gt] = avancement([
    ligne({ id: "1", cle_budget: "a", categorie: "GE", budget: 1000, engage: 600, paye: 200 }),
    ligne({ id: "2", cle_budget: "b", categorie: "GT", budget: 500, engage: 800, paye: 800 }),
  ]);
  assert.equal(ge!.aCommander, 400);
  assert.equal(ge!.aFacturer, 400);
  assert.equal(gt!.depassement, 300);
  assert.equal(gt!.aCommander, 0);
  assert.equal(total!.budget, 1500);
  assert.equal(total!.aFacturer, 400);
});

test("HO et PMR : à part, sauf libellé PMR posé sur une ligne budget", () => {
  assert.equal(categorieAPart({ nature_analytique: "HO" }), "HO");
  assert.equal(categorieAPart({ nature_analytique: "GE", descriptif: "Adaptation SDB" }), "PMR");
  assert.equal(
    categorieAPart({ nature_analytique: "GE", descriptif: "Rampe PMR", ligne_budget: "LB1" }),
    null,
  );
  assert.equal(categorieAPart({ nature_analytique: "GT", descriptif: "Toiture" }), null);
  const [total] = avancement([
    { id: "1", apart: "HO", categorie: null, engage: 900, cle_budget: null } as LigneAnalyse,
  ]);
  assert.equal(total!.engage, 0);
});
