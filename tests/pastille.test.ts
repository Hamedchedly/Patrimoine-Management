import assert from "node:assert/strict";
import test from "node:test";

import { pastilleDe } from "../src/lib/pilotage/pastille.ts";

const ligne = (champs: Record<string, unknown>) =>
  ({
    kind: "op",
    colonne: "commande_passee",
    signaleeTerminee: false,
    engage: 0,
    paye: 0,
    debut: null,
    fin: null,
    ...champs,
  }) as never;
const point = (cle: string, statut: string) =>
  ({ psp_ligne_id: "l", cle, statut, libelle: null, echeance: null, note: null }) as never;
const clos = [point("plan_prevention", "fait"), point("amiante", "sans_objet")];
const dates = { psp_ligne_id: "l", debut_prevu: "2027-03-01", fin_prevue: null };

test("rouge sans devis, jaune tant qu'il manque quelque chose, vert une fois planifié", () => {
  assert.equal(pastilleDe(ligne({ colonne: "sans_devis" }), [], null).couleur, "rouge");
  const manque = pastilleDe(ligne({}), [], dates);
  assert.equal(manque.couleur, "jaune");
  assert.ok(manque.manques.includes("Plan de prévention"));
  assert.equal(pastilleDe(ligne({}), clos, null).couleur, "jaune");
  assert.equal(pastilleDe(ligne({}), clos, dates).couleur, "vert");
});

test("bleu une fois réalisé, grisé une fois facturé et payé", () => {
  assert.equal(pastilleDe(ligne({ colonne: "fin_des_travaux" }), [], null).couleur, "bleu");
  assert.equal(
    pastilleDe(ligne({ colonne: "fin_des_travaux", engage: 100, paye: 100 }), [], null).couleur,
    "gris",
  );
});

test("une commande importée sans opération ne réclame que ses dates", () => {
  assert.equal(pastilleDe(ligne({ kind: "cmd", debut: "2026-02-01" }), [], null).couleur, "vert");
  assert.deepEqual(pastilleDe(ligne({ kind: "cmd" }), [], null).manques, ["Dates des travaux"]);
});

test("non réalisée : pastille à part, violette quand un devis existe", () => {
  const carte = (n: number) => ({ entreprisesConsultees: Array(n).fill({}), devisRetenu: null });
  assert.equal(
    pastilleDe(ligne({ nonRealisee: true, carte: carte(1) }), [], null).couleur,
    "violet",
  );
  assert.equal(pastilleDe(ligne({ nonRealisee: true, carte: carte(0) }), [], null).couleur, "vide");
});
