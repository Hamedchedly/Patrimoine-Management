/** Analyse du budget sur plusieurs années (module pur) : mêmes formules que la page Budget. */
import type { TravauxDashboardData } from "../travaux/dashboard.functions.ts";
import { villeDeCommande, type VilleGeoPure } from "../travaux/index.ts";
import { lignesSansCommandeDe } from "../travaux/lignesBudget.ts";
import { categorieAPart, totaliser, type CategorieAPart } from "../travaux/suivi.stats.ts";
import { CATEGORIES, type Categorie } from "./ensemble.ts";

export type LigneAnalyse = {
  id: string;
  annee: number;
  categorie: Categorie | null;
  /** HO ou PMR : catégorie indépendante, hors budget de travaux. */
  apart: CategorieAPart | null;
  ville: string | null;
  tranche: string | null;
  adresse: string | null;
  /** Commande importée : son adresse et son logement sont réels, pas repris de la tranche. */
  importee: boolean;
  lot: string | null;
  corps_etat: string | null;
  libelle: string | null;
  entreprise: string | null;
  numero_commande: string | null;
  ligne_budget: string | null;
  cle_budget: string | null;
  budget: number | null;
  engage: number | null;
  paye: number | null;
};

export function lignesAnalyse(
  data: TravauxDashboardData | undefined,
  villesGeo: VilleGeoPure[] = [],
): LigneAnalyse[] {
  if (!data) return [];
  const { suivi, programmees } = lignesSansCommandeDe(data);
  return [...data.commandes.filter((c) => c.actif), ...suivi, ...programmees].flatMap((c) =>
    c.annee_exercice
      ? [
          {
            id: c.id,
            annee: c.annee_exercice,
            categorie: categorieAPart(c)
              ? null
              : (CATEGORIES.find((k) => k === c.nature_analytique) ?? null),
            apart: categorieAPart(c),
            ville: villeDeCommande(c, data.tranchesDetails, villesGeo),
            tranche: c.tranche_code,
            adresse: c.adresse,
            importee: !c.sans_commande && !!c.numero_commande,
            lot: c.lot_code ?? c.lot_code_resolu ?? null,
            corps_etat: c.corps_etat,
            libelle: c.descriptif,
            entreprise: c.fournisseur,
            numero_commande: c.numero_commande || null,
            ligne_budget: c.ligne_budget,
            cle_budget: c.cle_budget ?? null,
            budget: c.budget,
            engage: c.engage,
            paye: c.paye,
          },
        ]
      : [],
  );
}

export type Filtres = {
  texte?: string;
  categorie?: Categorie | CategorieAPart | null;
  ville?: string | null;
};

export const normaliser = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Tous les mots saisis doivent se trouver dans l'un des champs donnés. */
export function correspond(texte: string | undefined, champs: Array<string | null | undefined>) {
  const mots = normaliser(texte ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const cible = normaliser(champs.filter(Boolean).join(" "));
  return mots.every((m) => cible.includes(m));
}

export const filtrerLignes = (lignes: LigneAnalyse[], f: Filtres): LigneAnalyse[] =>
  lignes.filter(
    (l) =>
      (!f.categorie || (l.categorie ?? l.apart) === f.categorie) &&
      (!f.ville || l.ville === f.ville) &&
      correspond(f.texte, [
        l.libelle,
        l.corps_etat,
        l.entreprise,
        l.numero_commande,
        l.tranche,
        l.adresse,
        l.ville,
        l.ligne_budget,
      ]),
  );

export type Mesure = "budget" | "engage" | "paye";
export type AnneeAnalyse = { annee: number; total: number } & Record<Categorie, number>;

const montant = (lignes: LigneAnalyse[], mesure: Mesure) => {
  const t = totaliser(lignes);
  return mesure === "budget" ? t.budget : mesure === "engage" ? t.engage : t.facture;
};

/** Une ligne budgétaire ne se partage qu'à l'intérieur d'une année : on totalise année par année. */
export function parAnnee(lignes: LigneAnalyse[], mesure: Mesure): AnneeAnalyse[] {
  const annees = [...new Set(lignes.map((l) => l.annee))].sort((a, b) => a - b);
  return annees.map((annee) => {
    const duExercice = lignes.filter((l) => l.annee === annee);
    const [GE, GT, CP] = CATEGORIES.map((c) =>
      montant(
        duExercice.filter((l) => l.categorie === c),
        mesure,
      ),
    ) as [number, number, number];
    return { annee, GE, GT, CP, total: GE + GT + CP };
  });
}

export type Exercice = {
  annee: number;
  budget: number;
  engage: number;
  paye: number;
  aFacturer: number;
};

/** Budget, engagé et facturé de chaque exercice (HO et PMR à part, comme dans les indices). */
export const parExercice = (lignes: LigneAnalyse[]): Exercice[] =>
  [...new Set(lignes.map((l) => l.annee))]
    .sort((a, b) => a - b)
    .map((annee) => {
      const t = totaliser(lignes.filter((l) => l.annee === annee && !l.apart));
      return { annee, budget: t.budget, engage: t.engage, paye: t.facture, aFacturer: t.reste };
    });

export type Groupe = {
  cle: string;
  lignes: LigneAnalyse[];
  budget: number;
  engage: number;
  paye: number;
  /** Engagé par année, pour voir les lieux qui reviennent. */
  annees: Map<number, number>;
};

/** Total d'un ensemble sur plusieurs années : année par année, puis additionné. */
export function totalAnalyse(lignes: LigneAnalyse[]) {
  const somme = (m: Mesure) => parAnneeToutes(lignes, m);
  return { budget: somme("budget"), engage: somme("engage"), paye: somme("paye") };
}

const parAnneeToutes = (lignes: LigneAnalyse[], mesure: Mesure) =>
  [...new Set(lignes.map((l) => l.annee))].reduce(
    (s, a) =>
      s +
      montant(
        lignes.filter((l) => l.annee === a),
        mesure,
      ),
    0,
  );

/** Regroupe par un champ (ville, tranche, adresse…), les plus gros engagés d'abord. */
export function regrouper(
  lignes: LigneAnalyse[],
  cle: (l: LigneAnalyse) => string | null | undefined,
): Groupe[] {
  const groupes = new Map<string, LigneAnalyse[]>();
  for (const l of lignes) {
    const k = cle(l)?.trim() || "Non renseigné";
    const liste = groupes.get(k);
    if (liste) liste.push(l);
    else groupes.set(k, [l]);
  }
  return [...groupes]
    .map(([k, liste]) => {
      const annees = new Map<number, number>();
      for (const l of liste) annees.set(l.annee, (annees.get(l.annee) ?? 0) + (l.engage ?? 0));
      return { cle: k, lignes: liste, annees, ...totalAnalyse(liste) };
    })
    .sort((a, b) => b.engage - a.engage || b.budget - a.budget);
}

export type Avancement = {
  code: Categorie | "Total";
  lignes: LigneAnalyse[];
  budget: number;
  engage: number;
  paye: number;
  /** Ce qu'il reste à commander pour consommer le budget. */
  aCommander: number;
  /** Ce qui est engagé au-delà du budget. */
  depassement: number;
  aFacturer: number;
};

/** Avancement d'un exercice : total puis chaque nature de budget (HO et PMR à part). */
export function avancement(lignesExercice: LigneAnalyse[]): Avancement[] {
  const duBudget = lignesExercice.filter((l) => !l.apart);
  return (["Total", ...CATEGORIES] as const).map((code) => {
    const lignes = code === "Total" ? duBudget : duBudget.filter((l) => l.categorie === code);
    const t = totaliser(lignes);
    return {
      code,
      lignes,
      budget: t.budget,
      engage: t.engage,
      paye: t.facture,
      aCommander: Math.max(0, t.budget - t.engage),
      depassement: Math.max(0, t.engage - t.budget),
      aFacturer: t.reste,
    };
  });
}
