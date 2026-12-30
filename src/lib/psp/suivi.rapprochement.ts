/**
 * V8.5.1 — MOTEUR DE DÉTECTION DE CORRESPONDANCES (pur, réversible).
 *
 * Répond à : « Cette commande importée correspond-elle probablement à cette
 * opération existante ? » — SANS créer de lien, SANS modifier de données.
 *
 * Règles absolues :
 *  · aucune écriture (ni psp_command_links, ni psp_lignes, ni travaux_commandes) ;
 *  · identité opération = psp_lignes.id, identité commande = travaux_commandes.id ;
 *  · JAMAIS TR+C comme identité (deux opérations peuvent partager TR+C) ;
 *  · un champ absent n'est pas une différence ;
 *  · même tranche, n° de ligne et nature → AUTO ; un n° de ligne différent interdit AUTO ;
 *  · une différence de montant seule ne demande pas de confirmation ;
 *  · ambiguïté (écart < SEUIL_ECART_AMBIGUITE) → A_CONFIRMER.
 *
 * Sources de vérité : patrimoine (tranches/lots/CC) · programmation (psp_lignes,
 * psp_ligne_patrimoine) · consultation (psp_devis) · commandes/exécution
 * (travaux_commandes + imports) · rapprochement (psp_command_links).
 */
import { normaliserTexte } from "./suivi.foundation.ts";
import { rueDe } from "../adresses.ts";
import { cleLigneBudget } from "../travaux/rattachement.ts";

// ── Types d'entrée (structures STRUCTURELLES — alignées sur le schéma réel) ────

/** Ligne PSP (`psp_lignes`) — champs utilisés par le moteur. */
export interface OperationRapprochement {
  id: string;
  tranche_code: string;
  categorie: string | null;
  corps_etat: string | null;
  nature_travaux: string | null;
  ligne_budget: string | null;
  origine: string;
  /** Montant total programmé (somme des années) — peut être 0/absent. */
  montant_total: number | null;
  /** Périmètres patrimoine (`psp_ligne_patrimoine`). */
  perimetres: PerimetreRapprochement[];
  /** Entreprises consultées via devis (fournisseur_id, nom). */
  entreprises_consultees: { fournisseur_id: string | null; entreprise: string | null }[];
}

export interface PerimetreRapprochement {
  id?: string;
  niveau: string;
  rue: string | null;
  numero: string | null;
  lot_id: string | null;
}

/** Commande importée (`travaux_commandes`) — lecture seule. */
export interface CommandeRapprochement {
  id: string;
  numero_commande: string | null;
  tranche_code: string | null;
  adresse: string | null;
  corps_etat: string | null;
  descriptif: string | null;
  fournisseur: string | null;
  numero_fournisseur: string | null;
  budget: number | null;
  annee_exercice: number | null;
  nature_analytique?: string | null;
  ligne_budget?: string | null;
}

/** Lien existant (`psp_command_links`) — lecture seule. */
export interface LienRapprochement {
  id: string;
  commande_id: string;
  psp_ligne_id: string | null;
  methode: string | null;
  confiance: number | null;
  statut: string | null;
}

/** Référentiel fournisseurs + alias (lecture seule). */
export interface FournisseurRapprochement {
  id: string;
  nom: string | null;
  aliases: string[];
}

// ── Configuration centralisée (UNIQUE) ────────────────────────────────────────

export const POIDS_RAPPROCHEMENT = {
  tranche: 25,
  adresse: 25,
  corpsEtat: 15,
  nature: 15,
  entreprise: 10,
  montant: 5,
  annee: 5,
} as const;

export const SEUILS_RAPPROCHEMENT = {
  /** Score minimum pour AUTO. */
  auto: 90,
  /** Score minimum pour A_CONFIRMER. */
  aConfirmer: 60,
  /** Écart minimal entre 1er et 2e candidat pour éviter l'ambiguïté. */
  ecartAmbiguite: 10,
  /** Au-delà, l'écart de montant est signalé (sans bloquer). */
  montantEcartMax: 0.3,
} as const;

/** Termes génériques ignorés dans la comparaison des descriptifs. */
export const TERMES_GENERIQUES_DESCRIPTIF = new Set([
  "travaux",
  "prestation",
  "prestations",
  "remplacement",
  "remplacements",
  "renovation",
  "rehabilitation",
  "refection",
  "reparation",
  "reparations",
  "mise",
  "mises",
  "divers",
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "et",
  "au",
  "aux",
]);

// ── Résultat ──────────────────────────────────────────────────────────────────

export type NiveauRapprochement = "AUTO" | "A_CONFIRMER" | "MANUEL" | "NON_RAPPROCHE";

export interface CriteresRapprochement {
  tranche: string;
  adresse: string;
  corpsEtat: string;
  nature: string;
  entreprise: string;
  montant: string;
  annee: string;
  lien?: string;
}

export interface PropositionRapprochement {
  operationId: string;
  commandeId: string;
  score: number;
  niveau: NiveauRapprochement;
  raisons: string[];
  conflits: string[];
  criteres: CriteresRapprochement;
  /** Candidats alternatifs (id + score) si ambiguïté. */
  candidatsAlternatifs: { operationId: string; score: number }[];
  /** Déjà lié ? (commande déjà rattachée à une opération). */
  dejaLie: boolean;
  operationLieeId: string | null;
  methodeLien: string | null;
  statutLien: string | null;
}

// ── Normalisation (fonctions pures, testables) ────────────────────────────────

/** Normalise un numéro de commande (retire espaces/séparateurs). */
export const normaliserNumeroCommande = (v: string | null | undefined): string =>
  normaliserTexte(v).replace(/[^a-z0-9]/g, "");

/** Normalise une tranche (TR1977 → 1977, 1977 → 1977). */
export const normaliserTranche = (v: string | null | undefined): string =>
  normaliserTexte(v)
    .replace(/^tr/, "")
    .replace(/[^a-z0-9]/g, "");

/** Normalise un code ER (ER.123, ER 123, er-123 → er123). */
export const normaliserEr = (v: string | null | undefined): string =>
  normaliserTexte(v)
    .replace(/^er[.\s-]*/, "")
    .replace(/[^a-z0-9]/g, "");

/** Normalise une adresse (espaces multiples, ponctuation légère). */
export const normaliserAdresse = (v: string | null | undefined): string =>
  normaliserTexte(v)
    .replace(/\s+/g, " ")
    .replace(/[.,;:]/g, "")
    .trim();

/** Normalise une entreprise (nom). */
export const normaliserEntreprise = (v: string | null | undefined): string =>
  normaliserTexte(v).replace(/\s+/g, " ").trim();

/** Normalise un corps d'état (extrait le libellé et normalise). */
export const normaliserCorpsEtat = (v: string | null | undefined): string => {
  const brut = normaliserTexte(v).replace(/\s+/g, " ").trim();
  // "(c) Isolation" → "isolation"
  return brut.replace(/^\([a-z0-9]+\)\s*/, "");
};

/** Tokenise un descriptif en termes significatifs (filtre les génériques). */
export const tokensSignificatifs = (v: string | null | undefined): string[] => {
  const texte = normaliserTexte(v).replace(/\s+/g, " ");
  return texte
    .split(/[\s/]+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ""))
    .filter((t) => t.length > 2 && !TERMES_GENERIQUES_DESCRIPTIF.has(t));
};

/** Jaccard sur les termes significatifs (0..1). */
export const similariteDescriptif = (
  a: string | null | undefined,
  b: string | null | undefined,
): number => {
  const ta = tokensSignificatifs(a);
  const tb = tokensSignificatifs(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const setA = new Set(ta);
  const setB = new Set(tb);
  let commun = 0;
  for (const t of setA) if (setB.has(t)) commun++;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : commun / union;
};

/** Comparaison relative de montants (null si un côté absent). */
export const ecartRelatifMontant = (a: number | null, b: number | null): number | null => {
  if (a == null || b == null || a === 0) return null;
  return Math.abs(a - b) / Math.abs(a);
};

// ── Matching entreprise (réutilise le référentiel existant) ───────────────────

type CorrespondanceEntreprise = "exacte" | "alias" | "similaire" | "absente";

/**
 * Compare les entreprises consultées d'une opération à une commande.
 * Sources : psp_devis (opération) + fournisseurs/aliases (référentiel) +
 * travaux_commandes.fournisseur / numero_fournisseur (commande).
 */
export const correspondanceEntreprise = (
  operationEntreprises: { fournisseur_id: string | null; entreprise: string | null }[],
  commande: Pick<CommandeRapprochement, "fournisseur" | "numero_fournisseur">,
  fournisseurs: FournisseurRapprochement[],
): { type: CorrespondanceEntreprise; raison: string } => {
  if (operationEntreprises.length === 0)
    return { type: "absente", raison: "Aucune entreprise consultée" };
  const fournisseurCommande = normaliserEntreprise(commande.fournisseur);
  const numeroFournisseur = normaliserEntreprise(commande.numero_fournisseur);

  for (const opE of operationEntreprises) {
    const ref = fournisseurs.find((f) => f.id === opE.fournisseur_id);
    if (ref) {
      const aliases = ref.aliases.map((a) => normaliserEntreprise(a));
      if (numeroFournisseur && aliases.includes(numeroFournisseur)) {
        return { type: "alias", raison: "Entreprise via alias fournisseur" };
      }
      if (
        fournisseurCommande &&
        aliases.some((a) => a.includes(fournisseurCommande) || fournisseurCommande.includes(a))
      ) {
        return { type: "alias", raison: "Entreprise via alias fournisseur" };
      }
    }
    const nomOp = normaliserEntreprise(opE.entreprise);
    if (
      nomOp &&
      fournisseurCommande &&
      (nomOp === fournisseurCommande ||
        nomOp.includes(fournisseurCommande) ||
        fournisseurCommande.includes(nomOp))
    ) {
      return { type: "exacte", raison: "Entreprise identique" };
    }
  }
  return { type: "similaire", raison: "Entreprise absente ou non comparable" };
};

// ── Adresse / ER ──────────────────────────────────────────────────────────────

type CorrespondanceAdresse = "er_exact" | "adresse_exacte" | "rue_seule" | "different" | "absente";

export const correspondanceAdresse = (
  perimetres: PerimetreRapprochement[],
  commandeAdresse: string | null,
  lotCodesParTranche: Record<string, string[]>,
): { type: CorrespondanceAdresse; raison: string } => {
  const adr = normaliserAdresse(commandeAdresse);
  if (!adr) return { type: "absente", raison: "Adresse commande absente" };

  // ER exact : un lot du périmètre dont le code ER apparaît dans l'adresse.
  for (const p of perimetres) {
    if (p.niveau === "lot" && p.lot_id) {
      const codes = lotCodesParTranche[p.lot_id] ?? [];
      for (const code of codes) {
        const er = normaliserEr(code);
        if (er && er.length >= 3 && adr.includes(er)) {
          return { type: "er_exact", raison: "ER identique" };
        }
      }
    }
  }

  // Adresse exacte (rue + numéro) si un périmètre porte une adresse.
  const adresseComplete = perimetres
    .map((p) => normaliserAdresse([p.numero, p.rue].filter(Boolean).join(" ")))
    .filter(Boolean);
  for (const a of adresseComplete) {
    if (a && (adr.includes(a) || a.includes(adr))) {
      return { type: "adresse_exacte", raison: "Adresse identique (rue + numéro)" };
    }
  }
  // Rue seule
  const rueCommande = normaliserAdresse(rueDe(commandeAdresse));
  for (const p of perimetres) {
    const r = normaliserAdresse(p.rue);
    if (r && (rueCommande.includes(r) || r.includes(rueCommande))) {
      return { type: "rue_seule", raison: "Rue identique (périmètre rue/adresse)" };
    }
  }
  return { type: "different", raison: "Adresse différente" };
};

// ── Moteur principal ──────────────────────────────────────────────────────────

export interface AnalyseRapprochementOptions {
  operation: OperationRapprochement;
  commandes: CommandeRapprochement[];
  liens: LienRapprochement[];
  fournisseurs: FournisseurRapprochement[];
  /** lot_id → codes ER (pour la correspondance ER). */
  lotCodesParTranche?: Record<string, string[]>;
}

/**
 * Propose les correspondances commande → opération (0..N).
 * Pure : aucune écriture. Produit des recommandations explicables.
 */
export const proposerRapprochements = (
  options: AnalyseRapprochementOptions,
): PropositionRapprochement[] => {
  const { operation, commandes, liens, fournisseurs, lotCodesParTranche = {} } = options;
  const propositions: PropositionRapprochement[] = [];

  for (const commande of commandes) {
    const proposition = evaluerCorrespondance(
      operation,
      commande,
      liens,
      fournisseurs,
      lotCodesParTranche,
    );
    if (proposition.niveau !== "NON_RAPPROCHE") propositions.push(proposition);
  }

  // Tri par score décroissant, puis résolution de l'ambiguïté.
  propositions.sort((a, b) => b.score - a.score);
  return propositions.map((p, i) => {
    const suivant = propositions[i + 1];
    const ecart = suivant ? p.score - suivant.score : Infinity;
    if (p.niveau === "AUTO" && ecart < SEUILS_RAPPROCHEMENT.ecartAmbiguite) {
      return {
        ...p,
        niveau: "A_CONFIRMER",
        conflits: [...p.conflits, "Plusieurs candidats proches — confirmation humaine requise"],
        candidatsAlternatifs: [
          ...propositions.slice(i + 1).map((x) => ({ operationId: x.operationId, score: x.score })),
        ].slice(0, 2),
      };
    }
    return p;
  });
};

/** Évalue une seule paire opération ↔ commande. */
export const evaluerCorrespondance = (
  operation: OperationRapprochement,
  commande: CommandeRapprochement,
  liens: LienRapprochement[],
  fournisseurs: FournisseurRapprochement[],
  lotCodesParTranche: Record<string, string[]> = {},
): PropositionRapprochement => {
  const raisons: string[] = [];
  const conflits: string[] = [];
  let score = 0;
  const criteres: CriteresRapprochement = {
    tranche: "",
    adresse: "",
    corpsEtat: "",
    nature: "",
    entreprise: "",
    montant: "",
    annee: "",
  };
  criteres.tranche = "exact";
  const trOp = normaliserTranche(operation.tranche_code);
  const trCmd = normaliserTranche(commande.tranche_code);
  if (trOp && trCmd && trOp === trCmd) {
    score += POIDS_RAPPROCHEMENT.tranche;
    raisons.push("TR identique");
    criteres.tranche = "exact";
  } else if (trOp && trCmd && trOp !== trCmd) {
    criteres.tranche = "different";
    conflits.push("TR différente");
  } else {
    criteres.tranche = "inconnu";
  }

  // ── C. Adresse / ER ─────────────────────────────────────────────────────────
  const adr = correspondanceAdresse(operation.perimetres, commande.adresse, lotCodesParTranche);
  if (adr.type === "er_exact") {
    score += POIDS_RAPPROCHEMENT.adresse;
    raisons.push(adr.raison);
    criteres.adresse = "er_exact";
  } else if (adr.type === "adresse_exacte") {
    score += POIDS_RAPPROCHEMENT.adresse;
    raisons.push(adr.raison);
    criteres.adresse = "adresse_exacte";
  } else if (adr.type === "rue_seule") {
    score += Math.round(POIDS_RAPPROCHEMENT.adresse * 0.6);
    raisons.push(adr.raison);
    criteres.adresse = "rue_seule";
  } else if (adr.type === "different") {
    criteres.adresse = "different";
  } else {
    criteres.adresse = "inconnu";
  }

  // ── D. Corps d'état ─────────────────────────────────────────────────────────
  const ceOp = normaliserCorpsEtat(operation.corps_etat);
  const ceCmd = normaliserCorpsEtat(commande.corps_etat);
  if (ceOp && ceCmd && (ceOp === ceCmd || ceOp.includes(ceCmd) || ceCmd.includes(ceOp))) {
    score += POIDS_RAPPROCHEMENT.corpsEtat;
    raisons.push("Corps d'état identique");
    criteres.corpsEtat = "exact";
  } else if (ceOp && ceCmd && ceOp !== ceCmd) {
    criteres.corpsEtat = "different";
    conflits.push("Corps d'état différent");
  } else {
    criteres.corpsEtat = "inconnu";
  }

  // ── F. Nature / descriptif ──────────────────────────────────────────────────
  const sim = similariteDescriptif(operation.nature_travaux, commande.descriptif);
  if (sim >= 0.6) {
    score += Math.round(POIDS_RAPPROCHEMENT.nature * sim);
    raisons.push("Descriptif proche");
    criteres.nature = "proche";
  } else if (sim >= 0.3) {
    score += Math.round(POIDS_RAPPROCHEMENT.nature * 0.4);
    criteres.nature = "partiel";
  } else if (
    tokensSignificatifs(operation.nature_travaux).length > 0 &&
    tokensSignificatifs(commande.descriptif).length > 0
  ) {
    criteres.nature = "different";
    conflits.push("Descriptif différent");
  } else {
    criteres.nature = "inconnu";
  }

  // ── G. Entreprise ───────────────────────────────────────────────────────────
  const entreprise = correspondanceEntreprise(
    operation.entreprises_consultees,
    commande,
    fournisseurs,
  );
  if (entreprise.type === "exacte" || entreprise.type === "alias") {
    score += POIDS_RAPPROCHEMENT.entreprise;
    raisons.push(entreprise.raison);
    criteres.entreprise = entreprise.type;
  } else if (entreprise.type === "similaire" && operation.entreprises_consultees.length > 0) {
    criteres.entreprise = "different";
    conflits.push("Entreprise explicitement différente");
  } else {
    criteres.entreprise = "absente";
  }

  // ── H. Montant ──────────────────────────────────────────────────────────────
  const ecartMontant = ecartRelatifMontant(operation.montant_total, commande.budget);
  if (ecartMontant != null) {
    if (ecartMontant <= 0.15) {
      score += POIDS_RAPPROCHEMENT.montant;
      raisons.push("Montant proche");
      criteres.montant = "proche";
    } else if (ecartMontant <= SEUILS_RAPPROCHEMENT.montantEcartMax) {
      score += Math.round(POIDS_RAPPROCHEMENT.montant * 0.5);
      criteres.montant = "ecart_modere";
    } else {
      criteres.montant = "ecart_important";
    }
  } else {
    criteres.montant = "inconnu";
  }

  // ── I. Année / période ──────────────────────────────────────────────────────
  if (commande.annee_exercice != null) {
    // V8.5.1 : l'exercice d'import de la commande â‰  année de programmation.
    // Aucun point, aucun conflit (pas de donnée fiable pour comparer).
    criteres.annee = "inconnu";
  } else {
    criteres.annee = "inconnu";
  }

  // ── J. Commande déjà liée ───────────────────────────────────────────────────
  const lienExistant = liens.find((l) => l.commande_id === commande.id);
  const dejaLie = !!lienExistant;
  const operationLieeId = lienExistant?.psp_ligne_id ?? null;
  if (dejaLie) {
    conflits.push("Commande déjà liée à une opération");
    criteres.lien = "deja_lie";
  }

  // ── K. Ligne budgétaire (tranche, n° et nature) ─────────────────────────────
  const cleOp = cleLigneBudget(operation.tranche_code, operation.ligne_budget, operation.categorie);
  const cleCmd = cleLigneBudget(
    commande.tranche_code,
    commande.ligne_budget,
    commande.nature_analytique,
  );
  const memeLigne = cleCmd !== null && cleOp === cleCmd;
  if (memeLigne) raisons.push("Même ligne budgétaire");
  else if (cleOp && cleCmd) conflits.push("Ligne budgétaire différente");

  // Un écart de montant ne retire rien au niveau de confiance.
  const scoreUtile = criteres.montant.startsWith("ecart")
    ? score + POIDS_RAPPROCHEMENT.montant
    : score;

  // ── Niveau de confiance ─────────────────────────────────────────────────────
  let niveau: NiveauRapprochement;
  if (dejaLie) {
    niveau = "A_CONFIRMER";
  } else if (
    memeLigne ||
    (scoreUtile >= SEUILS_RAPPROCHEMENT.auto &&
      conflits.length === 0 &&
      criteres.tranche !== "different")
  ) {
    niveau = "AUTO";
  } else if (score >= SEUILS_RAPPROCHEMENT.aConfirmer) {
    niveau = "A_CONFIRMER";
  } else if (score >= 30) {
    niveau = "MANUEL";
  } else {
    niveau = "NON_RAPPROCHE";
  }

  // Conflits bloquants → jamais AUTO.
  const bloquants = conflits.filter(
    (c) =>
      c.includes("TR différente") ||
      c.includes("Corps d'état différent") ||
      c.includes("Descriptif différent") ||
      c.includes("Entreprise explicitement") ||
      c.includes("Ligne budgétaire différente") ||
      c.includes("déjà liée"),
  );
  if (niveau === "AUTO" && !memeLigne && bloquants.length > 0) niveau = "A_CONFIRMER";

  // Données insuffisantes (trop peu de critères exploitables) → jamais AUTO.
  const criteresConnus = Object.values(criteres).filter((v) => v !== "inconnu").length;
  if (niveau === "AUTO" && criteresConnus < 3) niveau = "A_CONFIRMER";

  return {
    operationId: operation.id,
    commandeId: commande.id,
    score,
    niveau,
    raisons,
    conflits,
    criteres,
    candidatsAlternatifs: [],
    dejaLie,
    operationLieeId,
    methodeLien: lienExistant?.methode ?? null,
    statutLien: lienExistant?.statut ?? null,
  };
};

// ── Dérivation d'affichage (V8.5.2 — n'affecte PAS le moteur) ─────────────────

export type ExerceCorrespondance = "courant" | "futur" | "historique" | "inconnu";

/**
 * Dérive la relation d'exercice entre une opération programmée et une commande.
 * Règle métier : commande historique (exercice antérieur à la programmation) =
 * « Historique — exercice différent », priorité visuelle réduite.
 * Le moteur V8.5.1 n'est PAS modifié (aucun changement de seuils ni de score).
 */
export const deriverExerciceCorrespondance = (
  anneesProgrammation: number[],
  exerciceCommande: number | null,
): { type: ExerceCorrespondance; libelle: string } => {
  if (exerciceCommande == null) return { type: "inconnu", libelle: "Exercice non renseigné" };
  const annees = anneesProgrammation.filter((a) => Number.isFinite(a));
  if (annees.length === 0) return { type: "inconnu", libelle: "Opération non programmée" };
  const min = Math.min(...annees);
  const max = Math.max(...annees);
  if (exerciceCommande >= min && exerciceCommande <= max) {
    return { type: "courant", libelle: `Exercice ${exerciceCommande} (courant)` };
  }
  if (exerciceCommande < min) {
    return { type: "historique", libelle: `Historique — exercice ${exerciceCommande} différent` };
  }
  return { type: "futur", libelle: `Exercice ${exerciceCommande} (futur)` };
};

// ── V8.5.4 — relation de période (critère d'appui) ─────────────────────────────

export type RelationPeriode = "historique" | "courant" | "futur" | "inconnu";

/**
 * Détermine la relation de période entre une commande et une opération.
 * Réutilise `deriverExerciceCorrespondance` (aucune logique parallèle) et
 * utilise `date_commande` comme appui secondaire lorsque disponible.
 *
 * La période est un CRITÈRE D'APPUI : elle ne permet jamais, à elle seule,
 * un rattachement (jamais de point AUTO sur la seule période).
 */
export const determinerRelationPeriode = (
  anneesProgrammation: number[],
  exerciceCommande: number | null,
  dateCommande: string | null = null,
): { type: RelationPeriode; libelle: string; exercice: number | null } => {
  const base = deriverExerciceCorrespondance(anneesProgrammation, exerciceCommande);
  // Appui : si l'exercice est inconnu mais qu'une date de commande existe,
  // on déduit l'exercice de la date (jamais un rattachement seul).
  if (base.type === "inconnu" && dateCommande) {
    const annee = new Date(dateCommande).getFullYear();
    if (Number.isFinite(annee)) {
      const avecAnnee = deriverExerciceCorrespondance(anneesProgrammation, annee);
      if (avecAnnee.type !== "inconnu") {
        return { type: avecAnnee.type, libelle: avecAnnee.libelle, exercice: annee };
      }
    }
  }
  return { type: base.type, libelle: base.libelle, exercice: exerciceCommande };
};

// ── V8.5.4 — recherche inversée (commande → opérations) ────────────────────────

/**
 * Propose les opérations correspondant à une commande (recherche inversée).
 *
 * Réutilise EXCLUSIVEMENT `proposerRapprochements`/`evaluerCorrespondance`
 * (aucun moteur parallèle) : pour chaque opération candidate, on évalue la
 * commande et on retient les propositions pertinentes (AUTO, A_CONFIRMER,
 * MANUEL), triées par score décroissant.
 *
 * La commande reste identifiée par travaux_commandes.id ; l'opération par
 * psp_lignes.id. Aucune écriture.
 */
export const suggererOperationsPourCommande = (
  commande: CommandeRapprochement,
  operations: OperationRapprochement[],
  liens: LienRapprochement[],
  fournisseurs: FournisseurRapprochement[],
  lotCodesParTranche: Record<string, string[]> = {},
): PropositionRapprochement[] => {
  const propositions: PropositionRapprochement[] = [];
  for (const operation of operations) {
    const p = evaluerCorrespondance(operation, commande, liens, fournisseurs, lotCodesParTranche);
    if (p.niveau !== "NON_RAPPROCHE") {
      propositions.push({ ...p, operationId: operation.id });
    }
  }
  propositions.sort((a, b) => b.score - a.score);
  // Ambiguïté : si deux candidats proches, le premier passe A_CONFIRMER.
  return propositions.map((p, i) => {
    const suivant = propositions[i + 1];
    if (
      p.niveau === "AUTO" &&
      suivant &&
      p.score - suivant.score < SEUILS_RAPPROCHEMENT.ecartAmbiguite
    ) {
      return {
        ...p,
        niveau: "A_CONFIRMER",
        conflits: [...p.conflits, "Plusieurs opérations possibles — confirmation humaine requise"],
        candidatsAlternatifs: propositions
          .slice(i + 1)
          .map((x) => ({ operationId: x.operationId, score: x.score }))
          .slice(0, 2),
      };
    }
    return p;
  });
};
