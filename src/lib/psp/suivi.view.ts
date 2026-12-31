/**
 * PSP — V8.2 SUIVI OPÉRATION : vue tableau + KPI + comparatif devis (PUR).
 *
 * Consomme `SuiviOperationVue` (socle V8.1) et `statsDevis` (V7.10) sans
 * aucune écriture ni aucun MOCK. Filtres, tri et KPI sont purs et testables.
 */
import { statsDevis } from "./prep.ts";
import type { SuiviOperationVue } from "./suivi.foundation.ts";
import type { DevisSuivi } from "./suivi.foundation.ts";
import { ECART_ARRONDI, estSoldee } from "../travaux/suivi.stats.ts";
import { extraireErTexte, normaliserCodeEr } from "../commande/rattachement.lots.ts";

/** L'opération est-elle programmée (montant > 0) sur l'année donnée ? */
export const operationSurAnnee = (op: SuiviOperationVue, annee: number): boolean =>
  op.programmation.annees.some((a) => a.annee === annee && a.montant > 0);

// ── Comparatif devis ─────────────────────────────────────────────────────────

export type ComparatifDevis = {
  nb_devises: number;
  nb_sans_montant: number;
  min: number | null;
  moyenne: number | null;
  max: number | null;
  retenu: DevisSuivi | null;
};

/**
 * Comparatif des devis reçus : réutilise `statsDevis` (V7.10 — ignore les

 * montants null). Le devis retenu est mis en évidence, jamais imposé.
 */
export const comparatifDevis = (devis: DevisSuivi[]): ComparatifDevis => {
  const stats = statsDevis(devis);
  const reçu = devis.filter((d) => d.statut === "recu" || d.statut === "a_analyser");
  const retenu = devis.find((d) => d.statut === "retenu") ?? null;
  return {
    nb_devises: reçu.length,
    nb_sans_montant: devis.filter((d) => d.montant === null || d.montant === undefined).length,
    min: stats?.min ?? null,
    moyenne: stats?.moyenne ?? null,
    max: stats?.max ?? null,
    retenu,
  };
};

// ── Chaîne d'avancement (V8.2.1 §5) ─────────────────────────────────────────

export type EtapeAvancement = {
  code: string;
  label: string;
  atteint: boolean;
};

/**
 * Chaîne d'avancement d'une opération (états RÉELS, jamais inventés) :
 * PROGRAMMATION → CONSULTATION → DEMANDES DE DEVIS → DEVIS REÇUS →
 * DEVIS RETENU → COMMANDE → TRAVAUX EN COURS → TERMINÉ.
 * Consulté depuis `SuiviOperationVue` (socle V8.1) — aucun état stocké.
 */
export const etapesAvancement = (op: SuiviOperationVue): EtapeAvancement[] => {
  const ex = op.execution.statut;
  return [
    { code: "programmation", label: "Programmation", atteint: op.programmation.montant_total > 0 },
    {
      code: "consultation",
      label: "Consultation",
      atteint: op.consultation.nb_entreprises_consultees > 0,
    },
    {
      code: "demandes_devis",
      label: "Demandes de devis",
      atteint: op.consultation.nb_demandes > 0,
    },
    { code: "devis_recus", label: "Devis reçus", atteint: op.consultation.nb_devis_recus > 0 },
    { code: "devis_retenu", label: "Devis retenu", atteint: op.consultation.devis_retenu != null },
    { code: "commande", label: "Commande", atteint: op.commandes.nb_commandes > 0 },
    {
      code: "travaux_en_cours",
      label: "Travaux en cours",
      atteint: ex === "travaux_en_cours" || ex === "travaux_a_demarrer",
    },
    { code: "termine", label: "Terminé", atteint: ex === "travaux_termines" },
  ];
};

// ── V8.6.1 — REGISTRE OPÉRATIONNEL ANNUEL (dérivé des données RÉELLES) ─────────
//
// Le registre annuel répond à « qu'est-ce qui est réellement prévu cette année,
// qu'est-ce qui a été commandé et où en sont les travaux ? ». Les états sont
// DÉRIVÉS des données financières réelles (jamais inventés) :
//   · SANS COMMANDE  — aucune commande ;
//   · EN COURS       — commande + (payé vide OU payé < engagé) ;
//   · TERMINÉE       — commande + payé = engagé à l'arrondi près ;
//   · À VÉRIFIER     — incohérences (engagé vide avec commande, payé > engagé…).

export type EtatSuiviAnnuel = "sans_commande" | "en_cours" | "terminee" | "a_verifier";

export const ETAT_SUIVI_LABEL: Record<EtatSuiviAnnuel, string> = {
  sans_commande: "Sans commande",
  en_cours: "En cours",
  terminee: "Terminée",
  a_verifier: "À vérifier",
};

/** Dérive l'état opérationnel annuel (§6) — données RÉELLES, à l'arrondi près (ECART_ARRONDI). */
export const deriverEtatSuiviAnnuel = (input: {
  numeroCommande: string | null;
  engage: number | null;
  paye: number | null;
}): EtatSuiviAnnuel => {
  const { numeroCommande } = input;
  if (!numeroCommande) return "sans_commande";
  const e = typeof input.engage === "number" && Number.isFinite(input.engage) ? input.engage : null;
  const p = typeof input.paye === "number" && Number.isFinite(input.paye) ? input.paye : null;
  // §6.4 — commande existante mais engagé vide/invalide → À vérifier.
  if (e === null || e <= 0) return "a_verifier";
  // §6.2 — payé vide → En cours.
  if (p === null) return "en_cours";
  // §6.4 — payé > engagé → À vérifier.
  if (p - e > ECART_ARRONDI) return "a_verifier";
  // §6.3 — payé = engagé, à l'arrondi près → Terminée.
  if (estSoldee({ engage: e, paye: p })) return "terminee";
  // §6.2 — payé < engagé → En cours.
  return "en_cours";
};

/** Une commande annuelle réelle (travaux_commandes, lecture seule). */
export type CommandeAnnuelle = {
  id: string;
  numero_commande: string | null;
  tranche_code: string | null;
  adresse: string | null;
  corps_etat: string | null;
  nature_analytique: string | null;
  charge_clientele: string | null;
  ligne_budget: string | null;
  descriptif: string | null;
  budget: number | null;
  fournisseur: string | null;
  etat_commande: string | null;
  engage: number | null;
  paye: number | null;
  solde: number | null;
  etat_travaux: string | null;
  date_demarrage: string | null;
  date_fin_travaux: string | null;
  annee_exercice: number | null;
};

/**
 * Ligne du registre annuel. `type: "operation"` = opération PAT S11 (psp_lignes,
 * éventuellement rattachée à une commande) ; `type: "commande"` = commande
 * annuelle non encore rattachée (données réelles du fichier annuel importé).
 */
export type LigneRegistreAnnuel = {
  /** Exercice d'origine d'une ligne reportée. */
  report?: number | null;
  type: "operation" | "commande";
  /** psp_lignes.id (operation) ou travaux_commandes.id (commande). */
  id: string;
  pspLigneId: string | null;
  origine: "psp" | "hors_psp";
  tranche: string;
  sous_secteur: string | null;
  cc: string | null;
  corps_etat: string | null;
  nature: string | null;
  adresse: string | null;
  /** V8.16n — adresse de rue (périmètre) — « null » si non disponible. */
  adresse_rue: string | null;
  /** V8.16o — ville (localité de la tranche). */
  ville: string | null;
  /** V8.16o — entreprises auxquelles une demande de devis a été envoyée. */
  entreprises: string[];
  ligne_budget: string | null;
  cle_budget: string | null;
  budget: number | null;
  programme_annee: number | null;
  commande: CommandeAnnuelle | null;
  // V8.16 — engagé/payé au niveau LIGNE : montant_engage/paye des lignes suivi sans
  // commande, sinon ceux de la commande liée (source unique pour les KPI annuels).
  engage: number | null;
  paye: number | null;
  etat_annuel: EtatSuiviAnnuel;
  consultation: {
    nb_demandes: number;
    nb_devis_recus: number;
    statut: string;
    statut_label: string;
  };
  execution: {
    etat_travaux: string | null;
    date_demarrage: string | null;
    date_fin: string | null;
  };
};

/** Construit une ligne du registre annuel (données RÉELLES, aucun MOCK). */
export const construireLigneRegistreAnnuel = (input: {
  type: "operation" | "commande";
  id: string;
  pspLigneId: string | null;
  origine: "psp" | "hors_psp";
  tranche: string;
  sousSecteur?: string | null;
  cc?: string | null;
  corpsEtat?: string | null;
  nature?: string | null;
  adresse?: string | null;
  /** V8.16n — adresse de rue (périmètre patrimonial). */
  adresseRue?: string | null;
  /** V8.16o — ville (localité de la tranche). */
  ville?: string | null;
  /** V8.16o — entreprises auxquelles une demande de devis a été envoyée. */
  entreprises?: string[];
  ligneBudget?: string | null;
  /** Ligne programmée sans numéro budgétaire : identifiant qui en tient lieu. */
  cleBudget?: string | null;
  budget?: number | null;
  programmeAnnee?: number | null;
  commande?: CommandeAnnuelle | null;
  /** Exercice d'origine d'une ligne reportée. */
  report?: number | null;
  // V8.16 — engagé/payé de la ligne suivi sans commande (montant_engage/paye).
  engage?: number | null;
  paye?: number | null;
  consultation?: {
    nb_demandes: number;
    nb_devis_recus: number;
    statut: string;
    statut_label: string;
  };
}): LigneRegistreAnnuel => {
  const commande = input.commande ?? null;
  const etat_annuel = deriverEtatSuiviAnnuel({
    numeroCommande: commande?.numero_commande ?? null,
    engage: commande?.engage ?? null,
    paye: commande?.paye ?? null,
  });
  return {
    type: input.type,
    id: input.id,
    pspLigneId: input.pspLigneId,
    origine: input.origine,
    tranche: input.tranche,
    sous_secteur: input.sousSecteur ?? null,
    cc: input.cc ?? null,
    corps_etat: input.corpsEtat ?? null,
    nature: input.nature ?? null,
    adresse: input.adresse ?? null,
    adresse_rue: input.adresseRue ?? null,
    ville: input.ville ?? null,
    entreprises: input.entreprises ?? [],
    ligne_budget: input.ligneBudget ?? null,
    cle_budget: input.cleBudget ?? null,
    budget: input.budget ?? null,
    programme_annee: input.programmeAnnee ?? null,
    commande,
    report: input.report ?? null,
    // V8.16 — engagé/payé ligne (suivi sans commande), sinon de la commande liée.
    engage: input.engage ?? commande?.engage ?? null,
    paye: input.paye ?? commande?.paye ?? null,
    etat_annuel,
    consultation: input.consultation ?? {
      nb_demandes: 0,
      nb_devis_recus: 0,
      statut: "a_lancer",
      statut_label: "Aucune demande",
    },
    execution: {
      etat_travaux: commande?.etat_travaux ?? null,
      date_demarrage: commande?.date_demarrage ?? null,
      date_fin: commande?.date_fin_travaux ?? null,
    },
  };
};

// ── V8.10 — ONGLETS DEMANDES DE DEVIS (avancement devis) ─────────────────────
// Filtre d'avancement des demandes de devis, commun aux deux onglets de /suivi
// (« Suivi annuel » sans commande + « PSP »). Dérivé des données RÉELLES de
// consultation (psp_devis) — aucun état stocké, aucun MOCK.

export type AvancementDevis = "sans_devis" | "attente_devis" | "devis_recus";

/** Avancement devis d'une consultation (dérivé — 3 états uniquement). */
export const avancementDevis = (c: {
  nb_demandes: number;
  nb_devis_recus: number;
}): AvancementDevis => {
  if (c.nb_devis_recus > 0) return "devis_recus";
  if (c.nb_demandes > 0) return "attente_devis";
  return "sans_devis";
};

export const adresseRueDepuisPerimetre = (
  perimetres: Array<{ rue?: string | null; numero?: string | null }>,
): string | null => {
  const per = perimetres.find((p) => p.rue && p.rue !== "Adresse inconnue");
  if (!per?.rue) return null;
  return [per.numero, per.rue].filter(Boolean).join(" ");
};

/** V8.16o — ville depuis « LIBELLÉ – LOCALITÉ » ou « RUE, VILLE » (dernier segment). */
export const villeDepuisAdresse = (adresse: string | null): string | null => {
  if (!adresse) return null;
  const parts = adresse
    .split(/[–,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.at(-1) ?? null;
};

/** Ligne commune des onglets « demandes de devis » — les deux onglets partagent
 *  le même tableau ; la fiche opération s'ouvre via pspLigneId. */
export type LigneDemandeDevis = {
  key: string;
  pspLigneId: string | null;
  tranche: string;
  adresse: string | null;
  /** V8.16n — adresse de rue (périmètre) — à afficher avec l'adresse. */
  adresse_rue?: string | null;
  /** V8.18 — interférence ER signalée (ER affiché ≠ ER détecté) — message à afficher. */
  adresse_ambigu?: string | null;
  /** V8.16o — ville (localité de la tranche). */
  ville?: string | null;
  /** V8.16o — entreprises auxquelles une demande de devis a été envoyée. */
  entreprises?: string[];
  cc: string | null;
  corps_etat: string | null;
  nature: string | null;
  /** V8.16m — ligne budgétaire (LB) — « — » si absente. */
  ligne_budget?: string | null;
  origine: "psp" | "hors_psp";
  /** Montant programmé sur l'année de l'onglet — nul si hors programme. */
  montant: number | null;
  nb_demandes: number;
  nb_devis_recus: number;
  statut_consultation: string;
  statut_consultation_label: string;
  avancement: AvancementDevis;
};

/** Construit une LigneDemandeDevis depuis une vue opération (SuiviOperationVue),
 *  pour l'année donnée (montant programmé sur cette année). */
export const ligneDemandeDevisDepuisOperation = (
  op: SuiviOperationVue,
  annee: number,
): LigneDemandeDevis => {
  const prog = op.programmation.annees.find((a) => a.annee === annee);
  return {
    key: op.identite.id,
    pspLigneId: op.identite.id,
    tranche: op.identite.tranche,
    adresse: op.programmation.adresse,
    // V8.16z — adresse résolue depuis le périmètre (lots ER) par le serveur,
    // sinon repli historique (périmètre rue/adresse).
    adresse_rue:
      op.programmation.adresse_rue ?? adresseRueDepuisPerimetre(op.programmation.perimetre),
    ville: villeDepuisAdresse(op.programmation.adresse),
    entreprises: op.consultation.entreprises.map((e) => e.entreprise).filter(Boolean),
    cc: op.programmation.cc,
    corps_etat: op.programmation.corps_etat,
    nature: op.programmation.nature,
    origine: op.identite.origine,
    ligne_budget: op.programmation.ligne.ligne_budget ?? null,
    montant: prog && prog.montant > 0 ? prog.montant : null,
    nb_demandes: op.consultation.nb_demandes,
    nb_devis_recus: op.consultation.nb_devis_recus,
    statut_consultation: op.consultation.statut,
    statut_consultation_label: op.consultation.statut_label,
    avancement: avancementDevis(op.consultation),
  };
};

// ── V8.18 — Adresse ER (lot) des lignes de devis ──────────────────────────────

/** Lot résolu léger (retour du serveur `getLotsParRefsEr`). */
export type LotErLeger = {
  code_patrimoine: string;
  adresse: string | null;
  ville: string | null;
};

/** Indexe des lots par clé de code ER (insensible casse/ponctuation). */
export const indexerLotsParCode = (lots: LotErLeger[]): Map<string, LotErLeger> => {
  const index = new Map<string, LotErLeger>();
  for (const l of lots) {
    const cle = normaliserCodeEr(l.code_patrimoine);
    if (cle && !index.has(cle)) index.set(cle, l);
  }
  return index;
};

const libelleAdresseLots = (lots: LotErLeger[]): string => {
  const groupes = new Map<string, { base: string; ville: string; codes: string[] }>();
  for (const l of lots) {
    const base = (l.adresse ?? "").trim();
    const ville = (l.ville ?? "").trim();
    const cle = `${base}|${ville}`;
    const g = groupes.get(cle) ?? { base, ville, codes: [] };
    if (l.code_patrimoine) g.codes.push(l.code_patrimoine);
    groupes.set(cle, g);
  }
  const parts: string[] = [];
  for (const g of groupes.values()) {
    const adr = [g.base, g.ville].filter(Boolean).join(", ");
    parts.push(`${adr || "—"} - ${g.codes.join(" / ")}`);
  }
  return parts.join(" ; ");
};

/**
 * V8.18 — applique l'adresse de l'ER (lot) réel sur une ligne de devis.
 *  · ER détecté dans l'adresse/nature de la ligne et résolu dans `lotsParCode` → l'adresse
 *    d'affichage (`adresse_rue`) devient celle du/des lots ;
 *  · si l'adresse affichée référence déjà un ER différent → interférence (`adresse_ambigu`),
 *    l'adresse structurée reste prioritaire ;
 *  · retourne une NOUVELLE ligne (aucune mutation). Aucun ER résolu → ligne inchangée.
 */
export const appliquerErAdresse = (
  ligne: LigneDemandeDevis,
  lotsParCode: Map<string, LotErLeger>,
): LigneDemandeDevis => {
  const refs = new Set([...extraireErTexte(ligne.adresse), ...extraireErTexte(ligne.nature)]);
  const lots: LotErLeger[] = [];
  for (const ref of refs) {
    const lot = lotsParCode.get(normaliserCodeEr(ref));
    if (lot && !lots.includes(lot)) lots.push(lot);
  }
  if (lots.length === 0) return ligne;

  const codes = lots.map((l) => l.code_patrimoine).filter(Boolean);
  const courant = (ligne.adresse_rue ?? ligne.adresse ?? "").trim();
  const refsCourantRaw = extraireErTexte(courant);
  const refsCourant = new Set(refsCourantRaw.map((r) => normaliserCodeEr(r)).filter(Boolean));
  const codesNorm = new Set(codes.map((c) => normaliserCodeEr(c)).filter(Boolean));

  // Adresse structurée qui référence déjà un/des ER : pas de surcharge, mais on signale
  // une interférence si elle référence un ER différent de celui détecté dans le texte.
  if (refsCourant.size > 0) {
    const differents = [...refsCourant].filter((c) => !codesNorm.has(c));
    return {
      ...ligne,
      adresse_ambigu:
        differents.length > 0
          ? `ER affiché (${refsCourantRaw.join(", ")}) ≠ ER détecté (${codes.join(", ")})`
          : null,
    };
  }

  // Aucun ER dans l'adresse affichée → on bascule sur l'adresse du/des lots détectés.
  return { ...ligne, adresse_rue: libelleAdresseLots(lots), adresse_ambigu: null };
};
