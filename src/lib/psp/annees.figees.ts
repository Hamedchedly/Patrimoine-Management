/** Verrou d'une année de la programmation, et suivi de ce qui a bougé depuis (module pur). */

export type LigneReference = {
  id: string;
  tranche: string;
  nature: string | null;
  programme: Record<string, number>;
};
export type ReferenceFigee = { date: string; lignes: LigneReference[] };

type LigneCourante = {
  id: string;
  tranche: string;
  nature_travaux: string | null;
  programme: Record<string, number>;
};

const montant = (p: Record<string, number> | null | undefined, annee: number): number =>
  Number(p?.[String(annee)] ?? 0) || 0;

/** Années programmées d'une opération, ex. « 2029, 2030 ». */
const annees = (p: Record<string, number>): number[] =>
  Object.keys(p)
    .map(Number)
    .filter((a) => montant(p, a) > 0)
    .sort((a, b) => a - b);

export type TranchesGardees = {
  total: number;
  gardees: number;
  /** Tranches sorties de l'année depuis le verrouillage, et ce que sont devenues leurs opérations. */
  sorties: Array<{ tranche: string; operations: string[] }>;
  /** Tranches ajoutées à l'année depuis le verrouillage. */
  entrees: string[];
};

/**
 * Compare les tranches programmées une année donnée avec celles du jour du verrouillage.
 * Une tranche est gardée tant qu'une de ses opérations reste programmée cette année-là.
 */
export const tranchesGardees = (
  reference: ReferenceFigee | null | undefined,
  lignes: LigneCourante[],
  annee: number,
): TranchesGardees | null => {
  if (!reference) return null;
  const avant = reference.lignes.filter((l) => montant(l.programme, annee) > 0);
  const maintenant = new Set(
    lignes.filter((l) => montant(l.programme, annee) > 0).map((l) => l.tranche),
  );
  const tranchesAvant = new Set(avant.map((l) => l.tranche));
  const parId = new Map(lignes.map((l) => [l.id, l]));
  const tri = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });
  const sorties = [...tranchesAvant]
    .filter((t) => !maintenant.has(t))
    .sort(tri)
    .map((tranche) => ({
      tranche,
      operations: avant
        .filter((l) => l.tranche === tranche)
        .map((l) => {
          const devenue = parId.get(l.id);
          const suite = devenue ? annees(devenue.programme) : [];
          return `${l.nature || "Opération sans intitulé"} : ${
            suite.length > 0 ? `programmée en ${suite.join(", ")}` : "retirée"
          }`;
        }),
    }));
  return {
    total: tranchesAvant.size,
    gardees: tranchesAvant.size - sorties.length,
    sorties,
    entrees: [...maintenant].filter((t) => !tranchesAvant.has(t)).sort(tri),
  };
};

export const TYPES_DEMANDE = {
  charge_clientele: "Demande du chargé de clientèle",
  urgence: "Urgence",
  rachat: "Rachat",
} as const;
export type TypeDemande = keyof typeof TYPES_DEMANDE;

/** Dernière année dont les lignes budget sont arrêtées : tout ajout y est « hors Prog ». */
export const DERNIERE_ANNEE_ARRETEE = 2027;

/**
 * Une nouvelle demande va hors programme quand son année est en cours, passée, arrêtée ou
 * figée ; sinon elle rejoint la programmation à ajuster.
 */
export const demandeHorsProgramme = (
  annee: number,
  anneeEnCours: number,
  figees: readonly number[],
): boolean => annee <= Math.max(anneeEnCours, DERNIERE_ANNEE_ARRETEE) || figees.includes(annee);

/** Un ajout dans la Préparation PSP qui porte un montant sur une année arrêtée. */
export const ajoutHorsProgramme = (programme: Record<string, number>): boolean =>
  Object.entries(programme).some(([a, m]) => Number(a) <= DERNIERE_ANNEE_ARRETEE && m > 0);
