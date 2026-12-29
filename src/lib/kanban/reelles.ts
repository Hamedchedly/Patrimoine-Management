/** Commandes importées affichées dans Opérations (sans opération rattachée). */
import type { CarteKanban, GroupeKanban } from "./view.ts";
import type { LigneRegistreAnnuel } from "../psp/suivi.view.ts";

/** Carte « commande réelle » — ligne du registre annuel (type 'commande', non liée
 *  à une opération de devis) : une commande importée, en cours ou terminée. */
export type CarteCommandeReelle = {
  key: string;
  tranche: string;
  corps_etat: string | null;
  nature: string | null;
  adresse: string | null;
  ville: string | null;
  cc: string | null;
  montant: number | null;
  entreprise: string | null;
  numeroCommande: string | null;
  ligne_budget: string | null;
  etatTravaux: string | null;
  etat: LigneRegistreAnnuel["etat_annuel"];
  dateDebut: string | null;
  dateFin: string | null;
  groupe: GroupeKanban;
};

/** Cible d'un signalement « terminée » : une opération (ligne PSP) ou une commande réelle. */
export type CibleCloture =
  { kind: "op"; carte: CarteKanban } | { kind: "cmd"; carte: CarteCommandeReelle };

/** Libellé court de l'état annuel (badge sur les commandes réelles). */
export const ETAT_REEL_LABEL: Record<string, string> = {
  sans_commande: "Sans commande",
  en_cours: "En cours",
  terminee: "Terminée",
  a_verifier: "À vérifier",
};

/** Construit la carte d'une commande réelle (ligne du registre de type 'commande'). */
export function commandeReelleDepuisLigne(l: LigneRegistreAnnuel): CarteCommandeReelle | null {
  if (l.type !== "commande" || !l.commande) return null;
  const cmd = l.commande;
  return {
    key: `cmd:${l.id}`,
    tranche: l.tranche,
    corps_etat: l.corps_etat,
    nature: l.nature ?? cmd.descriptif ?? cmd.nature_analytique ?? null,
    adresse: l.adresse_rue ?? l.adresse,
    ville: l.ville,
    cc: l.cc,
    montant: cmd.budget ?? l.budget,
    entreprise: cmd.fournisseur ?? null,
    numeroCommande: cmd.numero_commande,
    ligne_budget: l.ligne_budget ?? cmd.ligne_budget ?? null,
    etatTravaux: cmd.etat_travaux ?? null,
    etat: l.etat_annuel,
    dateDebut: cmd.date_demarrage ?? null,
    dateFin: cmd.date_fin_travaux ?? null,
    groupe: l.etat_annuel === "terminee" ? "termines" : "commande_travaux",
  };
}
