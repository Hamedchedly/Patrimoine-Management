/**
 * Une ligne budget garde toute l'année son numéro, sa tranche et sa nature (GE, GT, CP).
 * Le descriptif, le budget et le corps d'état peuvent changer. Les imports retrouvent donc une
 * ligne par ces trois repères, jamais par son texte quand le numéro est connu.
 */
export const cleLigneBudget = (
  tranche: string | null | undefined,
  ligneBudget: string | null | undefined,
  nature: string | null | undefined,
): string | null => {
  const t = (tranche ?? "").trim();
  const l = (ligneBudget ?? "").trim();
  const n = (nature ?? "").trim().toUpperCase();
  return t && l && n ? `${t}|${l}|${n}` : null;
};

export type LigneRattachable = {
  id: string;
  origine?: string | null;
  tranche_code?: string | null;
  categorie?: string | null;
  corps_etat?: string | null;
  nature_travaux?: string | null;
  ligne_budget?: string | null;
  programme?: Record<string, number> | null;
  annee_exercice?: number | null;
  montant_engage?: number | null;
  montant_paye?: number | null;
};

const texte = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

/**
 * Ligne de la programmation qui correspond à une ligne « sans commande » du suivi annuel :
 * d'abord par numéro de ligne, sinon par le même texte sur une ligne encore sans numéro.
 * Une ligne déjà suivie sur une autre année n'est pas reprise.
 */
export const trouverLigneDuSuivi = <T extends LigneRattachable>(
  lignes: T[],
  issue: {
    tranche_code: string;
    ligne_budget: string | null;
    nature: string;
    corps_etat: string | null;
    descriptif: string | null;
  },
  annee: number,
  dejaPrises: ReadonlySet<string>,
): T | null => {
  const candidates = lignes.filter(
    (l) =>
      !dejaPrises.has(l.id) &&
      l.origine !== "hors_psp" &&
      texte(l.tranche_code) === texte(issue.tranche_code) &&
      Number(l.programme?.[String(annee)] ?? 0) > 0 &&
      (l.annee_exercice == null || Number(l.annee_exercice) === annee),
  );
  const cle = cleLigneBudget(issue.tranche_code, issue.ligne_budget, issue.nature);
  return (
    (cle
      ? candidates.find((l) => cleLigneBudget(l.tranche_code, l.ligne_budget, l.categorie) === cle)
      : undefined) ??
    candidates.find(
      (l) =>
        !(l.ligne_budget ?? "").trim() &&
        texte(l.corps_etat) === texte(issue.corps_etat) &&
        texte(l.nature_travaux) === texte(issue.descriptif),
    ) ??
    null
  );
};

/**
 * Ligne prise en compte dans le suivi d'une année déjà importée, hors commandes liées. Une ligne
 * du fichier sans montant engagé ni payé, dont la ligne budgétaire a une commande la même année,
 * est commandée : elle ne s'affiche pas en double.
 */
export const ligneSuivieSansCommande = (
  ligne: LigneRattachable,
  commandes: Array<{
    annee_exercice?: number | null;
    tranche_code?: string | null;
    ligne_budget?: string | null;
    nature_analytique?: string | null;
    actif?: boolean | null;
  }>,
): boolean => {
  const suivie = ligne.origine === "suivi";
  if (!ligne.annee_exercice) return suivie;
  if (suivie && (ligne.montant_engage || ligne.montant_paye)) return true;
  const cle = cleLigneBudget(ligne.tranche_code, ligne.ligne_budget, ligne.categorie);
  return !commandes.some(
    (c) =>
      c.actif !== false &&
      Number(c.annee_exercice) === Number(ligne.annee_exercice) &&
      cle !== null &&
      cleLigneBudget(c.tranche_code, c.ligne_budget, c.nature_analytique) === cle,
  );
};

/**
 * Commande rattachée d'office à sa ligne budgétaire (même tranche, même n° de ligne, même nature),
 * quel que soit son montant : une ligne peut porter plusieurs commandes. Quand l'année a une
 * programmation sur le site, la ligne doit y figurer ; sinon la ligne est celle du suivi importé.
 */
export const rattacheeParLigneBudget = (
  commande: {
    tranche_code?: string | null;
    ligne_budget?: string | null;
    nature_analytique?: string | null;
    annee_exercice?: number | null;
  },
  lignes: Array<Omit<LigneRattachable, "id">>,
): boolean => {
  const cle = cleLigneBudget(
    commande.tranche_code,
    commande.ligne_budget,
    commande.nature_analytique,
  );
  if (!cle) return false;
  const annee = String(commande.annee_exercice);
  const programmees = lignes.filter(
    (l) =>
      l.origine !== "suivi" && l.origine !== "hors_psp" && Number(l.programme?.[annee] ?? 0) > 0,
  );
  return (
    programmees.length === 0 ||
    programmees.some((l) => cleLigneBudget(l.tranche_code, l.ligne_budget, l.categorie) === cle)
  );
};
