import assert from "node:assert/strict";
import test from "node:test";

import {
  arbitrageLigneSchema,
  comparerAvecPsp,
  decisionArbitrageSchema,
  montantsRetenus,
  preparerReport,
  resumeDecision,
  syntheseBudget,
  type ArbitrageLigne,
  type ArbitrageSecurite,
  type LignePspComparee,
} from "../src/lib/psp/arbitrages.ts";

const ligne = (p: Partial<ArbitrageLigne> = {}): ArbitrageLigne => ({
  id: "L1",
  tranche_code: "1000",
  ville: "Ville",
  corps_etat: "(p) Toitures",
  operation: "Entretien toitures",
  programme_fourni: [1000, 0, 0, 0, 0],
  programme_propose: [0, 2000, 0, 0, 0],
  programme_base: [0, 0, 3000, 0, 0],
  priorite: null,
  contexte: {},
  choix: null,
  montants: null,
  commentaire: null,
  operation_modifiee: null,
  corps_etat_modifie: null,
  priorite_modifiee: null,
  decide_le: null,
  ...p,
});
const psp = (p: Partial<LignePspComparee> = {}): LignePspComparee => ({
  id: "p1",
  tranche_code: "1000",
  corps_etat: "(p) Toitures",
  nature_travaux: "ENTRETIEN  TOITURES",
  programme: { "2027": 1000 },
  ...p,
});

test("montantsRetenus : chaque décision donne les bons montants", () => {
  const de = (choix: ArbitrageLigne["choix"]) =>
    montantsRetenus(ligne({ choix, montants: [0, 0, 0, 0, 500] }));
  assert.deepEqual(de("fournie"), [1000, 0, 0, 0, 0]);
  assert.deepEqual(de("valider"), [0, 2000, 0, 0, 0]);
  assert.deepEqual(de("clarifier"), [0, 2000, 0, 0, 0]);
  assert.deepEqual(de("ajuster"), [0, 0, 0, 0, 500]);
  assert.deepEqual(de("retirer"), [0, 0, 0, 0, 0]);
  assert.deepEqual(de("hors"), [0, 0, 0, 0, 0]);
  assert.deepEqual(de(null), [0, 0, 3000, 0, 0]);
});

test("syntheseBudget : bascule de corps d'état et sécurité à programmer", () => {
  const secu: ArbitrageSecurite = {
    id: "p0",
    tranche_code: "1000",
    ville: null,
    constat: "x",
    action: null,
    cout: null,
    porteur: null,
    statut: "à programmer",
    categorie: "GT",
    annee: 2027,
    montant: 400,
    destinataire: null,
    question: null,
    commentaire: null,
    decide_le: null,
  };
  const budget = [1000, 1000, 1000, 1000, 1000];
  const [gt, , cp] = syntheseBudget(
    [ligne({ choix: "fournie", corps_etat_modifie: "(c) Isolation" })],
    [secu, { ...secu, id: "p1", statut: "à lancer" }],
    { GT: budget, GE: budget, CP: budget },
  );
  assert.equal(gt?.retenu[0], 1400);
  assert.equal(gt?.ecart[0], 400);
  assert.equal(gt?.fourni[0], 0);
  assert.equal(cp?.retenu[0], 0);
  assert.equal(cp?.fourni[0], 1000);
});

test("comparerAvecPsp : statuts et rapprochements", () => {
  const ecarts = comparerAvecPsp(
    [
      ligne({ choix: "fournie" }),
      ligne({ id: "L2", tranche_code: "1001", choix: "retirer" }),
      ligne({ id: "L3", tranche_code: "1002", choix: "valider" }),
      ligne({ id: "L4", tranche_code: "1003", choix: "valider", operation: "Réfection" }),
      ligne({ id: "L5", tranche_code: "1004", choix: "retirer" }),
    ],
    [
      psp(),
      psp({ id: "p2", tranche_code: "1001" }),
      psp({ id: "p4", tranche_code: "1003" }),
      psp({ id: "p9", tranche_code: "2000" }),
    ],
  );
  assert.deepEqual(
    ecarts.map((e) => [e.cle, e.statut, e.aVerifier]),
    [
      ["L1", "identique", false],
      ["L2", "a_retirer_psp", false],
      ["L3", "absente_psp", false],
      ["L4", "montants", true],
      ["p9", "sans_arbitrage", false],
    ],
  );
});

test("comparerAvecPsp : une correspondance ambiguë n'est jamais retenue", () => {
  const ecarts = comparerAvecPsp(
    [
      ligne({ choix: "valider", operation: "A" }),
      ligne({ id: "L2", choix: "valider", operation: "B" }),
    ],
    [psp({ nature_travaux: "C" })],
  );
  assert.deepEqual(
    ecarts.map((e) => e.statut),
    ["absente_psp", "absente_psp", "sans_arbitrage"],
  );
});

test("preparerReport : corrige, ajoute, remet à zéro, et attend la confirmation des doutes", () => {
  const arbitrages = [
    ligne({ choix: "valider", operation_modifiee: "Toiture neuve" }),
    ligne({ id: "L2", tranche_code: "1001", choix: "retirer" }),
    ligne({ id: "L3", tranche_code: "1002", choix: "valider" }),
    ligne({ id: "L4", tranche_code: "1003", choix: "valider", operation: "Réfection" }),
  ];
  const lignes = [
    psp({ programme: { "2026": 7, "2027": 1000 } }),
    psp({ id: "p2", tranche_code: "1001" }),
    psp({ id: "p4", tranche_code: "1003" }),
    psp({ id: "p9", tranche_code: "2000" }),
  ];
  const ecarts = comparerAvecPsp(arbitrages, lignes);
  const r = preparerReport(ecarts);
  const retenu = { "2027": 0, "2028": 2000, "2029": 0, "2030": 0, "2031": 0 };
  assert.deepEqual(r.majs, [
    { id: "p1", programme: { "2026": 7, ...retenu }, nature_travaux: "Toiture neuve" },
  ]);
  assert.deepEqual(
    r.ajouts.map((a) => a.tranche_code),
    ["1002"],
  );
  assert.deepEqual(r.retraits, ["p2"]);
  assert.equal(r.ignores, 1);
  assert.deepEqual(
    preparerReport(ecarts, new Set(["L4"])).majs.map((m) => m.id),
    ["p1", "p4"],
  );
  // Une fois reportées, les opérations écartées et corrigées ne réapparaissent plus.
  const apres = comparerAvecPsp(
    arbitrages.slice(0, 2),
    lignes.slice(0, 2).map((l, i) => ({
      ...l,
      programme: i === 0 ? retenu : {},
      nature_travaux: i === 0 ? "Toiture neuve" : l.nature_travaux,
    })),
  );
  const vide = preparerReport(apres);
  assert.deepEqual([vide.majs, vide.ajouts, vide.retraits], [[], [], []]);
});

test("schémas : ajuster exige des montants positifs", () => {
  assert.equal(arbitrageLigneSchema.safeParse(ligne({ choix: "ajuster" })).success, false);
  const d = { id: "L1", choix: "ajuster", commentaire: "", operation: "A", priorite: null };
  assert.equal(decisionArbitrageSchema.safeParse({ ...d, montants: null }).success, false);
  assert.equal(
    decisionArbitrageSchema.safeParse({ ...d, montants: [-1, 0, 0, 0, 0] }).success,
    false,
  );
  const ok = decisionArbitrageSchema.parse({ ...d, montants: [500, 0, 0, 0, 0] });
  assert.match(resumeDecision(ok), /^Montants ajustés · 2027 500 €$/);
});
