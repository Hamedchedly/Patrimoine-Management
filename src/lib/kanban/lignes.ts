/**
 * Page « Opérations » : UNE liste de lignes par exercice, partagée par le tableau, le
 * Kanban et les compteurs (module pur). Le registre annuel décide seul de ce qui
 * appartient à l'exercice ; les deux vues ne peuvent donc pas diverger.
 */
import {
  LABEL_COLONNE,
  RANG_COLONNE_KANBAN,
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
import { avancementDevis, kpiRegistreAnnuel, type LigneRegistreAnnuel } from "../psp/suivi.view.ts";
import type { SuiviOperationVue } from "../psp/suivi.foundation.ts";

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
  /** Montants importés du suivi annuel (0 ou null tant que rien n'est engagé). */
  engage: number | null;
  paye: number | null;
  colonne: ColonneKanban;
  /** Fin de travaux signalée à la main, pas encore confirmée par l'import. */
  signaleeTerminee: boolean;
};
export type LigneOperation = Commun &
  ({ kind: "op"; carte: CarteKanban } | { kind: "cmd"; carte: CarteCommandeReelle });

/** Clé d'indexation d'une clôture (« déclarée terminée »). */
export const cleLigne = (l: { kind: "op" | "cmd"; carte: { key: string } }): string =>
  l.kind === "op" ? `psp:${l.carte.key}` : l.carte.key;

export const groupeDeLigne = (l: LigneOperation): GroupeKanban =>
  l.signaleeTerminee ? "termines" : groupeDeColonne(l.colonne);

export const libelleEtat = (l: LigneOperation): string =>
  l.signaleeTerminee ? "Terminée, à confirmer" : LABEL_COLONNE[l.colonne];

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
      const terminee = carte.etat === "terminee";
      lignes.push({
        kind: "cmd",
        carte,
        key: carte.key,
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
        engage: l.engage,
        paye: l.paye,
        colonne: terminee
          ? "fin_des_travaux"
          : carte.etat === "en_cours"
            ? "travaux_en_cours"
            : "commande_passee",
        signaleeTerminee: !terminee && cloturees.has(carte.key),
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
      engage: l.engage,
      paye: l.paye,
      colonne: carte.colonne,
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

/** Indicateurs de l'exercice : calcul unique pour toutes les vues. */
export function kpiExercice(registre: LigneRegistreAnnuel[]) {
  const k = kpiRegistreAnnuel(registre);
  const sansCommande = registre.filter(
    (l) => l.type === "operation" && l.etat_annuel === "sans_commande",
  );
  const devis = (a: string) =>
    sansCommande.filter((l) => avancementDevis(l.consultation) === a).length;
  // Exercice à venir : pas encore de ligne budgétaire importée, on additionne le programme.
  const programme = registre.reduce((s, l) => s + (l.programme_annee ?? 0), 0);
  const aVenir = !registre.some((l) => l.commande);
  return {
    totalOperations: k.operations,
    budgetProgramme: aVenir ? programme : k.budgetProgramme,
    engage: k.budgetEngage,
    paye: k.budgetPaye,
    travauxEnCours: k.travauxEnCours,
    terminees: k.terminees,
    devisSans: devis("sans_devis"),
    devisAttente: devis("attente_devis"),
    devisRecus: devis("devis_recus"),
  };
}
