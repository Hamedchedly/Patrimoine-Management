/** « À faire cette semaine » (module pur) : ce qui attend une action sur les opérations. */
import { estEcartee, type LigneOperation } from "../kanban/lignes.ts";
import type { AlerteChantier } from "../psp/chantier.ts";

export type Semaine = {
  /** Points avant travaux à régler d'urgence (plan de prévention, amiante…). */
  urgences: Array<{ ligne: LigneOperation; textes: string[] }>;
  commandesAPasser: LigneOperation[];
  retards: Array<{ ligne: LigneOperation; fin: string }>;
  facturesAttendues: Array<{ ligne: LigneOperation; reste: number }>;
};

export function aFaire(
  lignes: LigneOperation[],
  alertes: Map<string, AlerteChantier[]>,
  finPrevue: (cle: string) => string | null,
  aujourdhui: string,
): Semaine {
  const semaine: Semaine = {
    urgences: [],
    commandesAPasser: [],
    retards: [],
    facturesAttendues: [],
  };
  for (const ligne of lignes) {
    if (estEcartee(ligne)) continue;
    const terminee = ligne.signaleeTerminee || ligne.colonne === "fin_des_travaux";
    if (terminee) {
      const reste = (ligne.engage ?? 0) - (ligne.paye ?? 0);
      if (reste >= 1) semaine.facturesAttendues.push({ ligne, reste });
      continue;
    }
    const textes = (alertes.get(ligne.key) ?? [])
      .filter((a) => a.niveau === "urgent")
      .map((a) => a.texte);
    if (textes.length) semaine.urgences.push({ ligne, textes });
    if (ligne.colonne === "commande_a_passer") semaine.commandesAPasser.push(ligne);
    const fin = finPrevue(ligne.key);
    if (fin && fin.slice(0, 10) < aujourdhui)
      semaine.retards.push({ ligne, fin: fin.slice(0, 10) });
  }
  semaine.retards.sort((a, b) => a.fin.localeCompare(b.fin));
  semaine.facturesAttendues.sort((a, b) => b.reste - a.reste);
  return semaine;
}
