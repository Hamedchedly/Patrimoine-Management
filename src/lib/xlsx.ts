/**
 * V9 — Chargement à la demande de la bibliothèque Excel (`xlsx`, ~400 Ko).
 *
 * Importée statiquement, elle était téléchargée sur TOUTES les pages (accueil
 * compris). Elle n'est plus chargée qu'au moment d'un import ou d'un export.
 */
import type * as Xlsx from "xlsx";

let module: typeof Xlsx | null = null;

/** Charge (une seule fois) et renvoie la bibliothèque Excel. */
export const chargerXlsx = async (): Promise<typeof Xlsx> => {
  module ??= await import("xlsx");
  return module;
};

/** Bibliothèque déjà chargée (à n'appeler qu'après `chargerXlsx`). */
export const xlsxCharge = (): typeof Xlsx => {
  if (!module) throw new Error("Bibliothèque Excel non chargée.");
  return module;
};
