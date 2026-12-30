/** Suivi par entreprise (module pur) : ce qui reste à facturer et les factures à traiter. */
import { etatFacture, type Facture } from "../factures/index.ts";
import { resteAFacturer } from "../travaux/suivi.stats.ts";
import type { LigneAnalyse } from "./analyse.ts";

export type SuiviEntreprise = {
  entreprise: string;
  commandes: number;
  reste: number;
  aViser: number;
  enAttente: number;
  echues: number;
  montantEchu: number;
};

export const estEchue = (
  f: Pick<Facture, "stade" | "date_visa" | "date_echeance">,
  aujourdhui: string,
) => {
  const e = etatFacture(f);
  return (
    (e === "a_viser" || e === "en_validation") && !!f.date_echeance && f.date_echeance < aujourdhui
  );
};

const cle = (nom: string) => nom.replace(/\s+/g, " ").trim().toUpperCase();

export function suiviEntreprises(
  lignes: LigneAnalyse[],
  factures: Facture[],
  aujourdhui: string,
): SuiviEntreprise[] {
  const parNom = new Map<string, SuiviEntreprise>();
  const de = (nom: string) => {
    const k = cle(nom);
    let e = parNom.get(k);
    if (!e) {
      e = {
        entreprise: nom.trim(),
        commandes: 0,
        reste: 0,
        aViser: 0,
        enAttente: 0,
        echues: 0,
        montantEchu: 0,
      };
      parNom.set(k, e);
    }
    return e;
  };
  for (const l of lignes) {
    const reste = resteAFacturer(l);
    if (!l.entreprise || !l.numero_commande || reste <= 1) continue;
    const e = de(l.entreprise);
    e.commandes += 1;
    e.reste += reste;
  }
  for (const f of factures) {
    if (!f.fournisseur) continue;
    const etat = etatFacture(f);
    if (etat !== "a_viser" && etat !== "en_validation") continue;
    const e = de(f.fournisseur);
    if (etat === "a_viser") e.aViser += 1;
    else e.enAttente += 1;
    if (estEchue(f, aujourdhui)) {
      e.echues += 1;
      e.montantEchu += f.montant ?? 0;
    }
  }
  return [...parNom.values()].sort((a, b) => b.echues - a.echues || b.reste - a.reste);
}
