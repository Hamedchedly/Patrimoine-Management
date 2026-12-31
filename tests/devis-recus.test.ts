import assert from "node:assert/strict";
import test from "node:test";

import { listeOperationsMail } from "../src/lib/psp/devis.groupes.ts";
import {
  demandeOuverte,
  fichierDevisRecusSchema,
  memeEntreprise,
  proposerOperations,
  referenceOperation,
  type OperationCandidate,
} from "../src/lib/psp/devis.recus.ts";

const op = (id: string, p: Partial<OperationCandidate> = {}): OperationCandidate => ({
  id,
  tranche: "1010",
  adresse: null,
  nature: "Réfection toiture",
  demandes: [],
  ...p,
});
const A = "aaaaaa11-0000-4000-8000-000000000001";
const B = "bbbbbb22-0000-4000-8000-000000000002";
const recu = {
  entreprise: "TOITURES DUPONT",
  reference: null,
  tranche_code: null,
  travaux: null,
  objet: null,
  resume: null,
  adresse: null,
};
const demande = (statut = "demande_envoyee") => [
  { id: "d1", entreprise: "Toitures Dupont SARL", statut },
];

test("la référence envoyée dans le mail retrouve l'opération", () => {
  const mail = listeOperationsMail([
    {
      key: A,
      pspLigneId: A,
      tranche: "1010",
      adresse: null,
      corps_etat: null,
      nature: "Toiture",
    },
  ]);
  assert.match(mail, new RegExp(referenceOperation(A)));
  const [p] = proposerOperations({ ...recu, objet: `RE: ${referenceOperation(A).toLowerCase()}` }, [
    op(B),
    op(A),
  ]);
  assert.equal(p?.operation.id, A);
  assert.equal(p?.sure, true);
});

test("tranche et demande envoyée : sûr si une seule opération répond", () => {
  const un = proposerOperations({ ...recu, tranche_code: "TR 1010" }, [
    op(A, { demandes: demande() }),
    op(B),
  ]);
  assert.deepEqual([un[0]?.operation.id, un[0]?.sure, un[0]?.devisId], [A, true, "d1"]);
  const deux = proposerOperations({ ...recu, tranche_code: "1010" }, [
    op(A, { demandes: demande() }),
    op(B, { demandes: demande() }),
  ]);
  assert.equal(
    deux.some((p) => p.sure),
    false,
  );
});

test("un devis déjà reçu n'est jamais écrasé", () => {
  const [p] = proposerOperations({ ...recu, tranche_code: "1010" }, [
    op(A, { demandes: demande("recu") }),
  ]);
  assert.equal(p?.devisId, null);
  assert.equal(p?.sure, false);
});

test("memeEntreprise ignore la forme juridique, pas le nom", () => {
  assert.ok(memeEntreprise("SAS Élec Nord", "ELEC NORD"));
  assert.ok(!memeEntreprise("SARL", "SARL Dupont"));
  assert.ok(!memeEntreprise("Elec Nord", "Elec Sud"));
});

test("format de l'agent : date et montant contrôlés", () => {
  const fichier = (d: object) => ({
    format: "devis-recus",
    devis: [{ source_ref: "m1", entreprise: "X", ...d }],
  });
  assert.ok(fichierDevisRecusSchema.safeParse(fichier({ montant_ht: 1200.5 })).success);
  assert.ok(!fichierDevisRecusSchema.safeParse(fichier({ recu_le: "12/01/2027" })).success);
  assert.ok(!fichierDevisRecusSchema.safeParse(fichier({ montant_ht: "1 200" })).success);
});

test("un devis marqué reçu sans montant est complété, pas doublé", () => {
  const op = {
    id: "1",
    tranche: "1000",
    adresse: null,
    nature: null,
    demandes: [{ id: "d1", entreprise: "Entreprise Essai", statut: "recu", montant: null }],
  };
  assert.equal(demandeOuverte(op, "Entreprise Essai"), "d1");
});
