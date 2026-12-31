/** Reports d'un exercice sur le suivant : ce qui glisse est suivi « Hors Prog ». */

/** Avant 2026, le suivi et les factures ne sont pas complets : rien n'est reporté. */
export const PREMIERE_ANNEE_REPORT = 2026;

type FactureDatee = {
  numero_commande?: string | null;
  stade?: string | null;
  date_visa?: string | null;
};

/**
 * Commande de l'exercice précédent sans aucune facturation à la fin de la première semaine de
 * janvier. Une facture visée après cette date la laisse dans le report : elle y est facturée.
 */
export function estCommandeReportee(
  commande: {
    numero_commande?: string | null;
    annee_exercice?: number | null;
    paye?: number | null;
    etat_commande?: string | null;
  },
  factures: FactureDatee[],
  annee: number,
): boolean {
  if (annee - 1 < PREMIERE_ANNEE_REPORT || commande.annee_exercice !== annee - 1) return false;
  if (/annul/i.test(commande.etat_commande ?? "")) return false;
  const siennes = factures.filter(
    (f) =>
      !!commande.numero_commande &&
      f.numero_commande === commande.numero_commande &&
      f.stade !== "Annulée" &&
      (f.date_visa || f.stade === "Payée"),
  );
  const limite = `${annee}-01-07`;
  if (siennes.some((f) => !f.date_visa || f.date_visa <= limite)) return false;
  // Payé sans facture connue : la commande a été facturée, on ne sait pas quand.
  return Number(commande.paye ?? 0) <= 0 || siennes.length > 0;
}

/** Remarque de la copie (« Report 2026 ») et de la ligne d'origine (« Reportée sur 2027 »). */
export const mentionReport = (annee: number): string => `Report ${annee}`;
export const mentionReportee = (annee: number): string => `Reportée sur ${annee}`;

export const anneeDuReport = (remarques: string | null | undefined): number | null => {
  const m = /^\s*report (\d{4})/i.exec(remarques ?? "");
  return m ? Number(m[1]) : null;
};
export const reporteeSur = (remarques: string | null | undefined): number | null => {
  const m = /reportée sur (\d{4})/i.exec(remarques ?? "");
  return m ? Number(m[1]) : null;
};
