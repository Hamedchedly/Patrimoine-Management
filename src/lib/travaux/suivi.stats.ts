/**
 * V8.16 — Statistiques du suivi annuel (KPI + barres par catégorie GT/GE/CP).
 * Fonctions PURES et testables — aucun accès base, aucun MOCK.
 *
 * Règles (alignées sur l'outil d'export de l'utilisateur, référence 2023) :
 *  · lignes = commandes de l'exercice + lignes suivi (sans commande) de l'exercice ;
 *  · « programmé » = ligne portant une ligne budgétaire (LB) ; « hors programmation » = sans LB ;
 *  · enveloppe budgétaire = somme du budget par LB DISTINCTE (V8.15) ;
 *  · % engagé programmé vs budget = engagé programmé ÷ enveloppe ;
 *  · % engagé total vs budget = engagé (programmé + hors) ÷ enveloppe ;
 *  · % payé vs engagé = payé ÷ engagé (global + par segment) ;
 *  · % hors budget = engagé hors programmation ÷ enveloppe ;
 *  · barre par catégorie : 100 % = enveloppe budgétaire ; segments programmé + hors prog +
 *    reste TOUJOURS à l'intérieur. Reste = budget − engagé total (programmé + hors prog) ;
 *    overrun = engagé total au-delà de l'enveloppe (dépassement).
 */
import { detecterPmr } from "../psp/validation.ts";

export const CATEGORIES_A_PART = ["HO", "PMR"] as const;
export type CategorieAPart = (typeof CATEGORIES_A_PART)[number];

/**
 * Honoraires (HO) et adaptations PMR : catégories indépendantes, sans ligne budget. Elles ne
 * comptent pas dans GE, GT et CP et ne sont pas à rapprocher. Un libellé « PMR » ne suffit
 * pas quand la ligne porte un numéro de ligne budget : elle reste dans ce budget.
 */
export const categorieAPart = (l: {
  nature_analytique?: string | null;
  descriptif?: string | null;
  ligne_budget?: string | null;
}): CategorieAPart | null => {
  const nature = l.nature_analytique?.trim().toUpperCase();
  if (nature === "HO" || nature === "PMR") return nature;
  if (l.ligne_budget) return null;
  const libelle = (l.descriptif ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ");
  return detecterPmr(libelle) ? "PMR" : null;
};

export type LigneStatsSuivi = {
  descriptif?: string | null;
  nature_analytique?: string | null;
  ligne_budget?: string | null;
  /** Ligne programmée sans numéro de ligne budgétaire : identifiant qui en tient lieu. */
  cle_budget?: string | null;
  engage?: number | null;
  paye?: number | null;
  budget?: number | null;
};

export type CatStatsSuivi = {
  code: "GT" | "GE" | "CP";
  budget: number;
  prog: number;
  hors: number;
  engage: number;
  paye: number;
  aFacturer: number;
  reste: number;
  overrun: number;
  nbProg: number;
  nbHors: number;
  nbSuivi: number;
};

export type StatsSuiviAnnuel = {
  engage: number;
  paye: number;
  aFacturer: number;
  pct: number;
  pctTotal: number;
  pctPaye: number;
  pctHorsBudget: number;
  pctPayeProg: number;
  pctPayeHors: number;
  budgetTotal: number;
  engProg: number;
  engHors: number;
  nProg: number;
  nHors: number;
  nProgCmd: number;
  nProgSuivi: number;
  cat: CatStatsSuivi[];
};

export type AlerteLb = {
  ligne_budget: string;
  /** Valeurs de budget distinctes portées par les lignes de cette LB (triées croissant). */
  budgets: number[];
  nbLignes: number;
};

/**
 * Détecte les lignes budgétaires INCOHÉRENTES : une même LB portée par plusieurs lignes
 * avec des budgets DIFFÉRENTS (ex. LB 565 : 5 000 € sur une commande et 6 000 € sur une
 * autre). L'enveloppe (LB distinctes) n'est alors pas déterministe — on ALERTE l'utilisateur
 * plutôt que de choisir une valeur arbitraire ; la correction se fera au prochain import.
 */
export const detecterLBIncoherentes = (
  lignes: Array<{ ligne_budget?: string | null; budget?: number | null }>,
): AlerteLb[] => {
  const parLB = new Map<string, number[]>();
  for (const r of lignes) {
    const lb = (r.ligne_budget ?? "").trim();
    if (!lb) continue;
    const b = Number(r.budget) || 0;
    const arr = parLB.get(lb) ?? [];
    if (!arr.includes(b)) arr.push(b);
    parLB.set(lb, arr);
  }
  return [...parLB.entries()]
    .filter(([, budgets]) => budgets.length > 1)
    .map(([ligne_budget, budgets]) => ({
      ligne_budget,
      budgets: [...budgets].sort((a, b) => a - b),
      nbLignes: lignes.filter((r) => (r.ligne_budget ?? "").trim() === ligne_budget).length,
    }));
};

/** Ligne programmée qui n'a pas été faite : la remarque commence par « Non réalisée ». */
export const estNonRealisee = (remarques: string | null | undefined): boolean =>
  /^\s*non réalisée/i.test(remarques ?? "");

/** Ligne budgétaire, ou identifiant de la ligne programmée. Vide = hors programme. */
export const cleBudget = (r: {
  ligne_budget?: string | null;
  cle_budget?: string | null;
}): string => (r.ligne_budget ?? "").trim() || (r.cle_budget ?? "");

const somme = (valeurs: Array<number | null | undefined>) =>
  valeurs.reduce<number>((s, v) => s + (v ?? 0), 0);
const eng = (rows: LigneStatsSuivi[]) => somme(rows.map((r) => r.engage));
const pay = (rows: LigneStatsSuivi[]) => somme(rows.map((r) => r.paye));

/**
 * BUDGET : une ligne budgétaire partagée par plusieurs commandes compte UNE fois. Si ses lignes
 * portent des montants différents, le plus élevé est retenu (le total ne dépend donc pas de
 * l'ordre de lecture) et `detecterLBIncoherentes` le signale.
 */
export const enveloppeBudgetaire = (
  rows: Array<Pick<LigneStatsSuivi, "ligne_budget" | "cle_budget" | "budget">>,
): number => {
  const parLB = new Map<string, number>();
  for (const r of rows) {
    const lb = cleBudget(r);
    if (lb) parLB.set(lb, Math.max(parLB.get(lb) ?? 0, r.budget ?? 0));
  }
  return somme([...parLB.values()]);
};

/** Écart d'arrondi toléré (en euros) entre l'engagé et le payé. */
export const ECART_ARRONDI = 1;

/** RESTE À FACTURER d'une ligne : engagé moins payé, jamais négatif. */
export const resteAFacturer = (l: Pick<LigneStatsSuivi, "engage" | "paye">): number =>
  Math.max(0, (l.engage ?? 0) - (l.paye ?? 0));

/** SOLDÉE : quelque chose est engagé et il ne reste rien à facturer. */
export const estSoldee = (l: Pick<LigneStatsSuivi, "engage" | "paye">): boolean =>
  (l.engage ?? 0) > 0 && resteAFacturer(l) <= ECART_ARRONDI;

/** Budget, engagé, facturé et reste à facturer d'un ensemble de lignes : partout ce calcul. */
export const totaliser = (lignes: LigneStatsSuivi[]) => ({
  budget: enveloppeBudgetaire(lignes),
  engage: eng(lignes),
  facture: pay(lignes),
  reste: somme(lignes.map(resteAFacturer)),
});

/**
 * EXERCICE d'une ligne du suivi annuel sans commande : colonne dédiée, sinon année portant un
 * montant, sinon année de l'import notée dans la remarque.
 */
export const exerciceLigneSuivi = (ligne: {
  annee_exercice?: number | null;
  programme?: Record<string, number> | null;
  remarques?: string | null;
}): number | null => {
  if (ligne.annee_exercice) return Number(ligne.annee_exercice);
  const annees = Object.entries(ligne.programme ?? {})
    .filter(([, montant]) => Number(montant) > 0)
    .map(([annee]) => Number(annee));
  if (annees.length > 0) return Math.max(...annees);
  const m = /import annuel\s+(\d{4})/i.exec(ligne.remarques ?? "");
  return m ? Number(m[1]) : null;
};

/**
 * KPI + barres du suivi annuel. `commandes` = lignes commande de l'exercice ;
 * `suivi` = lignes annuelles sans commande de l'exercice (déjà filtrées par année).
 */
export const calculerStatsSuiviAnnuel = (
  commandes: LigneStatsSuivi[],
  suivi: LigneStatsSuivi[],
): StatsSuiviAnnuel => {
  // HO et PMR sont à part : hors des budgets GE, GT et CP.
  const lignes = [...commandes, ...suivi].filter((r) => !categorieAPart(r));
  const prog = lignes.filter((r) => !!cleBudget(r));
  const hors = lignes.filter((r) => !cleBudget(r));
  const { budget: budgetTotal, engage, facture: paye, reste: aFacturer } = totaliser(lignes);
  const engProg = eng(prog);
  const engHors = eng(hors);

  const pct = budgetTotal > 0 ? Math.round((engProg / budgetTotal) * 100) : 0;
  const pctTotal = budgetTotal > 0 ? Math.round((engage / budgetTotal) * 100) : 0;
  const pctPaye = engage > 0 ? Math.round((paye / engage) * 100) : 0;
  const pctHorsBudget = budgetTotal > 0 ? Math.round((engHors / budgetTotal) * 100) : 0;
  const pctPayeProg = engProg > 0 ? Math.round((pay(prog) / engProg) * 100) : 0;
  const pctPayeHors = engHors > 0 ? Math.round((pay(hors) / engHors) * 100) : 0;

  const cat: CatStatsSuivi[] = (["GT", "GE", "CP"] as const).map((code) => {
    const lignesCat = lignes.filter((r) => r.nature_analytique === code);
    const suiviCat = suivi.filter((l) => l.nature_analytique === code);
    const progCat = lignesCat.filter((r) => !!cleBudget(r));
    const horsCat = lignesCat.filter((r) => !cleBudget(r));
    const { budget, engage, facture, reste } = totaliser(lignesCat);
    const progEng = eng(progCat);
    const horsEng = eng(horsCat);
    return {
      code,
      budget,
      // Segments mesurés en ENGAGÉ : le hors programmation n'a pas de budget.
      prog: progEng,
      hors: horsEng,
      engage,
      paye: facture,
      aFacturer: reste,
      // V8.16d — reste = budget − engagé total (programmé + hors prog) ; overrun = engagé
      // total au-delà de l'enveloppe. La barre affiche prog + hors + reste dans 100 %.
      reste: Math.max(0, budget - engage),
      overrun: Math.max(0, engage - budget),
      nbProg: progCat.length,
      nbHors: horsCat.length,
      nbSuivi: suiviCat.length,
    };
  });

  return {
    engage,
    paye,
    aFacturer,
    pct,
    pctTotal,
    pctPaye,
    pctHorsBudget,
    pctPayeProg,
    pctPayeHors,
    budgetTotal,
    engProg,
    engHors,
    nProg: prog.length,
    nHors: hors.length,
    // Programmées = avec LB : avec n° de commande (commandes) vs sans commande (lignes suivi).
    nProgCmd: commandes.filter((r) => !!cleBudget(r)).length,
    nProgSuivi: suivi.filter((r) => !!cleBudget(r)).length,
    cat,
  };
};
