/**
 * V9.1 — ARBITRAGES de la programmation PSP 2027-2031 (module PUR, testable).
 *
 * Chaque opération a une programmation fournie, une proposition et une décision.
 * Le montant « retenu » est toujours calculé ici à partir de la décision, jamais
 * stocké. La comparaison avec la Préparation PSP est en lecture seule.
 */
import { z } from "zod";

import { normaliserCodeTranche } from "./import.programmation.ts";
import { ANNEES_PSP_OFFICIEL, type PspCategorie } from "./prep.ts";
import { categorieDepuisCorpsEtat, extraireCodeCorpsEtat } from "./prep.v7.ts";

export const CATEGORIES_ARBITRAGE: readonly PspCategorie[] = ["GT", "GE", "CP"];

export const CHOIX = ["valider", "ajuster", "fournie", "retirer", "hors", "clarifier"] as const;
export type ChoixArbitrage = (typeof CHOIX)[number];

export const CHOIX_LABELS: Record<ChoixArbitrage, string> = {
  valider: "Proposition validée",
  ajuster: "Montants ajustés",
  fournie: "Programmation fournie gardée",
  retirer: "Retirée",
  hors: "Hors de mon périmètre",
  clarifier: "À clarifier",
};

export const PRIORITES = ["P0", "P1", "P2", "P3", "P4", "P5"] as const;

const montants = z
  .array(z.number().finite().min(0).max(100_000_000))
  .length(ANNEES_PSP_OFFICIEL.length);
const texte = (max: number) => z.string().max(max);

const contexteSchema = z.object({
  justification: texte(2000).nullish(),
  calcul: texte(2000).nullish(),
  alerte: texte(2000).nullish(),
  statut: texte(200).nullish(),
  adresse: texte(4000).nullish(),
  copropriete: texte(2000).nullish(),
  sollicitations: z
    .object({
      nombre: z.number().int().min(0),
      note: z.number().int().min(0).max(5).nullish(),
      urgence: texte(100).nullish(),
      pourquoi: texte(2000).nullish(),
      motifs: z.record(texte(200), z.number()).nullish(),
      recurrences: z.array(texte(500)).nullish(),
      dejaFait: z.array(texte(1000)).nullish(),
    })
    .nullish(),
  proposition: z
    .object({ titre: texte(500), motif: texte(3000), statut: texte(50).nullish() })
    .nullish(),
});

export const arbitrageLigneSchema = z
  .object({
    id: texte(40).min(1),
    tranche_code: texte(20).min(1),
    ville: texte(200).nullable(),
    corps_etat: texte(200).min(1),
    operation: texte(1000).min(1),
    programme_fourni: montants,
    programme_propose: montants,
    programme_base: montants,
    priorite: texte(10).nullable(),
    contexte: contexteSchema,
    choix: z.enum(CHOIX).nullable(),
    montants: montants.nullable(),
    commentaire: texte(4000).nullable(),
    operation_modifiee: texte(1000).nullable(),
    corps_etat_modifie: texte(200).nullable(),
    priorite_modifiee: z.enum(PRIORITES).nullable(),
    decide_le: texte(40).nullable(),
  })
  .refine((l) => l.choix !== "ajuster" || l.montants !== null, {
    message: "Une ligne ajustée doit avoir ses montants",
  });
export type ArbitrageLigne = z.infer<typeof arbitrageLigneSchema>;

export const arbitrageSecuriteSchema = z.object({
  id: texte(40).min(1),
  tranche_code: texte(20).min(1),
  ville: texte(200).nullable(),
  constat: texte(1000).min(1),
  action: texte(1000).nullable(),
  cout: z.number().min(0).nullable(),
  porteur: texte(200).nullable(),
  statut: texte(100).nullable(),
  categorie: z.enum(["GE", "GT", "CP"]).nullable(),
  annee: z.number().int().min(2000).max(2100).nullable(),
  montant: z.number().min(0).nullable(),
  destinataire: texte(200).nullable(),
  question: texte(2000).nullable(),
  commentaire: texte(4000).nullable(),
  decide_le: texte(40).nullable(),
});
export type ArbitrageSecurite = z.infer<typeof arbitrageSecuriteSchema>;

export const arbitrageJournalSchema = z.object({
  id: texte(80).min(1),
  survenu_le: texte(40),
  objet: texte(1000),
  detail: texte(6000),
});
export type ArbitrageJournal = z.infer<typeof arbitrageJournalSchema>;

const budgetsSchema = z.object({ GT: montants, GE: montants, CP: montants });
export type BudgetsArbitrage = z.infer<typeof budgetsSchema>;

/** Fichier de reprise (JSON) lu par le bouton « Importer les arbitrages ». */
export const fichierArbitragesSchema = z.object({
  format: z.literal("arbitrages-psp"),
  version: z.literal(1),
  annees: z.array(z.number()).refine((a) => a.join() === ANNEES_PSP_OFFICIEL.join(), {
    message: `Les années attendues sont ${ANNEES_PSP_OFFICIEL.join(", ")}`,
  }),
  budgets: budgetsSchema,
  lignes: z.array(arbitrageLigneSchema).min(1).max(2000),
  securite: z.array(arbitrageSecuriteSchema).max(500),
  journal: z.array(arbitrageJournalSchema).max(5000),
});
export type FichierArbitrages = z.infer<typeof fichierArbitragesSchema>;

/** Décision saisie à l'écran. */
export const decisionArbitrageSchema = z
  .object({
    id: texte(40).min(1),
    choix: z.enum(CHOIX),
    montants: montants.nullable(),
    commentaire: texte(4000),
    operation: texte(1000).trim().min(1),
    priorite: z.enum(PRIORITES).nullable(),
  })
  .refine((d) => d.choix !== "ajuster" || d.montants !== null, {
    message: "Indiquez les montants par année",
  });
export type DecisionArbitrage = z.infer<typeof decisionArbitrageSchema>;

const somme = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0);
const vide = (): number[] => ANNEES_PSP_OFFICIEL.map(() => 0);

export const corpsRetenu = (l: ArbitrageLigne): string => l.corps_etat_modifie ?? l.corps_etat;
export const categorieRetenue = (l: ArbitrageLigne): PspCategorie =>
  categorieDepuisCorpsEtat(corpsRetenu(l));
export const operationRetenue = (l: ArbitrageLigne): string => l.operation_modifiee ?? l.operation;
export const prioriteRetenue = (l: ArbitrageLigne): string | null =>
  l.priorite_modifiee ?? l.priorite;
export const totalMontants = somme;

/** Montants retenus par année, déduits de la décision. */
export const montantsRetenus = (
  l: Pick<
    ArbitrageLigne,
    "choix" | "montants" | "programme_fourni" | "programme_propose" | "programme_base"
  >,
): number[] => {
  switch (l.choix) {
    case "retirer":
    case "hors":
      return vide();
    case "fournie":
      return l.programme_fourni;
    case "ajuster":
      return l.montants ?? l.programme_base;
    case "valider":
    case "clarifier":
      return l.programme_propose;
    case null:
      return l.programme_base;
  }
};

/** Un constat de sécurité ne pèse sur le budget que s'il est « à programmer ». */
export const securiteProgrammee = (s: ArbitrageSecurite): boolean =>
  s.statut === "à programmer" && (s.montant ?? 0) > 0 && s.categorie !== null && s.annee !== null;

export type SyntheseCategorie = {
  categorie: PspCategorie;
  budget: number[];
  fourni: number[];
  retenu: number[];
  /** retenu − budget : positif = au-dessus. */
  ecart: number[];
};

export const syntheseBudget = (
  lignes: ArbitrageLigne[],
  securite: ArbitrageSecurite[],
  budgets: BudgetsArbitrage,
): SyntheseCategorie[] =>
  CATEGORIES_ARBITRAGE.map((categorie) => {
    const fourni = vide();
    const retenu = vide();
    for (const l of lignes) {
      // La programmation fournie reste comptée dans sa catégorie d'origine.
      if (categorieDepuisCorpsEtat(l.corps_etat) === categorie)
        l.programme_fourni.forEach((v, i) => (fourni[i] = (fourni[i] ?? 0) + v));
      if (categorieRetenue(l) === categorie)
        montantsRetenus(l).forEach((v, i) => (retenu[i] = (retenu[i] ?? 0) + v));
    }
    for (const s of securite) {
      const i = ANNEES_PSP_OFFICIEL.findIndex((a) => a === s.annee);
      if (securiteProgrammee(s) && s.categorie === categorie && i >= 0)
        retenu[i] = (retenu[i] ?? 0) + (s.montant ?? 0);
    }
    const budget = budgets[categorie];
    return {
      categorie,
      budget,
      fourni,
      retenu,
      ecart: retenu.map((v, i) => v - (budget[i] ?? 0)),
    };
  });

// ── Comparaison avec la Préparation PSP (lecture seule) ─────────────────────────

export type LignePspComparee = {
  id: string;
  tranche_code: string;
  corps_etat: string | null;
  nature_travaux: string | null;
  programme: Record<string, number>;
};

export type StatutEcart =
  "identique" | "montants" | "absente_psp" | "a_retirer_psp" | "sans_arbitrage";

export const STATUT_ECART_LABELS: Record<StatutEcart, string> = {
  montants: "Montants différents",
  absente_psp: "Absente de la Préparation PSP",
  a_retirer_psp: "Écartée ici, encore dans la PSP",
  sans_arbitrage: "Dans la PSP, sans arbitrage",
  identique: "Identique",
};

export type EcartPsp = {
  cle: string;
  statut: StatutEcart;
  /** Rapprochement sur la tranche et le corps d'état seulement : intitulés différents. */
  aVerifier: boolean;
  arbitrage: ArbitrageLigne | null;
  psp: LignePspComparee | null;
  retenu: number[];
  programmePsp: number[];
};

const normaliserIntitule = (v: string | null | undefined): string =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Rapproche en deux passes : 1) même tranche et même intitulé (d'origine ou
 * modifié) ; 2) même tranche et même corps d'état, uniquement s'il ne reste
 * qu'un candidat de chaque côté. Aucune correspondance ambiguë n'est retenue.
 */
export const comparerAvecPsp = (lignes: ArbitrageLigne[], psp: LignePspComparee[]): EcartPsp[] => {
  const libres = new Set(psp);
  const paires = new Map<ArbitrageLigne, { psp: LignePspComparee; aVerifier: boolean }>();
  const memeTranche = (l: ArbitrageLigne, p: LignePspComparee) =>
    normaliserCodeTranche(l.tranche_code) === normaliserCodeTranche(p.tranche_code);
  const memeCorps = (l: ArbitrageLigne, p: LignePspComparee) => {
    const code = extraireCodeCorpsEtat(p.corps_etat);
    return (
      code !== null && [l.corps_etat, corpsRetenu(l)].some((c) => extraireCodeCorpsEtat(c) === code)
    );
  };
  const memeIntitule = (l: ArbitrageLigne, p: LignePspComparee) => {
    const n = normaliserIntitule(p.nature_travaux);
    return n !== "" && [l.operation, operationRetenue(l)].some((o) => normaliserIntitule(o) === n);
  };

  const associer = (
    test: (l: ArbitrageLigne, p: LignePspComparee) => boolean,
    aVerifier: boolean,
  ) => {
    const restantes = lignes.filter((l) => !paires.has(l));
    const candidats = [...libres];
    for (const l of restantes) {
      const trouves = candidats.filter((p) => test(l, p));
      const seul = trouves[0];
      if (trouves.length !== 1 || !seul) continue;
      if (restantes.filter((autre) => test(autre, seul)).length !== 1) continue;
      paires.set(l, { psp: seul, aVerifier });
      libres.delete(seul);
    }
  };
  associer((l, p) => memeTranche(l, p) && memeIntitule(l, p) && memeCorps(l, p), false);
  associer((l, p) => memeTranche(l, p) && memeIntitule(l, p), false);
  associer((l, p) => memeTranche(l, p) && memeCorps(l, p), true);

  const annuel = (p: LignePspComparee): number[] =>
    ANNEES_PSP_OFFICIEL.map((a) => Number(p.programme[String(a)] ?? 0));
  const ecarts: EcartPsp[] = [];
  for (const l of lignes) {
    const paire = paires.get(l);
    const retenu = montantsRetenus(l);
    const ecartee = l.choix === "retirer" || l.choix === "hors";
    // Écartée et absente de la PSP : les deux sont d'accord, rien à signaler.
    if (!paire && (ecartee || somme(retenu) === 0)) continue;
    const programmePsp = paire ? annuel(paire.psp) : vide();
    const statut: StatutEcart = !paire
      ? "absente_psp"
      : ecartee && somme(programmePsp) > 0
        ? "a_retirer_psp"
        : retenu.join() === programmePsp.join()
          ? "identique"
          : "montants";
    ecarts.push({
      cle: l.id,
      statut,
      aVerifier: paire?.aVerifier ?? false,
      arbitrage: l,
      psp: paire?.psp ?? null,
      retenu,
      programmePsp,
    });
  }
  for (const p of libres)
    ecarts.push({
      cle: p.id,
      statut: "sans_arbitrage",
      aVerifier: false,
      arbitrage: null,
      psp: p,
      retenu: vide(),
      programmePsp: annuel(p),
    });
  return ecarts;
};

// ── Report des arbitrages dans la Préparation PSP ───────────────────────────────

export type ReportPsp = {
  /** Lignes existantes à corriger : montants, intitulé ou corps d'état retenus. */
  majs: Array<{
    id: string;
    programme: Record<string, number>;
    nature_travaux?: string;
    corps_etat?: string;
  }>;
  ajouts: Array<{
    tranche_code: string;
    corps_etat: string;
    nature_travaux: string;
    programme: Record<string, number>;
  }>;
  /** Opérations écartées : remises à zéro, jamais supprimées (leurs devis restent). */
  retraits: string[];
  /** Rapprochements incertains non cochés : laissés tels quels. */
  ignores: number;
};

const enProgramme = (valeurs: number[], base: Record<string, number> = {}) => ({
  ...base,
  ...Object.fromEntries(ANNEES_PSP_OFFICIEL.map((a, i) => [String(a), valeurs[i] ?? 0])),
});

/** Prépare le report. Un rapprochement « à vérifier » n'est repris que s'il est confirmé. */
export const preparerReport = (
  ecarts: EcartPsp[],
  confirmes: ReadonlySet<string> = new Set(),
): ReportPsp => {
  const r: ReportPsp = { majs: [], ajouts: [], retraits: [], ignores: 0 };
  for (const e of ecarts) {
    const l = e.arbitrage;
    if (!l) continue;
    if (!e.psp) {
      if (e.statut === "absente_psp")
        r.ajouts.push({
          tranche_code: l.tranche_code,
          corps_etat: corpsRetenu(l),
          nature_travaux: operationRetenue(l),
          programme: enProgramme(e.retenu),
        });
      continue;
    }
    const nature = l.operation_modifiee ?? e.psp.nature_travaux;
    const corps = l.corps_etat_modifie ?? e.psp.corps_etat;
    const memeTexte = nature === e.psp.nature_travaux && corps === e.psp.corps_etat;
    if (e.statut === "identique" && (memeTexte || somme(e.retenu) === 0)) continue;
    if (e.aVerifier && !confirmes.has(e.cle)) {
      r.ignores += 1;
      continue;
    }
    if (e.statut === "a_retirer_psp") r.retraits.push(e.psp.id);
    else
      r.majs.push({
        id: e.psp.id,
        programme: enProgramme(e.retenu, e.psp.programme),
        ...(nature && nature !== e.psp.nature_travaux ? { nature_travaux: nature } : {}),
        ...(corps && corps !== e.psp.corps_etat ? { corps_etat: corps } : {}),
      });
  }
  return r;
};

/** Texte du journal pour une décision. */
export const resumeDecision = (d: DecisionArbitrage): string => {
  const parts: string[] = [CHOIX_LABELS[d.choix]];
  if (d.choix === "ajuster" && d.montants) {
    const annees = ANNEES_PSP_OFFICIEL.flatMap((a, i) =>
      d.montants?.[i] ? [`${a} ${d.montants[i].toLocaleString("fr-FR")} €`] : [],
    );
    parts.push(annees.join(", ") || "0 €");
  }
  if (d.commentaire.trim()) parts.push(d.commentaire.trim());
  return parts.join(" · ");
};
