/** Ajoute aux lignes du budget le sous-secteur et le suivi des opérations (module pur). */
import type { LigneBudget } from "./repartition.ts";

export type SuiviLigne = {
  numero: string | null;
  tranche: string | null;
  ligne_budget: string | null;
  travaux: string | null;
  charge: string | null;
  suivi: string | null;
  debut: string | null;
  fin: string | null;
};

/** Une commande se reconnaît à son numéro, une ligne sans commande à sa tranche et sa ligne. */
const cle = (
  numero: string | null | undefined,
  tranche: string | null | undefined,
  ligne: string | null | undefined,
  travaux: string | null | undefined,
) => numero || [tranche, ligne, travaux].join("|");

export const completerSuivi = (
  lignes: LigneBudget[],
  annee: number,
  suivi: SuiviLigne[],
  sousSecteurs: ReadonlyMap<string, string | null>,
): LigneBudget[] => {
  const parCle = new Map(
    suivi.map((s) => [cle(s.numero, s.tranche, s.ligne_budget, s.travaux), s]),
  );
  return lignes.map((l) => {
    const s =
      l.annee === annee
        ? parCle.get(cle(l.numero, l.axes.tranche, l.ligne_budget, l.travaux))
        : undefined;
    return {
      ...l,
      sous_secteur: sousSecteurs.get(l.axes.tranche ?? "") ?? null,
      suivi: s?.suivi ?? null,
      debut: s?.debut ?? null,
      fin: s?.fin ?? null,
      axes: { ...l.axes, charge: l.axes.charge || (s?.charge ?? null) },
    };
  });
};
