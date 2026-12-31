import assert from "node:assert/strict";
import { test } from "node:test";

import {
  fournisseursDesFactures,
  nouvellesDeSyndics,
  type Facture,
} from "../src/lib/factures/index.ts";
import { activiteParLot, lotDe, lotDuCorpsEtat } from "../src/lib/fournisseurs/lots.ts";
import { recommanderEntreprises } from "../src/lib/psp/suivi.foundation.ts";

test("lot : l'objet corrige un code vague ou faux", () => {
  assert.equal(lotDe("(e) Divers", "TRAVAUX DE PLOMBERIE LOGEMENT"), "Plomberie");
  assert.equal(
    lotDe("(z) Electricité", "Fourniture et pose de volets roulants"),
    "Menuiseries extérieures",
  );
  assert.equal(lotDe("(w) isolat extérieure", "REPRISE RESEAU VENTIL"), "Ventilation");
});

test("lot : le code décide quand l'objet ne dit rien ou désigne deux métiers", () => {
  assert.equal(lotDe("(o) Plomberie", "SINISTRE LOGEMENT"), "Plomberie");
  assert.equal(lotDe("(i) Electricité", "Éclairage des parties communes"), "Électricité");
  assert.equal(lotDe("(j) Couvertures", "POSE DE TUILES DE VENTILATION"), "Couverture et toiture");
  assert.equal(lotDe("(e) Divers", "TRAVAUX DIVERS"), "Divers");
  assert.equal(lotDe(null, null), null);
});

test("lot : les codes d'un même métier se rejoignent, un lot reste lui-même", () => {
  assert.equal(lotDuCorpsEtat("(p) Toitures"), lotDuCorpsEtat("(j) Couvertures"));
  assert.equal(lotDuCorpsEtat("(g) Halls"), lotDuCorpsEtat("(h) Cages"));
  assert.equal(lotDuCorpsEtat("(y) Amenagt ext"), "Aménagements extérieurs");
  for (const l of ["Étanchéité", "Divers", "Peinture et parties communes", "Sols et carrelage"])
    assert.equal(lotDuCorpsEtat(l), l);
  const a = activiteParLot({ corps_etat_code: "o", corps_etat_libelle: "(o) Plomberie" });
  assert.deepEqual(a, { corps_etat_code: "plomberie", corps_etat_libelle: "Plomberie" });
});

test("suggestions : une entreprise ressort sur son vrai métier", () => {
  const r = recommanderEntreprises({
    fournisseurs: [
      { id: "1", nom: "PLOMBIER" },
      { id: "2", nom: "COUVREUR" },
    ],
    historique: [
      { fournisseur_id: "1", corps_etat: "(e) Divers", objet: "PLOMBERIE", montant: 1, annee: 1 },
      { fournisseur_id: "2", corps_etat: "(p) Toitures", montant: 1, annee: 1 },
    ],
    corps_etat_operation: "(o) Plomberie",
  });
  assert.deepEqual(
    r.map((s) => [s.nom, s.commandes_corps_etat]),
    [["PLOMBIER", 1]],
  );
});

const f = (n: string, num: string, p: object = {}) =>
  ({
    numero_facture: n,
    numero_fournisseur: num,
    fournisseur: `F${num}`,
    montant: 100,
    stade: "Payée",
    date_visa: null,
    date_facture: "2026-05-01",
    numero_commande: "1",
    categorie: null,
    aPart: null,
    ...p,
  }) as unknown as Facture & { categorie: string | null; aPart: null };

test("fournisseurs des factures : secteur, repère syndic, annulées ignorées", () => {
  const r = fournisseursDesFactures([
    f("1", "10"),
    f("2", "10", { categorie: "syndic", aPart: "syndic" }),
    f("3", "20", { categorie: "syndic", aPart: "syndic", montant: 50 }),
    f("4", "30", { aPart: "autre_secteur", montant: 10 }),
    f("5", "40", { stade: "Annulée" }),
  ]);
  assert.deepEqual(
    r.map((l) => [l.cle, l.syndic, l.secteur, l.total]),
    [
      ["10", "mixte", true, 200],
      ["20", "syndic", true, 50],
      ["30", "entreprise", false, 10],
    ],
  );
});

test("import : une nouvelle facture d'un syndic est classée, pas celle d'une entreprise", () => {
  const connues = [
    f("1", "10", { categorie: "syndic" }),
    f("2", "20", { categorie: "syndic" }),
    f("3", "20"),
  ];
  assert.deepEqual(
    nouvellesDeSyndics([f("1", "10"), f("8", "10"), f("9", "20"), f("7", "30")], connues),
    ["8"],
  );
});
