/** Dates de référence du site (module pur). */

/** Année en cours à Paris : unique définition (le serveur, lui, est à l'heure UTC). */
export const exerciceCourant = (now: Date = new Date()): number =>
  Number(now.toLocaleDateString("sv", { timeZone: "Europe/Paris" }).slice(0, 4));

/**
 * Exercice affiché par défaut : l'année en cours dès qu'elle est programmée (au 1er janvier, les
 * commandes à passer), sinon le dernier exercice qui contient des commandes.
 */
export const exerciceParDefaut = (
  etat: { exercice: number | null; anneeProgrammee: boolean } | undefined,
): number => (etat && !etat.anneeProgrammee && etat.exercice ? etat.exercice : exerciceCourant());
