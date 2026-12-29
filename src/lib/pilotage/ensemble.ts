/** Chiffres de la vue d'ensemble (module pur) : programmation pluriannuelle, prévu et réel. */
import type { LigneRegistreAnnuel } from "../psp/suivi.view.ts";
import type { SuiviOperationVue } from "../psp/suivi.foundation.ts";
import { cleBudget, totaliser } from "../travaux/suivi.stats.ts";

export const CATEGORIES = ["GE", "GT", "CP"] as const;
export type Categorie = (typeof CATEGORIES)[number];

export type AnneeProgrammee = { annee: number; total: number } & Record<Categorie, number>;

/** Montants programmés (PSP) par année et par catégorie, sur cinq ans à partir de `debut`. */
export function programmationSurCinqAns(
  operations: SuiviOperationVue[],
  debut: number,
): AnneeProgrammee[] {
  const annees = Array.from({ length: 5 }, (_, i) => ({
    annee: debut + i,
    total: 0,
    GE: 0,
    GT: 0,
    CP: 0,
  }));
  for (const op of operations) {
    if (op.identite.origine !== "psp") continue;
    for (const { annee, montant } of op.programmation.annees) {
      const a = annees[annee - debut];
      if (!a || !(montant > 0)) continue;
      a[op.identite.categorie] += montant;
      a.total += montant;
    }
  }
  return annees;
}

export type PrevuReel = { libelle: string; prevu: number; engage: number };

/** Prévu et engagé des lignes programmées, par corps d'état ; au-delà de `max` lignes, le reste est regroupé. */
export function prevuReelParCorpsEtat(registre: LigneRegistreAnnuel[], max = 8): PrevuReel[] {
  const groupes = new Map<string, LigneRegistreAnnuel[]>();
  // Comme sur Budget : une commande hors programme n'est pas un dépassement du prévu.
  for (const l of registre.filter((r) => !!cleBudget(r))) {
    const cle = l.corps_etat?.trim() || "Sans corps d'état";
    const liste = groupes.get(cle);
    if (liste) liste.push(l);
    else groupes.set(cle, [l]);
  }
  const lignes = [...groupes]
    .map(([libelle, liste]) => {
      const t = totaliser(liste);
      return { libelle, prevu: t.budget, engage: t.engage };
    })
    .filter((l) => l.prevu > 0 || l.engage > 0)
    .sort((a, b) => Math.max(b.prevu, b.engage) - Math.max(a.prevu, a.engage));
  if (lignes.length <= max) return lignes;
  const reste = lignes.slice(max - 1);
  return [
    ...lignes.slice(0, max - 1),
    {
      libelle: `Autres (${reste.length})`,
      prevu: reste.reduce((s, l) => s + l.prevu, 0),
      engage: reste.reduce((s, l) => s + l.engage, 0),
    },
  ];
}
