/** Pastille de suivi d'une ligne de travaux (module pur) : une couleur et ce qui manque. */
import type { LigneOperation } from "../kanban/lignes.ts";
import {
  estClos,
  libellePoint,
  pointsDeOperation,
  type PlanningOperation,
  type PointAvantTravaux,
} from "../psp/chantier.ts";
import { estSoldee } from "../travaux/suivi.stats.ts";

export const PASTILLES = [
  { code: "rouge", label: "Sans devis", classe: "bg-destructive" },
  { code: "jaune", label: "Il manque quelque chose", classe: "bg-warning" },
  { code: "vert", label: "Planifié", classe: "bg-success" },
  { code: "bleu", label: "Réalisé", classe: "bg-[#3979c7]" },
  { code: "gris", label: "Facturé et payé", classe: "bg-muted-foreground/40" },
  { code: "violet", label: "Non réalisée, avec devis", classe: "bg-[#7c4dbd]" },
  { code: "vide", label: "Non réalisée", classe: "border-2 border-muted-foreground/60" },
] as const;
export type CouleurPastille = (typeof PASTILLES)[number]["code"];
export type Pastille = { couleur: CouleurPastille; manques: string[] };

/** Dates retenues : celles saisies sur le site, sinon celles du suivi importé. */
export const datesDe = (
  l: Pick<LigneOperation, "debut" | "fin">,
  planning: PlanningOperation | null | undefined,
) => {
  const debut = planning?.debut_prevu ?? l.debut ?? planning?.fin_prevue ?? l.fin;
  if (!debut) return null;
  return { debut, fin: planning?.fin_prevue ?? l.fin ?? debut };
};

export function pastilleDe(
  l: LigneOperation,
  points: PointAvantTravaux[],
  planning: PlanningOperation | null | undefined,
): Pastille {
  if (l.reporteeSur) return { couleur: "vide", manques: [] };
  if (l.nonRealisee) {
    const devis =
      l.kind === "op" && (l.carte.entreprisesConsultees.length > 0 || !!l.carte.devisRetenu);
    return devis
      ? { couleur: "violet", manques: ["Devis à reprendre"] }
      : { couleur: "vide", manques: [] };
  }
  if (estSoldee(l)) return { couleur: "gris", manques: [] };
  if (l.colonne === "fin_des_travaux" || l.signaleeTerminee)
    return { couleur: "bleu", manques: [] };
  if (l.colonne === "sans_devis" || l.colonne === "demande_devis")
    return {
      couleur: "rouge",
      manques: [l.colonne === "sans_devis" ? "Devis à demander" : "Devis attendu"],
    };

  const manques: string[] = [];
  if (l.colonne === "devis_recus" || l.colonne === "commande_a_passer")
    manques.push("Commande à passer");
  // Les points avant travaux se suivent sur les opérations de la programmation.
  if (l.kind === "op")
    for (const { cle, libelle, point } of pointsDeOperation(points))
      if (!point || !estClos(point)) manques.push(libellePoint(cle, libelle));
  if (!datesDe(l, planning)) manques.push("Dates des travaux");
  return { couleur: manques.length ? "jaune" : "vert", manques };
}
