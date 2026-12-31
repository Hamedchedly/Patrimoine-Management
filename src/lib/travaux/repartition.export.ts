/** Fichier Excel « facturé / reste à facturer » (bibliothèque chargée au clic). */
import { chargerXlsx } from "@/lib/xlsx";
import { feuillesFacturation, type FeuilleExport, type LigneBudget } from "./repartition";

export const exporterFacturation = async (
  lignes: LigneBudget[],
  periode: string,
  devant: FeuilleExport[] = [],
): Promise<void> => {
  const XLSX = await chargerXlsx();
  const classeur = XLSX.utils.book_new();
  for (const f of [...devant, ...feuillesFacturation(lignes)]) {
    const feuille = XLSX.utils.aoa_to_sheet([f.entetes, ...f.lignes]);
    const n = f.lignes.length;
    if (n > 0 && f.totaux.length > 0) {
      const colonne = XLSX.utils.encode_col;
      // SOUS.TOTAL : le total suit les filtres posés dans Excel.
      for (const c of f.totaux) {
        feuille[`${colonne(c)}${n + 3}`] = {
          t: "n",
          v: f.lignes.reduce((s, l) => s + (Number(l[c]) || 0), 0),
          f: `SUBTOTAL(9,${colonne(c)}2:${colonne(c)}${n + 1})`,
        };
      }
      feuille[`A${n + 3}`] = { t: "s", v: "Total" };
      const derniere = colonne(f.entetes.length - 1);
      feuille["!ref"] = `A1:${derniere}${n + 3}`;
      feuille["!autofilter"] = { ref: `A1:${derniere}${n + 1}` };
      // Montants au format euro, sauf les colonnes de comptage et d'identifiants.
      f.entetes.forEach((e, c) => {
        if (!/budget de la ligne|engagé|facturé|facturer/i.test(e)) return;
        for (let l = 2; l <= n + 3; l++) {
          const cellule = feuille[`${colonne(c)}${l}`];
          if (cellule) cellule.z = '#,##0.00 "€"';
        }
      });
    }
    feuille["!cols"] = f.entetes.map((e, c) => ({
      wch: Math.min(
        42,
        Math.max(e.length, 12, ...f.lignes.slice(0, 200).map((l) => String(l[c] ?? "").length)) + 2,
      ),
    }));
    XLSX.utils.book_append_sheet(classeur, feuille, f.nom);
  }
  XLSX.writeFile(classeur, `travaux-${periode.replace(/ à /, "-")}.xlsx`);
};
