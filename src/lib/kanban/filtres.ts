/** Filtres de la page Opérations (module pur) : portés par l'adresse de la page, cumulables. */
import { nomCorpsEtat } from "../pilotage/ensemble.ts";
import { correspondRecherche, type LigneOperation } from "./lignes.ts";

export const SANS_CC = "__sans_cc__";

export type FiltresOperations = {
  q?: string | undefined;
  /** Chargé de clientèle, ou `SANS_CC`. */
  cc?: string | undefined;
  ville?: string | undefined;
  corps?: string | undefined;
  entreprise?: string | undefined;
};
export type ChoixFiltres = Record<"cc" | "ville" | "corps" | "entreprise", string[]>;

const champs = {
  cc: (l: LigneOperation) => l.cc?.trim() ?? "",
  ville: (l: LigneOperation) => l.ville?.trim() ?? "",
  corps: (l: LigneOperation) => (l.corps_etat?.trim() ? nomCorpsEtat(l.corps_etat) : ""),
  entreprise: (l: LigneOperation) => l.entreprise?.trim() ?? "",
} as const;
const CLES = Object.keys(champs) as Array<keyof typeof champs>;

export const filtrerOperations = (
  lignes: LigneOperation[],
  f: FiltresOperations,
): LigneOperation[] =>
  lignes.filter(
    (l) =>
      CLES.every((c) => {
        const voulu = f[c];
        return !voulu || champs[c](l) === (c === "cc" && voulu === SANS_CC ? "" : voulu);
      }) && correspondRecherche(l, f.q ?? ""),
  );

/** Valeurs présentes dans l'exercice, sans doublon, dans l'ordre alphabétique. */
export const choixFiltres = (lignes: LigneOperation[]): ChoixFiltres =>
  Object.fromEntries(
    CLES.map((c) => [
      c,
      [...new Set(lignes.map(champs[c]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
    ]),
  ) as ChoixFiltres;
