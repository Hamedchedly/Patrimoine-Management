/** Destinataires par sous-secteur. Table : `20261231_alertes_courriers.sql`. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Destinataires } from "./courriers";

export const getDestinataires = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const { data, error } = await (supabaseAdmin as any).from("parametres_courriers").select("*");
  if (error) throw new Error(`Lecture des destinataires : ${error.message}`);
  return (data ?? []) as Destinataires[];
});

const nom = z.string().trim().max(120).nullable();
const email = z.string().trim().email("Adresse e-mail invalide.").max(200).nullable();

export const enregistrerDestinataires = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        sous_secteur: z.string().min(1).max(60),
        charge_nom: nom,
        charge_email: email,
        responsable_nom: nom,
        responsable_email: email,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("parametres_courriers")
      .upsert({ ...data, updated_at: new Date().toISOString() }, { onConflict: "sous_secteur" });
    if (error) throw new Error(`Enregistrement : ${error.message}`);
    return { ok: true };
  });
