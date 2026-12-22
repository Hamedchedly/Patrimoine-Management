/**
 * V9.1 — ARBITRAGES PSP : lecture, reprise du fichier et décisions.
 * Server functions service_role. Tables : migration `20261222_psp_arbitrages.sql`.
 */
import { createServerFn } from "@tanstack/react-start";

import {
  decisionArbitrageSchema,
  fichierArbitragesSchema,
  resumeDecision,
  type ArbitrageJournal,
  type ArbitrageLigne,
  type ArbitrageSecurite,
  type BudgetsArbitrage,
  type LignePspComparee,
} from "./arbitrages";
import { PSP_ANNEES } from "./prep";

export type ArbitragesComplet = {
  /** false : la migration n'est pas encore appliquée. */
  disponible: boolean;
  lignes: ArbitrageLigne[];
  securite: ArbitrageSecurite[];
  journal: ArbitrageJournal[];
  budgets: BudgetsArbitrage;
  /** Brouillon de la Préparation PSP, pour la comparaison (null = aucun brouillon). */
  psp: LignePspComparee[] | null;
  /** Enveloppes de la Préparation PSP (null = non définies). */
  enveloppes: BudgetsArbitrage | null;
};

type Montant = { categorie: string; annee: number; montant: number };
const TABLE_ABSENTE = ["42P01", "PGRST205"];

const enBudgets = (lignes: Montant[]): BudgetsArbitrage => {
  const de = (c: string) =>
    PSP_ANNEES.map((a) =>
      Number(lignes.find((l) => l.categorie === c && l.annee === a)?.montant ?? 0),
    );
  return { GT: de("GT"), GE: de("GE"), CP: de("CP") };
};

export const getArbitrages = createServerFn({ method: "GET", strict: false }).handler(
  async (): Promise<ArbitragesComplet> => {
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
        .eq("annee_debut", PSP_ANNEES[0])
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
      psp,
      enveloppes,
    };
  },
);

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
      PSP_ANNEES.map((annee, i) => ({ categorie, annee, montant: valeurs[i] ?? 0 })),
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
