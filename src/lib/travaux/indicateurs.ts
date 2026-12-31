/**
 * Repères « travaux passés » et « travaux prévus » affichés sur /adresses, à chaque niveau :
 * ville, tranche, adresse, logement. Calcul pur, à partir des commandes, des travaux saisis
 * et de la programmation.
 *
 * Règle de rattachement, du plus précis au plus large :
 *  - un logement désigné → ce logement, son adresse, sa tranche, sa ville ;
 *  - une adresse reconnue dans la tranche → ses logements, l'adresse, la tranche, la ville ;
 *  - sinon toute la tranche ; les adresses et logements sont alors marqués « via la tranche ».
 */
import { normaliserRecherche } from "../adresses.ts";

/** Nombre d'années écoulées prises en compte pour « travaux récents ». */
export const ANNEES_RECENTES = 5;

export interface LotRepere {
  code_patrimoine: string;
  tranche_code: string | null;
  adresse: string | null;
  ville: string | null;
}

export interface EvenementTravaux {
  tranche: string | null;
  lot?: string | null;
  adresse?: string | null;
  annee: number;
  /** Travaux attendus sur l'exercice courant (programmés ou commandés, pas terminés). */
  prevu: boolean;
}

export interface Repere {
  /** Dernière année de travaux passés (null : aucun sur la période). */
  passe: number | null;
  prevu: boolean;
  /** Vrai quand le repère ne vient que de travaux portant sur toute la tranche. */
  passeViaTranche: boolean;
  prevuViaTranche: boolean;
}

export interface Reperes {
  villes: Record<string, Repere>;
  tranches: Record<string, Repere>;
  /** Clé : `cleAdresse(tranche, adresse)`. */
  adresses: Record<string, Repere>;
  lots: Record<string, Repere>;
}

export const cleAdresse = (tranche: string, adresse: string) => `${tranche}|${adresse}`;

/** `a` contient `b` comme suite de mots entiers (« 3 RUE X » n'est pas dans « 13 RUE X »). */
export const contientMots = (a: string, b: string) => b.length > 0 && ` ${a} `.includes(` ${b} `);

function marquer(
  cible: Record<string, Repere>,
  cle: string,
  annee: number,
  prevu: boolean,
  viaTranche: boolean,
) {
  const r = (cible[cle] ??= {
    passe: null,
    prevu: false,
    passeViaTranche: true,
    prevuViaTranche: true,
  });
  if (prevu) {
    r.prevu = true;
    if (!viaTranche) r.prevuViaTranche = false;
  } else {
    r.passe = Math.max(r.passe ?? annee, annee);
    if (!viaTranche) r.passeViaTranche = false;
  }
}

export function calculerReperes(
  lots: LotRepere[],
  evenements: EvenementTravaux[],
  exercice: number,
): Reperes {
  const parTranche = new Map<string, LotRepere[]>();
  const parCode = new Map<string, LotRepere>();
  const normalisee = new Map<string, string>();
  for (const lot of lots) {
    parCode.set(lot.code_patrimoine, lot);
    normalisee.set(lot.code_patrimoine, normaliserRecherche(lot.adresse));
    const t = lot.tranche_code ?? "";
    const liste = parTranche.get(t);
    if (liste) liste.push(lot);
    else parTranche.set(t, [lot]);
  }

  const reperes: Reperes = { villes: {}, tranches: {}, adresses: {}, lots: {} };

  for (const e of evenements) {
    const prevu = e.prevu && e.annee === exercice;
    if (!prevu && (e.annee > exercice || e.annee < exercice - ANNEES_RECENTES)) continue;

    const lot = e.lot ? parCode.get(e.lot) : undefined;
    let cibles: LotRepere[] = lot ? [lot] : [];
    let viaTranche = false;
    if (!lot) {
      const tous = parTranche.get(e.tranche ?? "") ?? [];
      const saisie = normaliserRecherche(e.adresse);
      cibles = saisie
        ? tous.filter((l) => {
            const a = normalisee.get(l.code_patrimoine)!;
            return contientMots(a, saisie) || contientMots(saisie, a);
          })
        : [];
      if (cibles.length === 0) {
        cibles = tous;
        viaTranche = true;
      }
    }

    for (const c of cibles) {
      marquer(reperes.lots, c.code_patrimoine, e.annee, prevu, viaTranche);
      const t = c.tranche_code ?? "Sans tranche";
      marquer(
        reperes.adresses,
        cleAdresse(t, c.adresse || "Adresse inconnue"),
        e.annee,
        prevu,
        viaTranche,
      );
      marquer(reperes.tranches, t, e.annee, prevu, false);
      marquer(reperes.villes, c.ville || "Ville inconnue", e.annee, prevu, false);
    }
  }
  return reperes;
}
