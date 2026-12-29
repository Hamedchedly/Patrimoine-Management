/**
 * V9.1 — ARBITRAGES PSP : lecture, reprise du fichier et décisions.
 * Server functions service_role. Tables : migration `20261222_psp_arbitrages.sql`.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  comparerAvecPsp,
  decisionArbitrageSchema,
  fichierArbitragesSchema,
  preparerReport,
  resumeDecision,
  type ArbitrageJournal,
  type ArbitrageLigne,
  type ArbitrageSecurite,
  type BudgetsArbitrage,
  type LignePspComparee,
} from "./arbitrages";
import { normaliserCodeTranche } from "./import.programmation";
import { ANNEES_PSP_OFFICIEL } from "./prep";
import { categorieDepuisCorpsEtat, extraireCodeCorpsEtat } from "./prep.v7";

export type ArbitragesComplet = {
  /** false : la migration n'est pas encore appliquée. */
  disponible: boolean;
  lignes: ArbitrageLigne[];
  securite: ArbitrageSecurite[];
  journal: ArbitrageJournal[];
  budgets: BudgetsArbitrage;
  /** Brouillon qui reçoit le report des arbitrages. */
  programmationId: string | null;
  /** Brouillon de la Préparation PSP, pour la comparaison (null = aucun brouillon). */
  psp: LignePspComparee[] | null;
  /** Enveloppes de la Préparation PSP (null = non définies). */
  enveloppes: BudgetsArbitrage | null;
};

type Montant = { categorie: string; annee: number; montant: number };
const TABLE_ABSENTE = ["42P01", "PGRST205"];

const enBudgets = (lignes: Montant[]): BudgetsArbitrage => {
  const de = (c: string) =>
    ANNEES_PSP_OFFICIEL.map((a) =>
      Number(lignes.find((l) => l.categorie === c && l.annee === a)?.montant ?? 0),
    );
  return { GT: de("GT"), GE: de("GE"), CP: de("CP") };
};

const lireArbitrages = async (): Promise<ArbitragesComplet> => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const db = supabaseAdmin as any;
  const [lignes, securite, journal, budgets, prog] = await Promise.all([
    db.from("psp_arbitrages").select("*").order("tranche_code").order("id"),
    db.from("psp_arbitrages_securite").select("*").order("id"),
    db
      .from("psp_arbitrages_journal")
      .select("*")
      .order("survenu_le", { ascending: false })
      .limit(500),
    db.from("psp_arbitrages_budgets").select("*"),
    db
      .from("psp_programmations")
      .select("id")
      .eq("type", "officielle")
      .eq("statut", "brouillon")
      .eq("annee_debut", ANNEES_PSP_OFFICIEL[0])
      .order("version", { ascending: false })
      .limit(1),
  ]);
  if (lignes.error && TABLE_ABSENTE.includes(lignes.error.code))
    return {
      disponible: false,
      lignes: [],
      securite: [],
      journal: [],
      budgets: enBudgets([]),
      programmationId: null,
      psp: null,
      enveloppes: null,
    };
  for (const r of [lignes, securite, journal, budgets, prog])
    if (r.error) throw new Error(`Lecture des arbitrages : ${r.error.message}`);

  let psp: LignePspComparee[] | null = null;
  let enveloppes: BudgetsArbitrage | null = null;
  const pid = prog.data?.[0]?.id;
  if (pid) {
    const [l, e] = await Promise.all([
      db
        .from("psp_lignes")
        .select("id, tranche_code, corps_etat, nature_travaux, programme")
        .eq("programmation_id", pid)
        .order("tranche_code"),
      db.from("psp_enveloppes").select("categorie, annee, montant").eq("programmation_id", pid),
    ]);
    if (l.error || e.error)
      throw new Error(`Lecture de la Préparation PSP : ${(l.error ?? e.error).message}`);
    psp = l.data;
    if (e.data.length > 0) enveloppes = enBudgets(e.data);
  }
  return {
    disponible: true,
    lignes: lignes.data,
    securite: securite.data,
    journal: journal.data,
    budgets: enBudgets(budgets.data),
    programmationId: pid ?? null,
    psp,
    enveloppes,
  };
};

export const getArbitrages = createServerFn({ method: "GET", strict: false }).handler(() =>
  lireArbitrages(),
);

/**
 * Reporte les arbitrages dans le brouillon PSP : montants, opérations absentes, opérations
 * écartées (remises à zéro) et enveloppes. Tout est recalculé ici ; relancer ne crée pas
 * de doublon.
 */
export const reporterArbitragesDansPsp = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ confirmes: z.array(z.string()).max(2000) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const a = await lireArbitrages();
    if (!a.programmationId || !a.psp || a.lignes.length === 0)
      throw new Error("Aucun arbitrage ou aucun brouillon PSP à mettre à jour.");
    const programmation_id = a.programmationId;
    const { data: prog, error: eF } = await db
      .from("psp_programmations")
      .select("*")
      .eq("id", programmation_id)
      .single();
    if (eF) throw new Error(`Lecture de la programmation : ${eF.message}`);
    if (prog.annees_figees?.length > 0)
      throw new Error(
        `L'année ${prog.annees_figees[0]} est figée : libérez-la dans la Préparation PSP avant de reporter les arbitrages.`,
      );
    const r = preparerReport(comparerAvecPsp(a.lignes, a.psp), new Set(data.confirmes));

    const { data: tr, error: eT } = await db.from("tranches").select("code");
    if (eT) throw new Error(`Lecture des tranches : ${eT.message}`);
    const codes = new Map<string, string>(
      (tr as { code: string }[]).map((t) => [normaliserCodeTranche(t.code), t.code]),
    );
    const champsCorps = (corps: string) => ({
      corps_etat: corps,
      corps_etat_code: extraireCodeCorpsEtat(corps)?.toLowerCase() ?? null,
      categorie: categorieDepuisCorpsEtat(corps),
    });
    const ajouts = r.ajouts.flatMap((l) => {
      const tranche_code = codes.get(normaliserCodeTranche(l.tranche_code));
      return tranche_code
        ? [
            {
              programmation_id,
              tranche_code,
              ...champsCorps(l.corps_etat),
              nature_travaux: l.nature_travaux,
              programme: l.programme,
              origine: "preparation",
              remarques: "Report des arbitrages",
            },
          ]
        : [];
    });
    const zero = Object.fromEntries(ANNEES_PSP_OFFICIEL.map((an) => [String(an), 0]));
    const parId = new Map(a.psp.map((l) => [l.id, l]));
    const majs = [
      ...r.majs.map(({ id, corps_etat, ...m }) => ({
        id,
        patch: { ...m, ...(corps_etat ? champsCorps(corps_etat) : {}) },
      })),
      ...r.retraits.map((id) => ({
        id,
        patch: { programme: { ...parId.get(id)?.programme, ...zero } },
      })),
    ];
    for (let i = 0; i < majs.length; i += 10) {
      const reponses = await Promise.all(
        majs.slice(i, i + 10).map((m) => db.from("psp_lignes").update(m.patch).eq("id", m.id)),
      );
      const echec = reponses.find((x) => x.error);
      if (echec)
        throw new Error(
          `Report interrompu, vous pouvez le relancer sans risque : ${echec.error.message}`,
        );
    }
    if (ajouts.length > 0) {
      const { error } = await db.from("psp_lignes").insert(ajouts);
      if (error) throw new Error(`Ajout des opérations : ${error.message}`);
    }
    const enveloppes = Object.entries(a.budgets).flatMap(([categorie, valeurs]) =>
      ANNEES_PSP_OFFICIEL.map((annee, i) => ({
        programmation_id,
        annee,
        categorie,
        montant: valeurs[i] ?? 0,
      })),
    );
    if (enveloppes.some((e) => e.montant > 0)) {
      const { error } = await db
        .from("psp_enveloppes")
        .upsert(enveloppes, { onConflict: "programmation_id,annee,categorie" });
      if (error) throw new Error(`Mise à jour des enveloppes : ${error.message}`);
    }
    return {
      corrigees: r.majs.length,
      ajoutees: ajouts.length,
      retirees: r.retraits.length,
      ignorees: r.ignores,
      tranchesInconnues: r.ajouts.length - ajouts.length,
    };
  });

/**
 * Reprend le fichier d'arbitrages. N'ajoute que ce qui manque : une ligne déjà
 * présente (et donc peut-être modifiée à l'écran) n'est jamais écrasée.
 */
export const importerArbitrages = createServerFn({ method: "POST" })
  .validator((d: unknown) => fichierArbitragesSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const ajouter = async (table: string, lignes: object[], cle: string): Promise<number> => {
      if (lignes.length === 0) return 0;
      const { data: creees, error } = await db
        .from(table)
        .upsert(lignes, { onConflict: cle, ignoreDuplicates: true })
        .select(cle);
      if (error) throw new Error(`Import (${table}) : ${error.message}`);
      return creees.length;
    };
    const budgets = Object.entries(data.budgets).flatMap(([categorie, valeurs]) =>
      ANNEES_PSP_OFFICIEL.map((annee, i) => ({ categorie, annee, montant: valeurs[i] ?? 0 })),
    );
    // Les lignes en dernier : si une étape échoue, l'import peut être relancé.
    await ajouter("psp_arbitrages_budgets", budgets, "categorie,annee");
    await ajouter("psp_arbitrages_securite", data.securite, "id");
    await ajouter("psp_arbitrages_journal", data.journal, "id");
    const lignes = await ajouter("psp_arbitrages", data.lignes, "id");
    return { lignes, dejaPresentes: data.lignes.length - lignes };
  });

/** Enregistre une décision et l'ajoute au journal. Ne touche pas à psp_lignes. */
export const enregistrerDecisionArbitrage = createServerFn({ method: "POST" })
  .validator((d: unknown) => decisionArbitrageSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const { data: avant, error: eLecture } = await db
      .from("psp_arbitrages")
      .select("tranche_code, operation, priorite")
      .eq("id", data.id)
      .single();
    if (eLecture) throw new Error(`Lecture de l'opération : ${eLecture.message}`);
    const maintenant = new Date().toISOString();
    const { error } = await db
      .from("psp_arbitrages")
      .update({
        choix: data.choix,
        montants: data.choix === "ajuster" ? data.montants : null,
        commentaire: data.commentaire.trim(),
        operation_modifiee: data.operation === avant.operation ? null : data.operation,
        priorite_modifiee: data.priorite === avant.priorite ? null : data.priorite,
        decide_le: maintenant,
        updated_at: maintenant,
      })
      .eq("id", data.id);
    if (error) throw new Error(`Enregistrement de la décision : ${error.message}`);
    const { error: eJournal } = await db.from("psp_arbitrages_journal").insert({
      survenu_le: maintenant,
      objet: `ER.T${avant.tranche_code} · ${data.operation}`,
      detail: resumeDecision(data),
    });
    // La décision est enregistrée : on signale seulement que le journal est incomplet.
    if (eJournal) console.error("[arbitrages] journal", eJournal);
    return { ok: true, journal: !eJournal };
  });
