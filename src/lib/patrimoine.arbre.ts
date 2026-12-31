/**
 * Arborescence du patrimoine (module pur) : ville, tranche, rue, entrée, logements ; résumé d'un
 * lieu et travaux qui s'y rattachent.
 */
import {
  collator,
  entreeDe,
  estGarage,
  normaliserRecherche,
  rueDe,
  type LotItem,
} from "./adresses.ts";
import type { LigneAnalyse } from "./pilotage/analyse.ts";
import { contientMots } from "./travaux/indicateurs.ts";

export const VILLE_INCONNUE = "Ville inconnue";
export const SANS_TRANCHE = "Sans tranche";
export const ADRESSE_INCONNUE = "Adresse inconnue";

export type Entree = {
  /** Adresse telle qu'enregistrée : valeur du paramètre `rue`. */
  adresse: string;
  libelle: string;
  lots: LotItem[];
};
export type Rue = { rue: string; nbLots: number; entrees: Entree[] };
export type TrancheArbre = { code: string; nbLots: number; nbAdresses: number; rues: Rue[] };
export type VilleArbre = {
  ville: string;
  nbLots: number;
  nbAdresses: number;
  tranches: TrancheArbre[];
};

/** Un lieu de l'arborescence ; tout vide : l'ensemble du secteur. */
export type Lieu = {
  ville?: string | undefined;
  tranche?: string | undefined;
  rue?: string | undefined;
};

const villeDe = (l: LotItem) => l.ville || VILLE_INCONNUE;
const trancheDe = (l: LotItem) => l.tranche_code || SANS_TRANCHE;
const adresseDe = (l: LotItem) => l.adresse || ADRESSE_INCONNUE;

function grouper<T>(liste: T[], cle: (t: T) => string): [string, T[]][] {
  const groupes = new Map<string, T[]>();
  for (const t of liste) {
    const k = cle(t);
    const g = groupes.get(k);
    if (g) g.push(t);
    else groupes.set(k, [t]);
  }
  return [...groupes].sort((a, b) => collator.compare(a[0], b[0]));
}

const somme = <T>(liste: T[], n: (t: T) => number) => liste.reduce((s, t) => s + n(t), 0);

export function construireArbre(lots: LotItem[]): VilleArbre[] {
  return grouper(lots, villeDe).map(([ville, deVille]) => {
    const tranches = grouper(deVille, trancheDe).map(([code, deTranche]): TrancheArbre => {
      const rues = grouper(deTranche, (l) => rueDe(l.adresse)).map(([rue, deRue]): Rue => ({
        rue,
        nbLots: deRue.length,
        entrees: grouper(deRue, adresseDe).map(([adresse, deLAdresse]) => ({
          adresse,
          libelle: entreeDe(adresse),
          lots: deLAdresse,
        })),
      }));
      return {
        code,
        nbLots: deTranche.length,
        nbAdresses: somme(rues, (r) => r.entrees.length),
        rues,
      };
    });
    return {
      ville,
      nbLots: deVille.length,
      nbAdresses: somme(tranches, (t) => t.nbAdresses),
      tranches,
    };
  });
}

/** « 25-27 RUE DE RUZE » dans la rue « RUE DE RUZE » : « 25-27 ». */
export const numeroDe = (entree: Entree, rue: string): string =>
  entree.libelle.toUpperCase().endsWith(rue.toUpperCase())
    ? entree.libelle.slice(0, entree.libelle.length - rue.length).trim() || entree.libelle
    : entree.libelle;

/**
 * Place exacte d'un lieu donné par un lien : adresse abrégée ou écrite autrement, tranche ou
 * adresse seule, ville absente ou différente. À défaut de l'adresse, sa tranche. Un lieu
 * introuvable est rendu tel quel : l'écran dit alors qu'il n'y a aucun lot.
 */
export function completerLieu(lots: LotItem[], lieu: Lieu): Lieu {
  if (!lieu.rue && !lieu.tranche) return lieu;
  const saisie = normaliserRecherche(lieu.rue);
  const vise = (l: LotItem) => contientMots(normaliserRecherche(l.adresse), saisie);
  const { ville, tranche } = lieu;
  const situe = lotsDuLieu(lots, { ville, tranche });
  const deTranche = tranche && !situe.length ? lotsDuLieu(lots, { tranche }) : situe;
  const adresse = lieu.rue
    ? (deTranche.find((l) => adresseDe(l) === lieu.rue) ?? deTranche.find(vise))
    : undefined;
  if (adresse)
    return { ville: villeDe(adresse), tranche: trancheDe(adresse), rue: adresseDe(adresse) };
  const premier = tranche ? deTranche[0] : undefined;
  return premier ? { ville: villeDe(premier), tranche: trancheDe(premier) } : lieu;
}

export const lotsDuLieu = (lots: LotItem[], lieu: Lieu): LotItem[] =>
  lots.filter(
    (l) =>
      (!lieu.ville || villeDe(l) === lieu.ville) &&
      (!lieu.tranche || trancheDe(l) === lieu.tranche) &&
      (!lieu.rue || adresseDe(l) === lieu.rue),
  );

export type ResumeLieu = {
  logements: number;
  garages: number;
  adresses: number;
  tranches: number;
  batiments: string[];
  /** Moyenne des surfaces renseignées, et leur nombre. */
  surface: { moyenne: number; renseignees: number } | null;
  /** Étiquettes DPE renseignées, de A à G. */
  dpe: { classe: string; nombre: number }[];
  sansDpe: number;
};

/** Résumé d'un lieu ; les surfaces et DPE portent sur les logements, sans les garages. */
export function resumerLieu(lots: LotItem[]): ResumeLieu {
  const logements = lots.filter((l) => !estGarage(l));
  const surfaces = logements.flatMap((l) => (l.surface_utile ? [l.surface_utile] : []));
  const dpe = grouper(
    logements.filter((l) => l.dpe?.trim()),
    (l) => l.dpe!.trim().toUpperCase(),
  ).map(([classe, liste]) => ({ classe, nombre: liste.length }));
  return {
    logements: logements.length,
    garages: lots.length - logements.length,
    adresses: new Set(lots.map((l) => `${villeDe(l)}|${entreeDe(l.adresse)}`)).size,
    tranches: new Set(lots.map(trancheDe)).size,
    batiments: [
      ...new Set(lots.flatMap((l) => (l.batiment?.trim() ? [l.batiment.trim()] : []))),
    ].sort(collator.compare),
    surface: surfaces.length
      ? { moyenne: somme(surfaces, (s) => s) / surfaces.length, renseignees: surfaces.length }
      : null,
    dpe,
    sansDpe: logements.length - somme(dpe, (d) => d.nombre),
  };
}

/** Logements d'une entrée par bâtiment, dans l'ordre des étages puis des portes. */
export const parBatiment = (lots: LotItem[]) =>
  grouper(lots, (l) =>
    l.batiment?.trim() ? `Bâtiment ${l.batiment.trim()}` : "Bâtiment non renseigné",
  ).map(([titre, liste]) => ({
    titre,
    lots: liste.sort(
      (a, b) =>
        collator.compare(a.etage ?? "", b.etage ?? "") ||
        collator.compare(a.porte ?? "", b.porte ?? "") ||
        collator.compare(a.code_patrimoine, b.code_patrimoine),
    ),
  }));

/**
 * Lignes de budget et commandes d'un lieu. Pour une adresse, seules les commandes qui la désignent
 * (ou l'un de ses logements) sont `directes` ; les autres lignes de sa tranche restent à part, car
 * elles visent toute la tranche, une autre adresse, ou n'en précisent aucune.
 */
export function lignesDuLieu(
  lignes: LigneAnalyse[],
  lieu: Lieu,
  lotsLieu: LotItem[],
): { directes: LigneAnalyse[]; tranche: LigneAnalyse[] } {
  if (lieu.rue) {
    const codes = new Set(lotsLieu.map((l) => l.code_patrimoine));
    const adresse = normaliserRecherche(lieu.rue);
    const directes: LigneAnalyse[] = [];
    const tranche: LigneAnalyse[] = [];
    for (const l of lignes) {
      if (l.lot && codes.has(l.lot)) {
        directes.push(l);
        continue;
      }
      if (l.tranche !== lieu.tranche) continue;
      const saisie = normaliserRecherche(l.adresse);
      const vise =
        l.importee && !l.lot && (contientMots(saisie, adresse) || contientMots(adresse, saisie));
      (vise ? directes : tranche).push(l);
    }
    return { directes, tranche };
  }
  if (lieu.tranche)
    return { directes: lignes.filter((l) => l.tranche === lieu.tranche), tranche: [] };
  if (lieu.ville) return { directes: lignes.filter((l) => l.ville === lieu.ville), tranche: [] };
  return { directes: lignes, tranche: [] };
}
