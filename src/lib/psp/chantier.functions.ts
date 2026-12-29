/** Planning, points avant travaux et devis reçus. Tables : `20261229_preparation_travaux.sql`. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { STATUTS_POINT, type PlanningOperation, type PointAvantTravaux } from "./chantier";
import { devisRecuEntreeSchema, type DevisRecu } from "./devis.recus";
import { toutLire } from "@/lib/lecture";

const TABLE_ABSENTE = ["42P01", "PGRST205"];
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export type PreparationTravaux = {
  /** false : la migration n'est pas encore appliquée. */
  disponible: boolean;
  points: PointAvantTravaux[];
  planning: PlanningOperation[];
  devisRecus: DevisRecu[];
};

export const getPreparationTravaux = createServerFn({ method: "GET" }).handler(
  async (): Promise<PreparationTravaux> => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const [points, planning, recus] = await Promise.all([
      toutLire(
        () =>
          db
            .from("psp_points_avant_travaux")
            .select("psp_ligne_id, cle, libelle, statut, echeance, note")
            .order("cle"),
        "psp_ligne_id",
      ),
      toutLire(
        () => db.from("psp_planning").select("psp_ligne_id, debut_prevu, fin_prevue"),
        "psp_ligne_id",
      ),
      toutLire(() =>
        db
          .from("psp_devis_recus")
          .select("*")
          .eq("statut", "a_traiter")
          .order("recu_le", { ascending: false }),
      ),
    ]);
    const erreur = (points.error ?? planning.error ?? recus.error) as {
      code?: string;
      message: string;
    } | null;
    if (erreur) {
      if (TABLE_ABSENTE.includes(erreur.code ?? ""))
        return { disponible: false, points: [], planning: [], devisRecus: [] };
      throw new Error(`Lecture de la préparation des travaux : ${erreur.message}`);
    }
    return {
      disponible: true,
      points: points.data as PointAvantTravaux[],
      planning: planning.data as PlanningOperation[],
      devisRecus: recus.data as DevisRecu[],
    };
  },
);

/** Enregistre un point sur une ou plusieurs opérations. Un champ absent n'est pas modifié. */
export const enregistrerPoint = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        pspLigneIds: z.array(z.string().uuid()).min(1).max(500),
        cle: z.string().min(1).max(60),
        libelle: z.string().trim().max(200).nullish(),
        statut: z.enum(STATUTS_POINT),
        echeance: jour.nullish(),
        note: z.string().trim().max(2000).nullish(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const lignes = [...new Set(data.pspLigneIds)].map((id) => ({
      psp_ligne_id: id,
      cle: data.cle,
      statut: data.statut,
      updated_at: new Date().toISOString(),
      ...(data.libelle !== undefined ? { libelle: data.libelle || null } : {}),
      ...(data.echeance !== undefined ? { echeance: data.echeance } : {}),
      ...(data.note !== undefined ? { note: data.note || null } : {}),
    }));
    const { error } = await (supabaseAdmin as any)
      .from("psp_points_avant_travaux")
      .upsert(lignes, { onConflict: "psp_ligne_id,cle" });
    if (error) throw new Error(`Enregistrement du point : ${error.message}`);
    return { nombre: lignes.length };
  });

export const supprimerPoint = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ pspLigneId: z.string().uuid(), cle: z.string().min(1).max(60) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("psp_points_avant_travaux")
      .delete()
      .eq("psp_ligne_id", data.pspLigneId)
      .eq("cle", data.cle);
    if (error) throw new Error(`Suppression du point : ${error.message}`);
    return { ok: true };
  });

export const enregistrerPlanning = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        pspLigneId: z.string().uuid(),
        debut: jour.nullable(),
        fin: jour.nullable(),
      })
      .refine((p) => !p.debut || !p.fin || p.fin >= p.debut, {
        message: "La fin des travaux doit suivre le début.",
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const { error } = await (supabaseAdmin as any).from("psp_planning").upsert(
      {
        psp_ligne_id: data.pspLigneId,
        debut_prevu: data.debut,
        fin_prevue: data.fin,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "psp_ligne_id" },
    );
    if (error) throw new Error(`Enregistrement des dates : ${error.message}`);
    return { ok: true };
  });

/** Dépose des devis lus dans les mails. Un devis déjà connu (même source) est laissé tel quel. */
export const importerDevisRecus = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.array(devisRecuEntreeSchema).min(1).max(500).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const { data: crees, error } = await (supabaseAdmin as any)
      .from("psp_devis_recus")
      .upsert(data, { onConflict: "source_ref", ignoreDuplicates: true, defaultToNull: false })
      .select("id");
    if (error) throw new Error(`Import des devis reçus : ${error.message}`);
    return { crees: crees.length as number, dejaConnus: data.length - crees.length };
  });

export const ignorerDevisRecu = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), ignorer: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("psp_devis_recus")
      .update({
        statut: data.ignorer ? "ignore" : "a_traiter",
        traite_le: data.ignorer ? new Date().toISOString() : null,
      })
      .eq("id", data.id)
      .eq("statut", data.ignorer ? "a_traiter" : "ignore");
    if (error) throw new Error(`Mise à jour du devis reçu : ${error.message}`);
    return { ok: true };
  });

/** Validation par l'utilisateur : complète la demande envoyée, ou crée le devis. */
export const validerDevisRecu = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        pspLigneId: z.string().uuid(),
        devisId: z.string().uuid().nullable(),
        montant: z.number().positive().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    // Réservation d'abord : deux clics ne peuvent pas enregistrer deux fois le même devis.
    const { data: recu, error: eR } = await db
      .from("psp_devis_recus")
      .update({ statut: "enregistre", traite_le: new Date().toISOString() })
      .eq("id", data.id)
      .eq("statut", "a_traiter")
      .select("*")
      .maybeSingle();
    if (eR) throw new Error(`Lecture du devis reçu : ${eR.message}`);
    if (!recu) throw new Error("Ce devis a déjà été traité.");

    const valeurs = {
      statut: "recu",
      montant: data.montant,
      date_devis: recu.date_devis ?? recu.recu_le,
      document_reference: recu.numero_devis,
    };
    const { data: devis, error } = data.devisId
      ? await db
          .from("psp_devis")
          .update(valeurs)
          .eq("id", data.devisId)
          .eq("psp_ligne_id", data.pspLigneId)
          .in("statut", ["a_demander", "demande_envoyee"])
          .select("id")
          .maybeSingle()
      : await db
          .from("psp_devis")
          .insert({ ...valeurs, psp_ligne_id: data.pspLigneId, entreprise: recu.entreprise })
          .select("id")
          .single();
    if (error || !devis) {
      await db
        .from("psp_devis_recus")
        .update({ statut: "a_traiter", traite_le: null })
        .eq("id", data.id);
      throw new Error(
        error
          ? `Enregistrement du devis : ${error.message}`
          : "La demande a changé entre-temps. Actualisez la page.",
      );
    }
    await db.from("psp_devis_recus").update({ psp_devis_id: devis.id }).eq("id", data.id);
    return { ok: true };
  });
