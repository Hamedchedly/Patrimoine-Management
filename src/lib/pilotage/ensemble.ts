/** Chiffres de la vue d'ensemble (module pur) : prévu et réel par corps d'état. */
import type { LigneRegistreAnnuel } from "../psp/suivi.view.ts";
import { cleBudget, totaliser, type LigneStatsSuivi } from "../travaux/suivi.stats.ts";

export const CATEGORIES = ["GE", "GT", "CP"] as const;
export type Categorie = (typeof CATEGORIES)[number];

/** « (i) Peinture » (commandes) et « Peinture » (programmation) sont le même corps d'état. */
export const nomCorpsEtat = (corps: string | null | undefined): string =>
  corps?.replace(/^\s*\([a-z]\)\s*/i, "").trim() || "Sans corps d'état";

export type PrevuReel = { libelle: string; prevu: number; engage: number };

/** Prévu et engagé des lignes programmées, par corps d'état. */
export const prevuReelParCorpsEtat = (registre: LigneRegistreAnnuel[], max = 8): PrevuReel[] =>
  prevuReelPar(registre, (l) => nomCorpsEtat(l.corps_etat), max);

/** Prévu et engagé des lignes programmées, par groupe ; au-delà de `max` groupes, le reste est réuni. */
export function prevuReelPar<L extends LigneStatsSuivi>(
  registre: L[],
  cleDe: (l: L) => string,
  max = 8,
): PrevuReel[] {
  const groupes = new Map<string, L[]>();
  // Comme sur Budget : une commande hors programme n'est pas un dépassement du prévu.
  for (const l of registre.filter((r) => !!cleBudget(r))) {
    const cle = cleDe(l);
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
