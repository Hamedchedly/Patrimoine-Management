import { avecFacturesVisees, COLONNES_FACTURE_SUIVI } from "@/lib/factures";
import { toutLire } from "@/lib/lecture";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { exerciceCourant } from "@/lib/dates";
import { resoudreFournisseursParCommande } from "@/lib/fournisseurs";
import { extraireChargePsp, extraireWNotes } from "../psp/validation";
import { rattacherLotsACommandes } from "../commande/rattachement.supabase.functions";
import type { CommandeSaisie, LigneProgrammation } from "./repartition";
import { ligneSuivieSansCommande, type LigneRattachable } from "./rattachement";
import type { ResolutionRattachementLot } from "../commande/rattachement.lots";

// Colonnes réellement présentes dans travaux_commandes (schéma de production).
// Les colonnes classification_* n'existent pas encore en base : on les exclut des
// mises à jour pour que la résolution d'une alerte ne casse pas l'UPDATE.
const COMMANDE_UPDATABLE_COLUMNS = [
  "numero_commande",
  "secteur",
  "tranche_code",
  "lot_code",
  "batiment",
  "charge_clientele",
  "adresse",
  "nature_analytique",
  "corps_etat",
  "charge_operation",
  "ligne_budget",
  "descriptif",
  "budget",
  "numero_fournisseur",
  "fournisseur",
  "etat_commande",
  "engage",
  "ecart",
  "paye",
  "solde",
  "etat_travaux",
  "date_demarrage",
  "date_fin_travaux",
  "observations",
  "support_communication",
  "date_communication",
  "annee_exercice",
] as const;

export type CommandeTravaux = {
  id: string;
  numero_commande: string;
  secteur: string | null;
  tranche_code: string | null;
  lot_code: string | null;
  batiment: string | null;
  charge_clientele: string | null;
  adresse: string | null;
  nature_analytique: string | null;
  corps_etat: string | null;
  charge_operation: string | null;
  ligne_budget: string | null;
  descriptif: string | null;
  budget: number | null;
  numero_fournisseur: string | null;
  fournisseur: string | null;
  etat_commande: string | null;
  engage: number | null;
  ecart: number | null;
  paye: number | null;
  solde: number | null;
  etat_travaux: string | null;
  date_demarrage: string | null;
  date_fin_travaux: string | null;
  observations: string | null;
  support_communication: string | null;
  date_communication: string | null;
  annee_exercice: number | null;
  classification_programmation: string | null;
  classification_secteur: string | null;
  actif: boolean;
  created_at: string;
  updated_at: string;
};

/**
 * Commande du Dashboard enrichie depuis la vue de lecture `v_travaux_commandes_enrichies`
 * (Historique CMD + analyse PSP). Les champs sont TOUJOURS optionnels : si la vue est
 * absente / indisponible, le dashboard renvoie les commandes non enrichies (aucune casse).
 * Aucun de ces champs n'est écrit en base — sources immuables.
 */
export type CommandeTravauxEnrichie = CommandeTravaux & {
  /** V8.12 — marqueur des lignes annuelles SANS commande ajoutées au tableau du Dashboard. */
  sans_commande?: boolean;
  /** Ligne issue de la programmation PSP : identifiant qui tient lieu de ligne budgétaire. */
  cle_budget?: string;
  /** V8.17 — résolution du rattachement lot (Historique CMD puis ER de la ligne suivi). */
  lots_resolus?: ResolutionRattachementLot | null;
  /** V8.17 — lot d'affichage (repli lecture) quand lot_code est vide mais 1 lot résolu. */
  lot_code_resolu?: string | null;
  commande_id?: string | null;
  psp_date_commande?: string | null;
  nature_historique?: string | null;
  psp_corps_etat_code?: string | null;
  psp_corps_etat_libelle?: string | null;
  psp_patrimoine?: string | null;
  psp_donnees_brutes?: Record<string, unknown> | null;
  psp_numero_commande_interne?: string | null;
  psp_charge_operation?: string | null;
  psp_fournisseur?: string | null;
  psp_montant_engage?: number | null;
  psp_montant_paye?: number | null;
  psp_montant_budget?: number | null;
  psp_adresse?: string | null;
  psp_commune?: string | null;
  psp_annee_exercice?: number | null;
  nature_suivi_annuel?: string | null;
  corps_etat_suivi_annuel?: string | null;
  lien_id?: string | null;
  lien_statut?: string | null;
  lien_methode?: string | null;
  lien_confiance?: number | null;
  analyse_id?: string | null;
  analyse_statut?: string | null;
  type_intervention?: string | null;
  cause_probable?: string | null;
  categorie_budget?: string | null;
  categorie_budget_statut?: string | null;
};

export type HistoriqueTravaux = {
  id: string;
  import_id: string;
  commande_id: string;
  operation: string;
  avant: Record<string, string | number | boolean | null> | null;
  apres: Record<string, string | number | boolean | null> | null;
  created_at: string;
  resolu: boolean;
};

export type ImportTravaux = {
  id: string;
  fichier: string;
  lignes: number;
  creees: number;
  modifiees: number;
  conflits?: number;
  reports?: number;
  doublons: number;
  erreurs: number;
  archivees: number;
  statut: string;
  demarre_at: string;
  termine_at: string | null;
  annee_exercice: number | null;
};

export type TrancheDetail = {
  code: string;
  libelle: string | null;
  localite: string | null;
  sous_secteur?: string | null;
  nb_logements: number;
  lat?: number;
  lng?: number;
};

export type TravauxDashboardData = {
  commandes: CommandeTravauxEnrichie[];
  historique: HistoriqueTravaux[];
  imports: ImportTravaux[];
  tranchesDetails: TrancheDetail[];
  /** V8.16x — rue réelle (mode des lots actifs) par tranche, pour un journal lisible. */
  adresseRuesParTranche: Record<string, string>;
  /** V8.12 — lignes annuelles SANS commande (psp_lignes origine='suivi'). */
  lignesSuivi: Record<string, unknown>[];
  /** Programmation officielle : budget des années dont le suivi n'est pas encore importé. */
  lignesProgrammation: LigneProgrammation[];
  /** Commandes saisies dans Opérations, en attente d'import. */
  commandesSaisies: CommandeSaisie[];
};

export type CheckTravauxImportResult = {
  found: boolean;
  latestImport: ImportTravaux | null;
  exercice: number;
};

/**
 * V8.17 — Rattache le lot résolu à chaque commande enrichie (Historique CMD puis ER de la
 * ligne suivi). Lecture seule ; ne modifie que les champs d'affichage `lots_resolus` /
 * `lot_code_resolu` (jamais `lot_code`, la source reste immuable).
 */
async function attacherLotsResolus(db: any, commandes: CommandeTravauxEnrichie[]): Promise<void> {
  if (commandes.length === 0) return;
  const resolution = await rattacherLotsACommandes(
    db,
    commandes.map((c) => ({
      id: c.id,
      numero_commande: c.numero_commande ?? null,
      adresse: c.adresse ?? null,
      descriptif: c.descriptif ?? null,
    })),
  );
  for (const c of commandes) {
    const r = resolution.get(c.id);
    c.lots_resolus = r ?? null;
    const premierLot = r?.statut === "rattache" ? r.lots[0] : undefined;
    if (premierLot && !c.lot_code) {
      c.lot_code_resolu = premierLot.code_patrimoine;
    } else {
      c.lot_code_resolu = null;
    }
  }
}

/**
 * Vérifie l'état réel des imports dans Supabase (lecture seule, aucune comparaison métier
 * de fichiers Excel). Retourne le dernier import selon `demarre_at` : l'identité d'un import
 * repose sur son `id`, que le frontend compare à celui actuellement affiché. L'exercice
 * courant est calculé dynamiquement (jamais codé en dur).
 */
export const checkTravauxLatestImport = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("import_travaux")
    .select("*")
    .order("demarre_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  const latestImport = (data?.[0] ?? null) as ImportTravaux | null;
  return {
    found: !!latestImport,
    latestImport,
    exercice: exerciceCourant(),
  } satisfies CheckTravauxImportResult;
});

// Colonnes lues sur la vue de rapprochement v_travaux_commandes_enrichies (couche de
// lecture enrichie, unique). Récupération sécurisée : si la vue est indisponible, le
// dashboard renvoie les commandes non enrichies.
const SELECT_PASP_ENRICHIES =
  "commande_id, numero_commande, numero_commande_interne, nature_suivi_annuel, nature_historique, " +
  "corps_etat_suivi_annuel, psp_corps_etat_code, psp_corps_etat_libelle, psp_patrimoine, " +
  "psp_date_commande, psp_donnees_brutes, psp_fournisseur, psp_montant_engage, psp_montant_paye, " +
  "psp_montant_budget, psp_adresse, psp_commune, psp_annee_exercice, lien_id, lien_statut, " +
  "lien_methode, lien_confiance, analyse_id, analyse_statut, type_intervention, cause_probable, " +
  "categorie_budget, categorie_budget_statut";

/**
 * Fusion sécurisée des enrichissements Historique CMD sur chaque commande (par id).
 * Récupération PRÉFÉRENTIELLE via la vue de rapprochement unique — aucune logique de
 * rapprochement dupliquée côté frontend. Si la vue échoue, on renvoie les données brutes.
 * MÊME MODÈLE de données pour le Dashboard Travaux, la fiche commande Fournisseur et
 * /adresses (parité totale) : chaque commande garde toutes ses colonnes suivi
 * (`travaux_commandes`) complétées par l'enrichissement PSP.
 */
function fusionnerEnrichissement(
  commandes: CommandeTravaux[],
  enrichies: Record<string, unknown>[],
): CommandeTravauxEnrichie[] {
  const enrichiesParCommande = new Map<string, Record<string, unknown>>();
  for (const e of enrichies) {
    if (e && typeof e["commande_id"] === "string" && !enrichiesParCommande.has(e["commande_id"])) {
      enrichiesParCommande.set(e["commande_id"], e);
    }
  }
  return commandes.map((c) => {
    const e = enrichiesParCommande.get(c.id);
    if (!e) return c as CommandeTravauxEnrichie;
    const dn = (e["psp_donnees_brutes"] as Record<string, unknown> | null) ?? null;
    return {
      ...c,
      commande_id: c.id,
      psp_date_commande: (e["psp_date_commande"] as string | null) ?? null,
      nature_historique: (e["nature_historique"] as string | null) ?? null,
      psp_corps_etat_code: (e["psp_corps_etat_code"] as string | null) ?? null,
      psp_corps_etat_libelle: (e["psp_corps_etat_libelle"] as string | null) ?? null,
      psp_patrimoine: (e["psp_patrimoine"] as string | null) ?? null,
      psp_donnees_brutes: dn,
      psp_numero_commande_interne: (e["numero_commande_interne"] as string | null) ?? null,
      psp_charge_operation: extraireChargePsp(dn),
      psp_fournisseur: (e["psp_fournisseur"] as string | null) ?? null,
      psp_montant_engage: (e["psp_montant_engage"] as number | null) ?? null,
      psp_montant_paye: (e["psp_montant_paye"] as number | null) ?? null,
      psp_montant_budget: (e["psp_montant_budget"] as number | null) ?? null,
      psp_adresse: (e["psp_adresse"] as string | null) ?? null,
      psp_commune: (e["psp_commune"] as string | null) ?? null,
      psp_annee_exercice: (e["psp_annee_exercice"] as number | null) ?? null,
      nature_suivi_annuel: (e["nature_suivi_annuel"] as string | null) ?? null,
      corps_etat_suivi_annuel: (e["corps_etat_suivi_annuel"] as string | null) ?? null,
      lien_id: (e["lien_id"] as string | null) ?? null,
      lien_statut: (e["lien_statut"] as string | null) ?? null,
      lien_methode: (e["lien_methode"] as string | null) ?? null,
      lien_confiance: (e["lien_confiance"] as number | null) ?? null,
      analyse_id: (e["analyse_id"] as string | null) ?? null,
      analyse_statut: (e["analyse_statut"] as string | null) ?? null,
      type_intervention: (e["type_intervention"] as string | null) ?? null,
      cause_probable: (e["cause_probable"] as string | null) ?? null,
      categorie_budget: (e["categorie_budget"] as string | null) ?? null,
      categorie_budget_statut: (e["categorie_budget_statut"] as string | null) ?? null,
    } as CommandeTravauxEnrichie;
  });
}

export const getTravauxDashboard = createServerFn({ method: "GET", strict: false }).handler(
  async (): Promise<TravauxDashboardData> => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;

    // On tente de récupérer l'historique avec resolu=false, mais on replie si la colonne manque.
    // NB : les builders Supabase sont mutables (chaque .eq() s'accumule sur le même objet),
    // donc chaque tentative doit repartir d'une requête neuve pour que le repli soit réel.
    // Seules les opérations « conflit » non résolues exigent une décision utilisateur.
    const buildHistoriqueQuery = () =>
      db
        .from("travaux_commandes_historique")
        .select("*, travaux_commandes(numero_commande)")
        .eq("operation", "conflit");

    // On charge TOUTES les commandes (actives et archivées) : le Dashboard peut ainsi filtrer
    // par année d'exercice et consulter les années historiques sans dépendre de `actif = true`.
    const [
      commandesResult,
      importsResult,
      tranchesResult,
      lotsResult,
      enrichiesResult,
      lignesPspResult,
      programmationResult,
      commandesSaisiesResult,
      liensResult,
      facturesResult,
    ] = await Promise.all([
      toutLire(() =>
        db
          .from("travaux_commandes")
          .select("*")
          .order("engage", { ascending: false, nullsFirst: false }),
      ),
      // Tous les imports (tous exercices) : l'en-tête affiche la date du dernier import de
      // l'exercice courant, qui ne figurerait pas forcément dans les 5 plus récents.
      db.from("import_travaux").select("*").order("demarre_at", { ascending: false }).limit(500),
      db
        .from("tranches")
        .select("code, libelle, localite, sous_secteur, nb_logements")
        .eq("actif", true),
      // V8.16x — rues réelles par tranche (mode des lots actifs) pour afficher une
      // adresse lisible dans le journal (au lieu d'un « LOT … » ou d'une ville).
      toutLire(() => db.from("lots").select("tranche_code, adresse").eq("actif", true)),
      // Enrichissement Historique CMD via la vue de rapprochement (lecture seule).
      toutLire(
        () => db.from("v_travaux_commandes_enrichies").select(SELECT_PASP_ENRICHIES),
        "commande_id",
      ),
      // V8.12 — lignes annuelles SANS commande (matérialisées à l'import, origine='suivi') :
      // exposées dans le tableau + KPI/barres du Dashboard.
      toutLire(() => db.from("psp_lignes").select("*")),
      db
        .from("psp_programmations")
        .select("id")
        .eq("type", "officielle")
        .order("version", { ascending: false })
        .limit(1),
      db
        .from("kanban_commandes_passees")
        .select("psp_ligne_id, exercice, montant_prevu, entreprise, numero_commande")
        .neq("statut", "confirme"),
      toutLire(() => db.from("psp_command_links").select("id, psp_ligne_id, commande_id")),
      toutLire(() => db.from("travaux_factures").select(COLONNES_FACTURE_SUIVI)),
    ]);
    const lignesPsp = (lignesPspResult.data ?? []) as Record<string, unknown>[];
    const programmationId = programmationResult.data?.[0]?.id;

    let historiqueResult;
    try {
      historiqueResult = await buildHistoriqueQuery()
        .eq("resolu", false)
        .order("created_at", { ascending: false });
      if (historiqueResult.error && historiqueResult.error.message.includes("resolu")) {
        historiqueResult = await buildHistoriqueQuery().order("created_at", { ascending: false });
      }
    } catch (e) {
      historiqueResult = await buildHistoriqueQuery().order("created_at", { ascending: false });
    }

    if (commandesResult.error)
      throw new Error(`Chargement des commandes : ${commandesResult.error.message}`);
    if (historiqueResult.error)
      throw new Error(`Chargement de l'historique : ${historiqueResult.error.message}`);
    if (importsResult.error)
      throw new Error(`Chargement des imports : ${importsResult.error.message}`);
    if (tranchesResult.error)
      throw new Error(`Chargement des tranches : ${tranchesResult.error.message}`);

    // V8.16x — adresse réelle (rue) par tranche : mode des lots actifs, avec le même
    // filtre anti-bruit que /suivi (vide, « Adresse inconnue », nombre pur, sans lettre).
    const adresseRuesParTranche: Record<string, string> = {};
    if (!lotsResult.error) {
      const freq = new Map<string, Map<string, number>>();
      for (const l of (lotsResult.data ?? []) as Array<{
        tranche_code: string | null;
        adresse: string | null;
      }>) {
        const a = (l.adresse ?? "").replace(/\s+/g, " ").trim();
        if (!l.tranche_code || !a || a === "Adresse inconnue" || /^\d+$/.test(a)) continue;
        if (!/[A-Za-zÀ-ÿ]/.test(a)) continue;
        // V8.16x — ignore les désignations de lot (« LOT 115 », « ER.… », garages…)
        // au profit d'une VRAIE rue (ex. TR 2086 → « 3 AV FRANCOIS MITTERAND »).
        if (/^(LOT|LOTS|ER\.|GAR|PAR|BOX|BAT|BÂT|BLOC|ILOT|PARC)\b/i.test(a)) continue;
        if (!freq.has(l.tranche_code)) freq.set(l.tranche_code, new Map());
        const m = freq.get(l.tranche_code);
        if (!m) continue;
        m.set(a, (m.get(a) ?? 0) + 1);
      }
      for (const [tr, m] of freq.entries()) {
        const meilleur = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
        if (meilleur) adresseRuesParTranche[tr] = meilleur[0];
      }
    }

    // Fusion suivi + enrichissement Historique CMD (même modèle que la fiche Fournisseur).
    const commandes = avecFacturesVisees(
      fusionnerEnrichissement(
        (commandesResult.data ?? []) as CommandeTravaux[],
        (enrichiesResult.error ? [] : (enrichiesResult.data ?? [])) as Record<string, unknown>[],
      ),
      facturesResult.data ?? [],
    );
    // V8.17 — lot résolu (Historique CMD puis ER ligne suivi) pour la fiche commande.
    await attacherLotsResolus(db, commandes);

    // Une ligne de suivi rattachée à une commande est déjà comptée par cette commande.
    const actives = new Set(commandes.filter((c) => c.actif).map((c) => c.id));
    const lignesRattachees = new Set(
      ((liensResult.data ?? []) as Record<string, string | null>[])
        .filter((l) => actives.has(l["commande_id"] ?? ""))
        .map((l) => l["psp_ligne_id"]),
    );

    return {
      commandes,
      historique: (historiqueResult.data ?? []) as (HistoriqueTravaux & {
        travaux_commandes: { numero_commande: string };
      })[],
      imports: (importsResult.data ?? []) as ImportTravaux[],
      tranchesDetails: (tranchesResult.data ?? []) as TrancheDetail[],
      adresseRuesParTranche,
      lignesSuivi: lignesPsp.filter(
        (l) =>
          ligneSuivieSansCommande(l as unknown as LigneRattachable, commandes) &&
          !lignesRattachees.has(String(l["id"])),
      ),
      lignesProgrammation: programmationId
        ? (lignesPsp.filter(
            (l) => l["programmation_id"] === programmationId || l["origine"] === "hors_psp",
          ) as unknown as LigneProgrammation[])
        : [],
      commandesSaisies: (commandesSaisiesResult.data ?? []) as CommandeSaisie[],
    } satisfies TravauxDashboardData;
  },
);

/**
 * Enrichissement Historique CMD des commandes d'un périmètre patrimoine (route /adresses).
 * Lecture seule de la vue de rapprochement, filtrée par ids de commandes. Retourne [] si
 * la vue est indisponible — les fiches travaux restent fonctionnelles sans enrichissement.
 */
export const getPspEnrichissementCommandes = createServerFn({ method: "POST", strict: false })
  .validator((d: unknown) =>
    z.object({ commandeIds: z.array(z.string().uuid()).max(1000) }).parse(d),
  )
  .handler(async ({ data }): Promise<CommandeTravauxEnrichie[]> => {
    if (data.commandeIds.length === 0) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    // MÊME MODÈLE que le Dashboard : colonnes suivi (travaux_commandes) + enrichissement
    // Historique CMD (vue de rapprochement), fusionnés. Lecture seule.
    const [commandesResult, enrichiesResult] = await Promise.all([
      db
        .from("travaux_commandes")
        .select("*")
        .in("id", data.commandeIds)
        .order("engage", { ascending: false, nullsFirst: false }),
      db
        .from("v_travaux_commandes_enrichies")
        .select(SELECT_PASP_ENRICHIES)
        .in("commande_id", data.commandeIds),
    ]);
    if (commandesResult.error) return [];
    const commandes = fusionnerEnrichissement(
      (commandesResult.data ?? []) as CommandeTravaux[],
      (enrichiesResult.error ? [] : (enrichiesResult.data ?? [])) as Record<string, unknown>[],
    );
    // V8.17 — lot résolu (Historique CMD puis ER de la ligne suivi) pour la fiche commande.
    await attacherLotsResolus(db, commandes);
    return commandes;
  });

/** Une commande d'après son numéro : le suivi annuel d'abord, sinon l'export des commandes. */
export const trouverCommande = createServerFn({ method: "GET", strict: false })
  .validator((d: unknown) => z.object({ numero: z.string().trim().min(1).max(40) }).parse(d))
  .handler(
    async ({
      data: { numero },
    }): Promise<{
      id: string | null;
      exportee: CommandeTravauxEnrichie | null;
      fournisseur?: { id: string; nom: string; identifiants: string[] } | undefined;
    }> => {
      const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
      const db = supabaseAdmin as any;
      const suivie = await db
        .from("travaux_commandes")
        .select("id")
        .eq("numero_commande", numero)
        .order("annee_exercice", { ascending: false, nullsFirst: false })
        .limit(1);
      if (suivie.error) throw new Error(`Lecture de la commande : ${suivie.error.message}`);
      if (suivie.data?.[0]) return { id: suivie.data[0].id, exportee: null };
      const { data, error } = await db
        .from("psp_import_rows")
        .select("*")
        .eq("numero_commande_interne", numero)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw new Error(`Lecture de l'export : ${error.message}`);
      const r = data?.[0];
      if (!r) return { id: null, exportee: null };
      const [lot, fiches, alias, facture] = await Promise.all([
        db
          .from("lots")
          .select("code_patrimoine, tranche_code")
          .eq("code_patrimoine", r.patrimoine ?? "")
          .limit(1),
        db.from("fournisseurs").select("*"),
        db.from("fournisseur_aliases").select("*"),
        db.from("travaux_factures").select("fournisseur").eq("numero_commande", numero).limit(1),
      ]);
      const lu = lot.data?.[0];
      const fournisseur = resoudreFournisseursParCommande(
        [{ id: numero, numero_commande: numero, numero_fournisseur: r.fournisseur }],
        {},
        fiches.data ?? [],
        alias.data ?? [],
      )[numero];
      return {
        id: null,
        fournisseur,
        exportee: {
          numero_commande: numero,
          descriptif: extraireWNotes(r.donnees_brutes),
          nature_analytique: r.nature_analytique,
          // « ER.T1234 » dans l'export, « 1234 » partout ailleurs.
          tranche_code: r.tranche_er?.replace(/^ER\.T/, "") ?? lu?.tranche_code ?? null,
          lot_code: lu?.code_patrimoine ?? null,
          corps_etat: r.corps_etat_libelle,
          adresse: [r.adresse, r.commune].filter(Boolean).join(", ") || null,
          annee_exercice: r.annee_exercice,
          etat_commande: r.etat,
          budget: r.montant_budget,
          engage: r.montant_engage,
          ecart: r.montant_ecart,
          paye: r.montant_paye,
          fournisseur: facture.data?.[0]?.fournisseur ?? null,
          numero_fournisseur: r.fournisseur,
          psp_date_commande: r.date_commande,
          psp_corps_etat_libelle: r.corps_etat_libelle,
          psp_patrimoine: r.patrimoine,
          psp_fournisseur: r.fournisseur,
          psp_numero_commande_interne: numero,
          psp_montant_budget: r.montant_budget,
          psp_montant_engage: r.montant_engage,
          psp_montant_paye: r.montant_paye,
          psp_donnees_brutes: r.donnees_brutes,
        } as unknown as CommandeTravauxEnrichie,
      };
    },
  );

export const updateCommandeTravaux = createServerFn({ method: "POST" })
  .validator((d: unknown) => {
    return z
      .object({
        id: z.string().uuid(),
        data: z.record(z.any()),
      })
      .parse(d);
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;

    // Liste des colonnes autorisées pour l'update
    const VALID_COLUMNS = [
      "numero_commande",
      "secteur",
      "tranche_code",
      "lot_code",
      "batiment",
      "charge_clientele",
      "adresse",
      "nature_analytique",
      "corps_etat",
      "charge_operation",
      "ligne_budget",
      "descriptif",
      "budget",
      "numero_fournisseur",
      "fournisseur",
      "etat_commande",
      "engage",
      "ecart",
      "paye",
      "solde",
      "etat_travaux",
      "date_demarrage",
      "date_fin_travaux",
      "observations",
      "support_communication",
      "date_communication",
      "annee_exercice",
    ];

    const filteredData = Object.fromEntries(
      Object.entries(data.data).filter(([key]) => VALID_COLUMNS.includes(key)),
    );

    const { data: updated, error } = await db
      .from("travaux_commandes")
      .update(filteredData)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(`Mise à jour échouée : ${error.message}`);
    return updated;
  });

export const getCommandeHistorique = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ commandeId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    // Toutes les opérations (creation, modification, archivage, conflit, resolution),
    // ordonnées chronologiquement pour reconstruire la timeline de la commande.
    const { data: rows, error } = await db
      .from("travaux_commandes_historique")
      .select("id, import_id, commande_id, operation, avant, apres, created_at, resolu")
      .eq("commande_id", data.commandeId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(`Chargement de l'historique : ${error.message}`);
    return (rows ?? []) as HistoriqueTravaux[];
  });

export const getTravauxImportDetails = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        importId: z.string().uuid(),
        type: z.enum([
          "creee",
          "conflit",
          "inchangee",
          "archivee",
          "doublon",
          "ignoree",
          "erreur",
          "sans_commande",
          "report",
        ]),
        page: z.number().int().min(1).optional(),
        pageSize: z.number().int().min(1).max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const page = data.page ?? 1;
    const pageSize = data.pageSize ?? 50;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // Import inexistant ou type sans détail → total 0 et liste vide.
    const { count, error: countError } = await db
      .from("travaux_import_details")
      .select("id", { count: "exact", head: true })
      .eq("import_id", data.importId)
      .eq("type", data.type);
    if (countError) return { rows: [], total: 0 };

    const { data: rows, error } = await db
      .from("travaux_import_details")
      .select("*")
      .eq("import_id", data.importId)
      .eq("type", data.type)
      .order("ligne", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true })
      .order("numero_commande", { ascending: true })
      .range(from, to);
    if (error) throw new Error(`Lecture des détails : ${error.message}`);
    return { rows: (rows ?? []) as any[], total: count ?? 0 };
  });

export const resolveHistoriqueTravaux = createServerFn({ method: "POST" })
  .validator((d: unknown) => {
    return z
      .object({
        id: z.string().uuid(),
        keepVersion: z.enum(["A", "B"]),
        commandeId: z.string().uuid(),
        data: z.record(z.any()),
      })
      .parse(d);
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;

    // 1. Chargement de la ligne de conflit pour lier la résolution à l'import d'origine.
    const { data: conflitRow, error: conflitError } = await db
      .from("travaux_commandes_historique")
      .select("*")
      .eq("id", data.id)
      .single();
    if (conflitError) throw new Error(`Lecture du conflit : ${conflitError.message}`);
    const importId = conflitRow?.import_id as string | undefined;

    // 2. Si l'utilisateur a choisi une version, on applique la version choisie sur la commande.
    //    On filtre sur les colonnes réellement existantes pour éviter qu'une colonne
    //    absente du schéma ne fasse échouer toute la résolution.
    const filteredData = Object.fromEntries(
      Object.entries(data.data ?? {}).filter(([key]) =>
        (COMMANDE_UPDATABLE_COLUMNS as readonly string[]).includes(key),
      ),
    );
    if (Object.keys(filteredData).length > 0) {
      const { error: updateError } = await db
        .from("travaux_commandes")
        .update(filteredData)
        .eq("id", data.commandeId);
      if (updateError) throw new Error(`Mise à jour commande : ${updateError.message}`);
    }

    // 3. On marque le conflit comme résolu
    const { data: updated, error } = await db
      .from("travaux_commandes_historique")
      .update({ resolu: true })
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(`Résolution historique échouée : ${error.message}`);

    // 4. Trace de la résolution dans l'historique (timeline) : la version écartée reste
    //    consultable via `avant` de la ligne de conflit, la version conservée via `apres`.
    if (importId) {
      const apres = data.data ?? {};
      const trace = {
        import_id: importId,
        commande_id: data.commandeId,
        operation: "resolution",
        avant: conflitRow?.avant ?? null,
        apres: { ...apres, version_conservee: data.keepVersion === "A" ? "ancienne" : "nouvelle" },
        resolu: true,
      };
      const { error: traceError } = await db.from("travaux_commandes_historique").insert(trace);
      if (traceError) throw new Error(`Trace de résolution : ${traceError.message}`);
    }

    return updated;
  });

/**
 * V8.16t — RÉSOLUTION GROUPÉE des conflits d'import (/import-travaux « conflits à valider »).
 * Chaque résolution cible une ligne `travaux_import_details` de type "conflit" :
 *  · keepVersion "B" → la NOUVELLE version (fichier, `details.apres`) est appliquée sur la commande ;
 *  · keepVersion "A" → l'ANCIENNE version est conservée (aucun UPDATE, conflit simplement résolu).
 * Dans les deux cas le conflit `travaux_commandes_historique` est marqué résolu + trace "resolution".
 */
export const resoudreConflitsImport = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        importId: z.string().uuid(),
        resolutions: z
          .array(
            z.object({
              detailId: z.string().uuid(),
              keepVersion: z.enum(["A", "B"]),
            }),
          )
          .min(1),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    let validees = 0;
    let conservees = 0;

    for (const r of data.resolutions) {
      // 1. Détail du conflit (proposition de l'import).
      const { data: detail, error: dErr } = await db
        .from("travaux_import_details")
        .select("*")
        .eq("id", r.detailId)
        .single();
      if (dErr || !detail) throw new Error(`Détail conflit introuvable (${r.detailId})`);
      const commandeId = detail["commande_id"] as string | undefined;
      if (!commandeId) throw new Error(`Détail conflit sans commande (${r.detailId})`);
      const apres = (detail["details"]?.apres ?? {}) as Record<string, unknown>;

      // 2. Appliquer la nouvelle version (B) sur la commande, colonnes réelles uniquement.
      if (r.keepVersion === "B") {
        const filtered = Object.fromEntries(
          Object.entries(apres).filter(([key]) =>
            (COMMANDE_UPDATABLE_COLUMNS as readonly string[]).includes(key),
          ),
        );
        if (Object.keys(filtered).length > 0) {
          const { error: upErr } = await db
            .from("travaux_commandes")
            .update(filtered)
            .eq("id", commandeId);
          if (upErr) throw new Error(`Mise à jour commande : ${upErr.message}`);
        }
        validees += 1;
      } else {
        conservees += 1;
      }

      // 3. Marquer le conflit d'historique le plus récent non résolu comme résolu.
      const { data: conflits, error: cErr } = await db
        .from("travaux_commandes_historique")
        .select("*")
        .eq("commande_id", commandeId)
        .eq("operation", "conflit")
        .eq("resolu", false)
        .order("created_at", { ascending: false })
        .limit(1);
      if (cErr) throw new Error(`Lecture conflit historique : ${cErr.message}`);
      const conflit = (conflits ?? [])[0] as Record<string, unknown> | undefined;

      if (conflit) {
        const { error: resErr } = await db
          .from("travaux_commandes_historique")
          .update({ resolu: true })
          .eq("id", conflit["id"]);
        if (resErr) throw new Error(`Résolution historique : ${resErr.message}`);

        // 4. Trace de résolution (la version écartée reste consultable via `avant`).
        const trace = {
          import_id: data.importId,
          commande_id: commandeId,
          operation: "resolution",
          avant: conflit["avant"] ?? null,
          apres: { ...apres, version_conservee: r.keepVersion === "A" ? "ancienne" : "nouvelle" },
          resolu: true,
        };
        const { error: tErr } = await db.from("travaux_commandes_historique").insert(trace);
        if (tErr) throw new Error(`Trace de résolution : ${tErr.message}`);
      }

      // V8.19 — supprime le détail « conflit » résolu : sans cela le dialogue re-listait
      // indéfiniment les mêmes conflits après validation (impression « impossible à valider »).
      const { error: delErr } = await db
        .from("travaux_import_details")
        .delete()
        .eq("id", r.detailId);
      if (delErr) throw new Error(`Nettoyage détail conflit : ${delErr.message}`);
    }

    return { validees, conservees };
  });
