import assert from "node:assert/strict";
import test from "node:test";

import { etapesLigne, ficheCommandeIsis, prochaineEtape } from "../src/lib/kanban/etapes.ts";
import type { LigneOperation } from "../src/lib/kanban/lignes.ts";
import type { PointAvantTravaux } from "../src/lib/psp/chantier.ts";

const op = (p: Record<string, unknown> = {}, carte: Record<string, unknown> = {}): LigneOperation =>
  ({
    kind: "op",
    key: "a",
    tranche: "1426",
    adresse: "2 rue du Pressoir",
    ville: "Chelles",
    nature: "Étanchéité",
    corps_etat: "Couverture",
    ligne_budget: "565",
    cc: null,
    montant: 5000,
    entreprise: null,
    numero: null,
    engage: null,
    paye: null,
    colonne: "sans_devis",
    signaleeTerminee: false,
    carte: {
      categorie: "GE",
      devisRetenu: null,
      nb_devis_recus: 0,
      nb_demandes: 0,
      relance_necessaire: false,
      op: { consultation: { devis_retenu: null } },
      ...carte,
    },
    ...p,
  }) as unknown as LigneOperation;
const plan = (statut: PointAvantTravaux["statut"]): PointAvantTravaux[] => [
  { psp_ligne_id: "a", cle: "plan_prevention", libelle: null, statut, echeance: null, note: null },
];
const suite = (l: LigneOperation, p: PointAvantTravaux[] = []) =>
  prochaineEtape(etapesLigne(l, p, null))?.cle ?? null;

test("la prochaine étape suit l'ordre devis, plan, commande, travaux, facturation", () => {
  const retenu = { devisRetenu: { entreprise: "Dupont", montant: 4500 }, nb_devis_recus: 1 };
  assert.equal(suite(op()), "devis");
  assert.equal(suite(op({ colonne: "devis_recus" }, { nb_devis_recus: 2 })), "devis");
  assert.equal(suite(op({ colonne: "commande_a_passer" }, retenu)), "plan_prevention");
  assert.equal(suite(op({ colonne: "commande_a_passer" }, retenu), plan("fait")), "commande");
  assert.equal(suite(op({ colonne: "commande_passee" }, retenu), plan("sans_objet")), "travaux");
  const passee = op({ colonne: "commande_passee", numero: "218021", engage: 4500 }, retenu);
  assert.equal(suite(passee), "plan_prevention");
});

test("travaux terminés : seule la facturation reste à suivre", () => {
  const l = { colonne: "fin_des_travaux", numero: "218021", engage: 4500 };
  assert.equal(suite(op({ ...l, paye: 0 })), "facturation");
  assert.equal(suite(op({ ...l, paye: 4499.5 })), null);
  const etape = etapesLigne(op({ ...l, paye: 1500 }), [], null).at(-1);
  assert.equal(etape?.etat, "en_cours");
  assert.match(etape?.texte ?? "", /3\s000/);
});

test("fiche ISIS : seules les informations connues sont copiées", () => {
  const vide = ficheCommandeIsis(op());
  assert.match(vide, /Tranche : 1426/);
  assert.doesNotMatch(vide, /Entreprise|devis/);
  const complet = ficheCommandeIsis(
    op(
      {},
      {
        devisRetenu: { entreprise: "Dupont", montant: 4500 },
        op: {
          consultation: { devis_retenu: { document_reference: "D-12", date_devis: "2027-01-08" } },
        },
      },
    ),
  );
  assert.match(complet, /Entreprise : Dupont/);
  assert.match(complet, /Référence du devis : D-12\nDate du devis : 08\/01\/2027/);
});
