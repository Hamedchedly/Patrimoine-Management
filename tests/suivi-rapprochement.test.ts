import assert from "node:assert/strict";
import test from "node:test";

import { evaluerCorrespondance } from "../src/lib/psp/suivi.rapprochement.ts";

const operation = {
  id: "op-1",
  tranche_code: "1977",
  categorie: null,
  corps_etat: "(u) Étanchéité",
  nature_travaux: null,
  ligne_budget: null,
  origine: "PSP",
  montant_total: 10000,
  perimetres: [],
  entreprises_consultees: [],
};

const commande = {
  id: "cmd-1",
  numero_commande: "C-1",
  tranche_code: "1999",
  adresse: null,
  corps_etat: "(u) Étanchéité",
  descriptif: null,
  fournisseur: null,
  numero_fournisseur: null,
  budget: 10000,
  annee_exercice: 2026,
};

test("les conflits du moteur de rapprochement sont en UTF-8 lisible", () => {
  const liens = [
    {
      id: "l-1",
      commande_id: "cmd-1",
      psp_ligne_id: "op-2",
      methode: null,
      confiance: null,
      statut: null,
    },
  ];
  const p = evaluerCorrespondance(operation, commande, liens, []);
  const textes = [...p.conflits, ...p.raisons].join(" | ");
  assert.doesNotMatch(textes, /Ã|Â|â€/);
  assert.ok(
    p.conflits.some((c) => c.includes("TR différente")),
    textes,
  );
  assert.ok(
    p.conflits.some((c) => c.includes("déjà liée")),
    textes,
  );
  assert.notEqual(p.niveau, "AUTO");
});
