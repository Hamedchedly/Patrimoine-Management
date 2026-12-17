/**
 * V9 — IMPORT DE LA PROGRAMMATION (fichier Excel → brouillon PSP en base).
 *
 * Module PUR : à partir des lignes lues dans le fichier (parseProgrammationWorkbook),
 * décide pour chaque ligne si elle sera créée, ou écartée car déjà présente
 * (même TR + même corps d'état + même nature de travaux) ou car la TR est
 * inconnue du patrimoine. Rien n'est écrit ici.
 */

import { cleCorpsEtat } from "./devis.groupes.ts";
import type { LigneProgrammation } from "./prep.data.ts";

export type DecisionImport = "creer" | "doublon" | "tranche_inconnue";

export type LigneImportPlanifiee = {
  ligne: number;
  tranche: string;
  categorie: "GE" | "GT" | "CP";
  corps_etat: string | null;
  nature_travaux: string;
  ligne_budget: string | null;
  remarques: string | null;
  /** Montants retenus (années de la programmation uniquement). */
  programme: Record<string, number>;
  total: number;
  decision: DecisionImport;
  /** C absente ou invalide dans le fichier : déduite du corps d'état. */
  categorie_deduite: boolean;
};

export type PlanImport = {
  lignes: LigneImportPlanifiee[];
  aCreer: number;
  doublons: number;
  tranchesInconnues: number;
  totalACreer: number;
};

const sansAccents = (v: string | null | undefined): string =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** « TR 1395 », « tr1395 », « 1395 » → « 1395 ». */
export const normaliserCodeTranche = (v: string | null | undefined): string =>
  (v ?? "")
    .trim()
    .replace(/^tr\s*/i, "")
    .trim();

/** Clé d'identité métier d'une opération : TR + corps d'état + nature. */
export const cleOperation = (o: {
  tranche: string;
  corps_etat: string | null;
  nature_travaux: string | null;
}): string =>
  [
    normaliserCodeTranche(o.tranche),
    cleCorpsEtat(o.corps_etat),
    sansAccents(o.nature_travaux),
  ].join("|");

export const planifierImportProgrammation = (input: {
  lignes: LigneProgrammation[];
  existantes: Array<{ tranche: string; corps_etat: string | null; nature_travaux: string | null }>;
  /** Codes des tranches connues (null = ne pas contrôler, ex. référentiel indisponible). */
  tranchesConnues: Set<string> | null;
  annees: readonly number[];
  categorieDepuisCorps: (corps: string | null) => "GE" | "GT" | "CP";
}): PlanImport => {
  const dejaVues = new Set(input.existantes.map(cleOperation));
  const lignes: LigneImportPlanifiee[] = [];
  for (const l of input.lignes) {
    const tranche = normaliserCodeTranche(l.tranche);
    const corps = l.corps_etat && l.corps_etat !== "—" ? l.corps_etat : null;
    const programme: Record<string, number> = {};
    for (const a of input.annees) {
      const v = l.programme[String(a)] ?? 0;
      if (v > 0) programme[String(a)] = v;
    }
    const total = Object.values(programme).reduce((s, v) => s + v, 0);
    const cle = cleOperation({ tranche, corps_etat: corps, nature_travaux: l.nature_travaux });
    let decision: DecisionImport = "creer";
    if (input.tranchesConnues && !input.tranchesConnues.has(tranche)) decision = "tranche_inconnue";
    else if (dejaVues.has(cle)) decision = "doublon";
    if (decision === "creer") dejaVues.add(cle); // doublon interne au fichier
    lignes.push({
      ligne: l.ligne,
      tranche,
      categorie: l.categorie ?? input.categorieDepuisCorps(corps),
      categorie_deduite: l.categorie == null,
      corps_etat: corps,
      nature_travaux: l.nature_travaux,
      ligne_budget: l.ligne_budget,
      remarques: l.remarques,
      programme,
      total,
      decision,
    });
  }
  const aCreer = lignes.filter((l) => l.decision === "creer");
  return {
    lignes,
    aCreer: aCreer.length,
    doublons: lignes.filter((l) => l.decision === "doublon").length,
    tranchesInconnues: lignes.filter((l) => l.decision === "tranche_inconnue").length,
    totalACreer: aCreer.reduce((s, l) => s + l.total, 0),
  };
};
