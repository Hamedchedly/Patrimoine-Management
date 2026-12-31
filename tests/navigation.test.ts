import assert from "node:assert/strict";
import { test } from "node:test";

import { exerciceParDefaut } from "../src/lib/dates.ts";
import { rechercheExercice } from "../src/lib/navigation.ts";

test("l'exercice choisi suit chaque page dans ses propres paramètres", () => {
  assert.deepEqual(rechercheExercice("/", 2027), { exercice: 2027 });
  assert.deepEqual(rechercheExercice("/operations", 2027), { exercice: 2027 });
  assert.deepEqual(rechercheExercice("/dashboard-travaux", 2027), { de: 2027, a: 2027 });
  assert.equal(rechercheExercice("/adresses", 2027), null);
});

test("exercice par défaut : l'année programmée, sinon le dernier exercice commandé", () => {
  const annee = exerciceParDefaut(undefined);
  assert.equal(exerciceParDefaut({ exercice: 2020, anneeProgrammee: false }), 2020);
  assert.equal(exerciceParDefaut({ exercice: 2020, anneeProgrammee: true }), annee);
  assert.equal(exerciceParDefaut({ exercice: null, anneeProgrammee: false }), annee);
});
