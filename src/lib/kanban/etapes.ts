/**
 * LISTE DE CONTRÔLE d'une ligne (module PUR, testable) : devis, plan de prévention,
 * commande ISIS, travaux, facturation. Rien n'est stocké ici : chaque étape est déduite des
 * devis, des points avant travaux, de la commande et des montants importés.
 */
import { money0 } from "../formats.ts";
import {
  STATUT_POINT_LABELS,
  type PlanningOperation,
  type PointAvantTravaux,
} from "../psp/chantier.ts";
import type { LigneOperation } from "./lignes.ts";
import { RANG_COLONNE_KANBAN } from "./view.ts";

export const ETAPES = [
  { cle: "devis", label: "Devis" },
  { cle: "plan_prevention", label: "Plan de prévention", court: "Prévention" },
  { cle: "commande", label: "Commande ISIS" },
  { cle: "travaux", label: "Travaux" },
  { cle: "facturation", label: "Facturation" },
] as const;
export type CleEtape = (typeof ETAPES)[number]["cle"];
export type EtatEtape = "fait" | "en_cours" | "a_faire" | "sans_objet";
export type Etape = { cle: CleEtape; label: string; court: string; etat: EtatEtape; texte: string };

/** Libellé de l'étape pour les boutons « prochaine action ». */
export const ACTION_ETAPE: Record<CleEtape, string> = {
  devis: "Avancer les devis",
  plan_prevention: "Plan de prévention",
  commande: "Enregistrer la commande",
  travaux: "Suivre les travaux",
  facturation: "Voir la facturation",
};

const jour = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** Écart d'arrondi toléré entre l'engagé et le payé. */
const TOLERANCE = 1;

export const resteAFacturer = (l: { engage: number | null; paye: number | null }): number =>
  Math.max(0, (l.engage ?? 0) - (l.paye ?? 0));

export function etapesLigne(
  l: LigneOperation,
  points: PointAvantTravaux[],
  planning: PlanningOperation | null,
): Etape[] {
  const rang = RANG_COLONNE_KANBAN[l.colonne];
  const commandee = rang >= RANG_COLONNE_KANBAN.commande_passee;
  const terminee = l.colonne === "fin_des_travaux" || l.signaleeTerminee;

  const devis = (): [EtatEtape, string] => {
    if (l.kind === "cmd") return ["sans_objet", "Clos"];
    const retenu = l.carte.devisRetenu;
    if (retenu)
      return [
        "fait",
        [retenu.entreprise, retenu.montant && money0(retenu.montant)].filter(Boolean).join(", "),
      ];
    if (commandee) return ["fait", "Clos"];
    if (rang === RANG_COLONNE_KANBAN.commande_a_passer) return ["fait", "Devis choisi"];
    const { nb_devis_recus: recus, nb_demandes: demandes } = l.carte;
    if (recus > 0) return ["en_cours", `${recus} reçu${recus > 1 ? "s" : ""}, à choisir`];
    if (demandes > 0)
      return [
        "en_cours",
        l.carte.relance_necessaire ? "À relancer" : `${demandes} demandé${demandes > 1 ? "s" : ""}`,
      ];
    return ["a_faire", "À demander"];
  };

  const plan = (): [EtatEtape, string] => {
    const p = points.find((x) => x.cle === "plan_prevention");
    if (p) return [p.statut, STATUT_POINT_LABELS[p.statut]];
    // Une commande importée sans opération n'a pas de points avant travaux.
    if (l.kind === "cmd") return ["sans_objet", "Non suivi"];
    return ["a_faire", "À vérifier"];
  };

  const commande = (): [EtatEtape, string] => {
    if (l.numero) return ["fait", `n° ${l.numero}`];
    if (commandee) return ["fait", "Passée, numéro à compléter"];
    return [
      "a_faire",
      rang === RANG_COLONNE_KANBAN.commande_a_passer ? "À passer" : "Après le devis",
    ];
  };

  const travaux = (): [EtatEtape, string] => {
    if (terminee) return ["fait", l.signaleeTerminee ? "Terminés, à confirmer" : "Terminés"];
    const fin = planning?.fin_prevue;
    if (l.colonne === "travaux_en_cours")
      return ["en_cours", fin ? `En cours, fin le ${jour(fin)}` : "En cours"];
    const debut = planning?.debut_prevu;
    return ["a_faire", debut ? `Prévus le ${jour(debut)}` : "Dates à fixer"];
  };

  const facturation = (): [EtatEtape, string] => {
    const engage = l.engage ?? 0;
    const paye = l.paye ?? 0;
    if (engage > 0 && resteAFacturer(l) <= TOLERANCE) return ["fait", money0(paye)];
    if (paye > 0) return ["en_cours", `Reste ${money0(resteAFacturer(l))}`];
    return ["a_faire", engage > 0 ? `${money0(engage)} à facturer` : "Pas commencée"];
  };

  const calcul = { devis, plan_prevention: plan, commande, travaux, facturation };
  return ETAPES.map((e) => {
    const [etat, texte] = calcul[e.cle]();
    return { cle: e.cle, label: e.label, court: "court" in e ? e.court : e.label, etat, texte };
  });
}

/**
 * Première étape qui reste à faire. Une fois les travaux terminés, seule la facturation
 * compte : un plan de prévention jamais saisi n'est plus une action à mener.
 */
export const prochaineEtape = (etapes: Etape[]): Etape | null => {
  const ouverte = (e: Etape) => e.etat === "a_faire" || e.etat === "en_cours";
  const travauxFaits = etapes.some((e) => e.cle === "travaux" && e.etat === "fait");
  return etapes.find((e) => ouverte(e) && (!travauxFaits || e.cle === "facturation")) ?? null;
};

/** Texte à recopier dans ISIS au moment de passer la commande. */
export const ficheCommandeIsis = (l: LigneOperation): string => {
  const retenu = l.kind === "op" ? l.carte.devisRetenu : null;
  const devis = l.kind === "op" ? l.carte.op.consultation.devis_retenu : null;
  const lignes: Array<[string, string | null | undefined]> = [
    ["Tranche", l.tranche],
    ["Adresse", [l.adresse, l.ville].filter(Boolean).join(", ")],
    ["Travaux", l.nature],
    ["Corps d'état", l.corps_etat],
    ["Nature du budget", l.kind === "op" ? l.carte.categorie : null],
    ["Ligne budgétaire", l.ligne_budget],
    ["Entreprise", retenu?.entreprise ?? l.entreprise],
    ["Montant du devis", retenu?.montant ? money0(retenu.montant) : null],
    ["Référence du devis", devis?.document_reference],
    ["Date du devis", devis?.date_devis ? jour(devis.date_devis) : null],
    ["Budget programmé", l.montant ? money0(l.montant) : null],
  ];
  return lignes
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} : ${v}`)
    .join("\n");
};
