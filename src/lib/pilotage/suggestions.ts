/** Suggestions proposées sous les champs de recherche (module pur). */
import { normaliser } from "./analyse.ts";

export type Suggestion = { valeur: string; type: string };

/** Construit une liste sans vide ni doublon à partir de paires [type, valeur]. */
export function suggestions(paires: Array<[string, string | null | undefined]>): Suggestion[] {
  const vues = new Map<string, Suggestion>();
  for (const [type, brut] of paires) {
    const valeur = brut?.trim();
    if (!valeur) continue;
    const cle = normaliser(valeur);
    if (!vues.has(cle)) vues.set(cle, { valeur, type });
  }
  return [...vues.values()];
}

/** Celles qui contiennent tous les mots saisis, celles qui commencent par la saisie d'abord. */
export function suggerer(liste: Suggestion[], texte: string, max = 8): Suggestion[] {
  const saisie = normaliser(texte).trim();
  if (!saisie) return [];
  const mots = saisie.split(/\s+/);
  return liste
    .map((s) => ({ s, cible: normaliser(s.valeur) }))
    .filter(({ cible }) => cible !== saisie && mots.every((m) => cible.includes(m)))
    .sort(
      (a, b) =>
        Number(b.cible.startsWith(saisie)) - Number(a.cible.startsWith(saisie)) ||
        a.cible.localeCompare(b.cible, "fr", { numeric: true }),
    )
    .slice(0, max)
    .map(({ s }) => s);
}
