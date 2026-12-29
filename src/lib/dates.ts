/** Dates de référence du site (module pur). */

/** Année en cours à Paris : unique définition (le serveur, lui, est à l'heure UTC). */
export const exerciceCourant = (now: Date = new Date()): number =>
  Number(now.toLocaleDateString("sv", { timeZone: "Europe/Paris" }).slice(0, 4));
