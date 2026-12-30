/** Reconnaît un export Excel d'après ses premières lignes (module pur), et garde le fichier. */

export const TYPES_FICHIER = {
  suivi: { label: "Suivi annuel des travaux", page: "/import-travaux" },
  factures: { label: "Factures", page: "/factures" },
  commandes: { label: "Historique des commandes", page: "/import-psp" },
  patrimoine: { label: "Patrimoine (tranches, lots, locataires)", page: "/import" },
} as const;
export type TypeFichier = keyof typeof TYPES_FICHIER;

export function detecterType(lignes: unknown[][]): TypeFichier | null {
  const tete = lignes.slice(0, 10);
  const cellules = tete
    .flat()
    .map((c) => (typeof c === "string" ? c.replace(/\s+/g, " ").trim().toUpperCase() : ""));
  const contient = (motif: string) => cellules.some((c) => c.includes(motif));
  if (contient("FTUN_NUM")) return "factures";
  if (contient("ANA_SUIVTRXSECT")) return "suivi";
  if (contient("COMN_NUM")) return "commandes";
  if (cellules.includes("TRANCHE") && cellules.includes("TYPE DU LOT")) return "patrimoine";
  if (contient("NO COMMANDE") || contient("N° COMMANDE")) return "suivi";
  // Export du suivi sans en-tête : secteur « Sxx » et nature GT, GE ou CP à place fixe.
  const sansEnTete = tete.some(
    (r) =>
      /^S\d+$/i.test(String(r[4] ?? "").trim()) &&
      ["GT", "GE", "CP"].includes(
        String(r[8] ?? "")
          .trim()
          .toUpperCase(),
      ),
  );
  return sansEnTete ? "suivi" : null;
}

// Le fichier déposé est repris par la page qui sait l'importer.
let enAttente: File | null = null;
export const garderFichier = (f: File) => {
  enAttente = f;
};
export const fichierEnAttente = () => enAttente;
export const oublierFichier = () => {
  enAttente = null;
};
