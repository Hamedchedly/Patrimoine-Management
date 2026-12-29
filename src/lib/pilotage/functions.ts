import { createServerFn } from "@tanstack/react-start";

/** Premier e-mail connu de chaque fournisseur (lecture seule). */
export const getEmailsFournisseurs = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("fournisseurs_contacts")
    .select("fournisseur_id, email")
    .not("email", "is", null);
  if (error) throw new Error(`Lecture des contacts : ${error.message}`);
  const emails: Record<string, string> = {};
  for (const c of (data ?? []) as Array<{ fournisseur_id: string; email: string }>) {
    const email = c.email.trim();
    if (email) emails[c.fournisseur_id] ??= email;
  }
  return emails;
});
