/** Tâches et notes libres de l'accueil (table `notes_accueil`). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type Note = { id: string; texte: string; tache: boolean; fait: boolean; created_at: string };

export type SaisieNote = {
  id?: string;
  texte?: string;
  tache?: boolean;
  fait?: boolean;
  supprimer?: boolean;
};

export const getNotes = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("notes_accueil")
    .select("id, texte, tache, fait, created_at")
    .order("fait")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Lecture des notes : ${error.message}`);
  return (data ?? []) as Note[];
});

export const enregistrerNote = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        texte: z.string().trim().min(1).max(4000).optional(),
        tache: z.boolean().optional(),
        fait: z.boolean().optional(),
        supprimer: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const table = () => (supabaseAdmin as any).from("notes_accueil");
    const { id, supprimer, ...champs } = data;
    const { error } = !id
      ? await table().insert(champs)
      : supprimer
        ? await table().delete().eq("id", id)
        : await table().update(champs).eq("id", id);
    if (error) throw new Error(`Enregistrement de la note : ${error.message}`);
    return { ok: true };
  });
