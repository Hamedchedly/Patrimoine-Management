/**
 * Les indices suivis au quotidien (module pur) : mêmes chiffres sur l'accueil, la page Budget et
 * l'export Excel.
 */
import type { FeuilleExport } from "../travaux/repartition.ts";
import { cleBudget } from "../travaux/suivi.stats.ts";
import { avancement, type Avancement, type LigneAnalyse } from "./analyse.ts";

export const part = (montant: number, total: number): number =>
  total > 0 ? Math.round((montant / total) * 100) : 0;

export type Indices = {
  annee: number;
  /** Total puis GE, GT, CP. */
  natures: Avancement[];
  budget: number;
  /** Engagé hors programme : sans ligne budget, reports compris. */
  horsProg: { montant: number; lignes: LigneAnalyse[]; reports: number };
  /** Appels de fonds de syndic (copropriété) de l'exercice. */
  syndic: { montant: number; factures: number };
};

export function indices(
  lignes: LigneAnalyse[],
  annee: number,
  /** Engagé des commandes reportées de l'exercice précédent. */
  reports: number,
  factures: Array<{
    categorie?: string | null;
    montant: number | null;
    date_facture?: string | null;
    date_echeance?: string | null;
  }>,
): Indices {
  const natures = avancement(lignes.filter((l) => l.annee === annee));
  const total = natures[0]!;
  const hors = total.lignes.filter((l) => !cleBudget(l) && (l.engage ?? 0) > 0);
  const adf = factures.filter(
    (f) =>
      f.categorie === "syndic" &&
      (f.date_facture ?? f.date_echeance ?? "").startsWith(String(annee)),
  );
  return {
    annee,
    natures,
    budget: total.budget,
    horsProg: {
      montant: hors.reduce((s, l) => s + (l.engage ?? 0), 0) + reports,
      lignes: hors,
      reports,
    },
    syndic: { montant: adf.reduce((s, f) => s + (f.montant ?? 0), 0), factures: adf.length },
  };
}

/** Feuille « Indices » de l'export : une ligne par nature, puis hors programme et syndic. */
export const feuilleIndices = (liste: Indices[]): FeuilleExport => ({
  nom: "Indices",
  entetes: [
    "Exercice",
    "Indice",
    "Budget",
    "Engagé",
    "Facturé",
    "Reste à engager",
    "% engagé du budget",
    "% payé du budget",
    "% restant du budget",
  ],
  lignes: liste.flatMap((i) => [
    ...i.natures.map((n) => [
      i.annee,
      n.code,
      n.budget,
      n.engage,
      n.paye,
      n.aCommander,
      part(n.engage, n.budget),
      part(n.paye, n.budget),
      part(n.aCommander, n.budget),
    ]),
    [
      i.annee,
      "Hors Prog",
      null,
      i.horsProg.montant,
      null,
      null,
      part(i.horsProg.montant, i.budget),
    ],
    [
      i.annee,
      "Syndic (appels de fonds)",
      null,
      null,
      i.syndic.montant,
      null,
      null,
      part(i.syndic.montant, i.budget),
    ],
  ]),
  totaux: [],
});
