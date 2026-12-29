/**
 * V9 — DEMANDES DE DEVIS GROUPÉES PAR LOT DE TRAVAUX (module PUR, testable).
 *
 * Une sélection d'opérations est découpée par corps d'état (« lot ») : chaque
 * lot reçoit UN mail, adressé aux entreprises qui réalisent habituellement ce
 * type de travaux. Rien n'est inventé : les entreprises proposées viennent des
 * suggestions réelles (historique des commandes + activités validées).
 */

import { referenceOperation } from "./devis.recus.ts";
import { codeLotDepuis } from "./suivi.foundation.ts";

/** Opération minimale nécessaire au regroupement et au mail. */
export type OperationDevis = {
  key: string;
  pspLigneId: string | null;
  tranche: string;
  adresse: string | null;
  adresse_rue?: string | null;
  ville?: string | null;
  corps_etat: string | null;
  nature: string | null;
};

export type GroupeLot<T extends OperationDevis = OperationDevis> = {
  /** Clé stable du lot (code du corps d'état, ex. « o », ou « sans »). */
  cle: string;
  /** Libellé affiché et envoyé au serveur (ex. « (o) Plomberie »). */
  corps_etat: string | null;
  operations: T[];
};

/** Entreprise proposée pour un lot (forme renvoyée par le serveur). */
export type EntrepriseProposee = {
  fournisseur_id: string;
  nom: string;
  numero?: string | null;
  email?: string | null;
  correspondance: "forte" | "compatible" | "aucune";
  commandes_corps_etat: number;
};

const sansAccents = (v: string): string =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Clé d'un corps d'état : « (o) Plomberie » → « o » ; libellé libre → texte normalisé. */
export const cleCorpsEtat = (corpsEtat: string | null | undefined): string => {
  const brut = (corpsEtat ?? "").trim();
  if (!brut || brut === "—") return "sans";
  const m = /^\(\s*([^)]+?)\s*\)/.exec(brut);
  return m?.[1] ? sansAccents(m[1]) : sansAccents(brut);
};

/**
 * Regroupe les opérations par corps d'état. Les lots sont triés par nombre
 * d'opérations décroissant (le plus gros lot d'abord), « sans corps d'état » en dernier.
 */
export const grouperParLot = <T extends OperationDevis>(operations: T[]): GroupeLot<T>[] => {
  const groupes = new Map<string, GroupeLot<T>>();
  for (const op of operations) {
    const cle = cleCorpsEtat(op.corps_etat);
    const g = groupes.get(cle) ?? {
      cle,
      corps_etat: cle === "sans" ? null : (op.corps_etat ?? "").trim(),
      operations: [],
    };
    g.operations.push(op);
    groupes.set(cle, g);
  }
  return [...groupes.values()].sort((a, b) => {
    if (a.cle === "sans") return 1;
    if (b.cle === "sans") return -1;
    return (
      b.operations.length - a.operations.length ||
      (a.corps_etat ?? "").localeCompare(b.corps_etat ?? "", "fr")
    );
  });
};

/**
 * Entreprises cochées d'office pour un lot : celles qui ont déjà travaillé sur
 * ce type de travaux (correspondance forte, ou au moins une commande sur ce
 * corps d'état) ET dont on connaît l'e-mail, dans l'ordre du classement.
 */
export const preselectionnerEntreprises = (
  proposees: EntrepriseProposee[],
  max = 3,
): EntrepriseProposee[] =>
  proposees
    .filter(
      (e) =>
        (e.email ?? "").trim() !== "" &&
        (e.correspondance === "forte" || e.commandes_corps_etat > 0),
    )
    .slice(0, max);

/** Liste numérotée des opérations d'un lot, insérée dans le corps du mail. */
export const listeOperationsMail = (operations: OperationDevis[]): string =>
  operations
    .map((l, i) => {
      const adresse = [l.adresse_rue ?? l.adresse, l.ville].filter(Boolean).join(", ") || "—";
      const codeLot = codeLotDepuis(l.nature);
      return [
        `${i + 1}. Référence patrimoine : ${l.tranche}`,
        `   Adresse : ${adresse}`,
        ...(l.pspLigneId ? [`   Référence à rappeler : ${referenceOperation(l.pspLigneId)}`] : []),
        ...(codeLot ? [`   Code lot : ${codeLot}`] : []),
        `   Nature des travaux : ${l.nature ?? "—"}`,
        `   Corps d'état : ${l.corps_etat ?? "—"}`,
      ].join("\n");
    })
    .join("\n");

/**
 * Au-delà, Outlook et Windows coupent ou refusent un lien « mailto: » : le texte est alors
 * copié, et le mail s'ouvre avec les destinataires et l'objet seulement.
 */
export const LONGUEUR_MAX_MAILTO = 1900;

/** Nombre de demandes (opération × entreprise) qui seront enregistrées. */
export const compterDemandes = (
  groupes: Array<{ operations: OperationDevis[]; entreprises: unknown[] }>,
): number =>
  groupes.reduce(
    (s, g) => s + g.operations.filter((o) => o.pspLigneId).length * g.entreprises.length,
    0,
  );
