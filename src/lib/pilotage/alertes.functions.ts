/** Réponses aux alertes. Table : `20261231_alertes_courriers.sql`. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type ReponseAlerte = {
  cle: string;
  titre: string;
  choix: string | null;
  commentaire: string | null;
  statut: "a_appliquer" | "applique";
  updated_at: string;
};

export const getReponsesAlertes = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("alertes_reponses")
    .select("*")
    .order("updated_at", { ascending: false });
  // Table pas encore créée : les alertes restent lisibles, sans enregistrement.
  if (error && ["42P01", "PGRST205"].includes(error.code))
    return { disponible: false, reponses: [] as ReponseAlerte[] };
  if (error) throw new Error(`Lecture des réponses : ${error.message}`);
  return { disponible: true, reponses: (data ?? []) as ReponseAlerte[] };
});

export const repondreAlerte = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        cle: z.string().min(1).max(200),
        titre: z.string().min(1).max(500),
        choix: z.string().max(200).nullable(),
        commentaire: z.string().trim().max(4000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("alertes_reponses")
      .upsert(
        { ...data, statut: "a_appliquer", updated_at: new Date().toISOString() },
        { onConflict: "cle" },
      );
    if (error) throw new Error(`Réponse non enregistrée : ${error.message}`);
    return { ok: true };
  });
