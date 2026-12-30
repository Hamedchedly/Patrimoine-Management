import assert from "node:assert/strict";
import test from "node:test";

import { lienCourrier, texteCourrier } from "../src/lib/pilotage/courriers.ts";
import { suiviEntreprises } from "../src/lib/pilotage/entreprises.ts";

test("le courrier liste les travaux et met la responsable en copie", () => {
  const { sujet, corps } = texteCourrier(2027, "A", "Camille", [
    {
      sousSecteur: "A",
      cc: null,
      tranche: "1401",
      adresse: "1 rue X",
      ville: "Reims",
      nature: "Volets",
      debut: "2027-03-01",
      fin: null,
    },
  ]);
  assert.match(corps, /Tranche 1401, 1 rue X, Reims : Volets \(du 01\/03\/2027\)/);
  const { href, complet } = lienCourrier(
    {
      sous_secteur: "A",
      charge_nom: null,
      charge_email: "c@exemple.fr",
      responsable_nom: null,
      responsable_email: "r@exemple.fr",
    },
    sujet,
    corps,
  );
  assert.ok(href.startsWith("mailto:c%40exemple.fr?"));
  assert.ok(href.includes("cc=r%40exemple.fr") && complet);
});

test("suivi par entreprise : reste à facturer et factures échues", () => {
  const [e] = suiviEntreprises(
    [{ entreprise: "Toit SA", numero_commande: "1", engage: 100, paye: 40 } as never],
    [
      {
        fournisseur: "TOIT SA",
        stade: "Saisie",
        date_visa: null,
        date_echeance: "2026-01-01",
        montant: 60,
      } as never,
    ],
    "2026-12-30",
  );
  assert.deepEqual(
    [e?.commandes, e?.reste, e?.aViser, e?.echues, e?.montantEchu],
    [1, 60, 1, 1, 60],
  );
});
