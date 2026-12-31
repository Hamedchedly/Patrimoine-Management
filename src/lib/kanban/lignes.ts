/**
 * Page « Opérations » : UNE liste de lignes par exercice, partagée par le tableau, le
 * Kanban et les compteurs (module pur). Le registre annuel décide seul de ce qui
 * appartient à l'exercice ; les deux vues ne peuvent donc pas diverger.
 */
import {
  LABEL_COLONNE,
  RANG_COLONNE_KANBAN,
  colonneDepuisExecution,
  construireCarteKanban,
  derniereModificationCarte,
  groupeDeColonne,
  type CarteKanban,
  type ColonneKanban,
  type CommandePasseeKanban,
  type GroupeKanban,
  type TriCartesKanban,
} from "./view.ts";
import { commandeReelleDepuisLigne, type CarteCommandeReelle } from "./reelles.ts";
import type { LigneRegistreAnnuel } from "../psp/suivi.view.ts";
import { statutExecutionDepuisCommandes, type SuiviOperationVue } from "../psp/suivi.foundation.ts";
import { engagementDe } from "../pilotage/planning.ts";
import { anneeDuReport, reporteeSur } from "../psp/reports.ts";
import { estNonRealisee, totaliser } from "../travaux/suivi.stats.ts";

type Commun = {
  key: string;
  tranche: string;
  adresse: string | null;
  ville: string | null;
  nature: string | null;
  corps_etat: string | null;
  ligne_budget: string | null;
  cc: string | null;
  montant: number | null;
  entreprise: string | null;
  numero: string | null;
  /** Dates des travaux venues du suivi importé (null sinon). */
  debut: string | null;
  fin: string | null;
  /** Montants importés du suivi annuel (0 ou null tant que rien n'est engagé). */
  engage: number | null;
  paye: number | null;
  colonne: ColonneKanban;
  /** Fin de travaux signalée à la main, pas encore confirmée par l'import. */
  signaleeTerminee: boolean;
  /** Programmée mais pas faite : gardée pour mémoire, sortie des listes à faire. */
  nonRealisee?: boolean;
  /** Opération marquée prioritaire dans la programmation. */
  urgent?: boolean;
  /** Date de réalisation promise ou demande en attente. */
  engagement?: string | null;
  /** Vient de cet exercice : suivie ici en « Hors Prog ». */
  report?: number | null;
  /** Basculée sur cette année : plus rien à faire sur l'exercice affiché. */
  reporteeSur?: number | null;
};
export type LigneOperation = Commun &
  ({ kind: "op"; carte: CarteKanban } | { kind: "cmd"; carte: CarteCommandeReelle });

/** Non réalisée ou reportée : plus rien à faire dessus sur l'exercice affiché. */
export const estEcartee = (l: Pick<LigneOperation, "nonRealisee" | "reporteeSur">): boolean =>
  !!l.nonRealisee || !!l.reporteeSur;

/** Clé d'indexation d'une clôture (« déclarée terminée »). */
export const cleLigne = (l: { kind: "op" | "cmd"; carte: { key: string } }): string =>
  l.kind === "op" ? `psp:${l.carte.key}` : l.carte.key;

export const groupeDeLigne = (l: LigneOperation): GroupeKanban =>
  l.signaleeTerminee ? "termines" : groupeDeColonne(l.colonne);

export const libelleEtat = (l: LigneOperation): string =>
  l.nonRealisee
    ? "Non réalisée"
    : l.reporteeSur
      ? `Reportée sur ${l.reporteeSur}`
      : l.signaleeTerminee
        ? "Terminée, à confirmer"
        : LABEL_COLONNE[l.colonne];

export function construireLignesOperations({
  registre,
  operations,
  exercice,
  commandesPassees,
  cloturees,
}: {
  registre: LigneRegistreAnnuel[];
  operations: Map<string, SuiviOperationVue>;
  exercice: number;
  commandesPassees: CommandePasseeKanban[];
  cloturees: Set<string>;
}): LigneOperation[] {
  const cpParLigne = new Map<string, CommandePasseeKanban>();
  for (const cp of commandesPassees) {
    if (cp.psp_ligne_id && !cpParLigne.has(cp.psp_ligne_id)) cpParLigne.set(cp.psp_ligne_id, cp);
  }
  const lignes: LigneOperation[] = [];
  for (const l of registre) {
    if (l.type === "commande") {
      const carte = commandeReelleDepuisLigne(l);
      if (!carte) continue;
      const colonne = l.commande
        ? colonneDepuisExecution(statutExecutionDepuisCommandes([l.commande], exercice))
        : "commande_passee";
      lignes.push({
        kind: "cmd",
        carte,
        key: carte.key,
        report: l.report ?? null,
        tranche: carte.tranche,
        adresse: carte.adresse,
        ville: carte.ville,
        nature: carte.nature,
        corps_etat: carte.corps_etat,
        ligne_budget: carte.ligne_budget,
        cc: carte.cc,
        montant: carte.montant,
        entreprise: carte.entreprise,
        numero: carte.numeroCommande,
        debut: l.execution?.date_demarrage ?? null,
        fin: l.execution?.date_fin ?? null,
        engage: l.engage,
        paye: l.paye,
        colonne,
        signaleeTerminee: colonne !== "fin_des_travaux" && cloturees.has(carte.key),
      });
      continue;
    }
    const op = l.pspLigneId ? operations.get(l.pspLigneId) : undefined;
    if (!op) continue;
    const base = construireCarteKanban(op, exercice, cpParLigne.get(op.identite.id) ?? null);
    const adresse = l.adresse_rue ?? base.adresse;
    const carte: CarteKanban = {
      ...base,
      adresse,
      cc: l.cc ?? base.cc,
      montant: base.montant ?? l.programme_annee ?? l.budget,
    };
    const commande = carte.commandesLiees[0];
    const sur = reporteeSur(op.programmation.ligne.remarques);
    lignes.push({
      kind: "op",
      carte,
      key: carte.key,
      tranche: carte.tranche,
      adresse,
      ville: l.ville,
      nature: carte.nature,
      corps_etat: carte.corps_etat,
      ligne_budget: carte.ligne_budget,
      cc: carte.cc,
      montant: carte.montant,
      entreprise:
        carte.commandePassee?.entreprise ??
        commande?.entreprise ??
        carte.devisRetenu?.entreprise ??
        null,
      numero: carte.commandePassee?.numero_commande ?? commande?.numero ?? null,
      debut: l.execution?.date_demarrage ?? carte.date_debut ?? null,
      fin: l.execution?.date_fin ?? carte.date_fin ?? null,
      engage: l.engage,
      paye: l.paye,
      colonne: carte.colonne,
      urgent: op.programmation.ligne.priorite === "prioritaire",
      engagement: engagementDe(op.programmation.ligne.remarques),
      report: anneeDuReport(op.programmation.ligne.remarques),
      reporteeSur: carte.commandePassee || commande ? null : sur,
      nonRealisee:
        estNonRealisee(op.programmation.ligne.remarques) && !carte.commandePassee && !commande,
      signaleeTerminee:
        op.execution.statut !== "travaux_termines" && cloturees.has(`psp:${carte.key}`),
    });
  }
  return lignes;
}

const normaliser = (s: string | null | undefined): string =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Tous les mots saisis doivent apparaître, quel que soit le champ. */
export function correspondRecherche(l: LigneOperation, q: string): boolean {
  const mots = normaliser(q).split(/\s+/).filter(Boolean);
  if (mots.length === 0) return true;
  const consultees = l.kind === "op" ? l.carte.entreprisesConsultees.map((e) => e.entreprise) : [];
  const texte = normaliser(
    [
      l.tranche,
      l.adresse,
      l.ville,
      l.nature,
      l.corps_etat,
      l.ligne_budget,
      l.cc,
      l.entreprise,
      l.numero,
      ...consultees,
    ].join(" "),
  );
  return mots.every((m) => texte.includes(m));
}

const parTranche = (a: LigneOperation, b: LigneOperation) =>
  a.tranche.localeCompare(b.tranche, "fr", { numeric: true });

const derniereModification = (l: LigneOperation): string =>
  (l.kind === "op" ? derniereModificationCarte(l.carte) : (l.carte.dateFin ?? l.carte.dateDebut)) ??
  "";

export function trierLignes(lignes: LigneOperation[], mode: TriCartesKanban): LigneOperation[] {
  const rang = (l: LigneOperation) => RANG_COLONNE_KANBAN[l.colonne];
  return [...lignes].sort((a, b) => {
    if (mode === "recent")
      return derniereModification(b).localeCompare(derniereModification(a)) || parTranche(a, b);
    if (mode === "etat") return rang(a) - rang(b) || parTranche(a, b);
    return parTranche(a, b) || rang(a) - rang(b);
  });
}

/**
 * Avant l'import du suivi annuel, l'engagé d'une ligne est celui de sa commande saisie à la
 * main ; dès l'import, seul le fichier compte.
 */
export const avecCommandesSaisies = (
  registre: LigneRegistreAnnuel[],
  commandesPassees: CommandePasseeKanban[],
  anneeImportee: boolean,
): LigneRegistreAnnuel[] => {
  if (anneeImportee || commandesPassees.length === 0) return registre;
  return registre.map((l) => {
    const saisie = commandesPassees.find((c) => c.psp_ligne_id && c.psp_ligne_id === l.pspLigneId);
    return saisie ? { ...l, engage: saisie.montant_prevu ?? 0 } : l;
  });
};

/**
 * Indicateurs de l'exercice : montants du registre (même calcul que la page Budget), avancement
 * compté sur les lignes affichées, donc identique aux colonnes du Kanban.
 */
export function kpiExercice(registre: LigneRegistreAnnuel[], lignes: LigneOperation[]) {
  const colonnes = (...c: ColonneKanban[]) =>
    lignes.filter((l) => !l.signaleeTerminee && c.includes(l.colonne)).length;
  return {
    ...totaliser(registre),
    totalOperations: lignes.length,
    enCours: lignes.filter((l) => groupeDeLigne(l) === "commande_travaux").length,
    terminees: lignes.filter((l) => groupeDeLigne(l) === "termines").length,
    devisSans: colonnes("sans_devis"),
    devisAttente: colonnes("demande_devis"),
    devisRecus: colonnes("devis_recus", "commande_a_passer"),
  };
}
export type KpiExercice = ReturnType<typeof kpiExercice>;
