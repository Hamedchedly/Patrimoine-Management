import assert from "node:assert/strict";
import test from "node:test";

import type { LotItem } from "../src/lib/adresses.ts";
import {
  completerLieu,
  construireArbre,
  lignesDuLieu,
  lotsDuLieu,
  numeroDe,
  parBatiment,
  resumerLieu,
} from "../src/lib/patrimoine.arbre.ts";
import type { LigneAnalyse } from "../src/lib/pilotage/analyse.ts";

const lot = (code: string, tranche: string, adresse: string | null, p: Partial<LotItem> = {}) =>
  ({
    code_patrimoine: code,
    tranche_code: tranche,
    adresse,
    ville: "VALMONT",
    type_lot: "2",
    batiment: "A",
    etage: "1",
    porte: "1",
    surface_utile: null,
    dpe: null,
    code_postal: null,
    locataire_nom: null,
    ...p,
  }) as LotItem;

const LOTS = [
  lot("ER.1", "1100", "10 RUE DES TILLEULS", { dpe: "D", surface_utile: 60 }),
  lot("ER.2", "1100", "2 RUE DES TILLEULS", { dpe: "C", surface_utile: 40, etage: "2" }),
  lot("ER.3", "1100", "2 RUE DES TILLEULS", { etage: null }),
  lot("ER.G4", "1100", "2 RUE DES TILLEULS", { type_lot: "GAR" }),
  lot("ER.5", "1200", "1 PLACE DU MARCHE", { ville: "MONTCLAIR" }),
  lot("ER.6", "1300", null, { ville: null }),
];
const ligne = (p: Partial<LigneAnalyse>) =>
  ({
    tranche: "1100",
    ville: "VALMONT",
    adresse: null,
    lot: null,
    importee: true,
    ...p,
  }) as LigneAnalyse;

test("l'arbre range les entrées sous leur rue, dans l'ordre des numéros", () => {
  const arbre = construireArbre(LOTS);
  assert.deepEqual(
    arbre.map((v) => [v.ville, v.nbLots, v.nbAdresses]),
    [
      ["MONTCLAIR", 1, 1],
      ["VALMONT", 4, 2],
      ["Ville inconnue", 1, 1],
    ],
  );
  const rue = arbre[1]!.tranches[0]!.rues[0]!;
  assert.equal(rue.rue, "RUE DES TILLEULS");
  assert.deepEqual(
    rue.entrees.map((e) => numeroDe(e, rue.rue)),
    ["2", "10"],
  );
  assert.equal(arbre[2]!.tranches[0]!.rues[0]!.entrees[0]!.adresse, "Adresse inconnue");
});

test("un lien qui ne porte que la tranche ou l'adresse retrouve sa place", () => {
  assert.deepEqual(completerLieu(LOTS, { tranche: "1200" }), {
    ville: "MONTCLAIR",
    tranche: "1200",
  });
  assert.deepEqual(completerLieu(LOTS, { rue: "2 RUE DES TILLEULS" }), {
    ville: "VALMONT",
    tranche: "1100",
    rue: "2 RUE DES TILLEULS",
  });
  // Liens des fiches fournisseur : ville écrite autrement, adresse abrégée ou inconnue.
  const lieu = { ville: "Valmont", tranche: "1100", rue: "10 rue des tilleuls" };
  assert.deepEqual(completerLieu(LOTS, lieu), {
    ville: "VALMONT",
    tranche: "1100",
    rue: "10 RUE DES TILLEULS",
  });
  assert.deepEqual(completerLieu(LOTS, { ...lieu, rue: "99 RUE ABSENTE" }), {
    ville: "VALMONT",
    tranche: "1100",
  });
  assert.deepEqual(completerLieu(LOTS, { tranche: "9999" }), { tranche: "9999" });
  assert.deepEqual(completerLieu(LOTS, {}), {});
});

test("le résumé compte les garages à part", () => {
  const r = resumerLieu(lotsDuLieu(LOTS, { ville: "VALMONT" }));
  assert.equal(r.logements, 3);
  assert.equal(r.garages, 1);
  assert.equal(r.adresses, 2);
  assert.deepEqual(r.surface, { moyenne: 50, renseignees: 2 });
  assert.deepEqual(r.dpe, [
    { classe: "C", nombre: 1 },
    { classe: "D", nombre: 1 },
  ]);
  assert.equal(r.sansDpe, 1);
});

test("les logements d'une entrée se lisent par bâtiment, puis par étage", () => {
  const e = lotsDuLieu(LOTS, { rue: "2 RUE DES TILLEULS" });
  assert.deepEqual(
    parBatiment(e).map((g) => [g.titre, g.lots.map((l) => l.code_patrimoine)]),
    [["Bâtiment A", ["ER.3", "ER.G4", "ER.2"]]],
  );
});

test("une adresse ne prend que les commandes qui la désignent", () => {
  const lieu = { ville: "VALMONT", tranche: "1100", rue: "2 RUE DES TILLEULS" };
  const lignes = [
    ligne({ id: "adresse", adresse: "2 rue des Tilleuls" }),
    ligne({ id: "douze", adresse: "12 RUE DES TILLEULS" }),
    ligne({ id: "autre logement", adresse: "2 RUE DES TILLEULS", lot: "ER.1" }),
    ligne({ id: "logement", lot: "ER.2" }),
    ligne({ id: "sans adresse" }),
    // Ligne programmée : l'adresse affichée est celle de la tranche, pas celle des travaux.
    ligne({ id: "programmée", adresse: "2 RUE DES TILLEULS", importee: false }),
    ligne({ id: "ailleurs", tranche: "1200" }),
  ];
  const r = lignesDuLieu(lignes, lieu, lotsDuLieu(LOTS, lieu));
  assert.deepEqual(
    r.directes.map((l) => l.id),
    ["adresse", "logement"],
  );
  assert.deepEqual(
    r.tranche.map((l) => l.id),
    ["douze", "autre logement", "sans adresse", "programmée"],
  );
  assert.equal(lignesDuLieu(lignes, { ville: "VALMONT", tranche: "1100" }, []).directes.length, 6);
});
