import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { toutLire } from "@/lib/lecture";
import {
  comparerFactures,
  motifAPart,
  nouvellesDeSyndics,
  type Facture,
  type MotifAPart,
} from "./index";

const texte = z.string().nullable();
const factureSchema = z.object({
  numero_facture: z.string().min(1),
  numero_commande: texte,
  reference: texte,
  fournisseur: texte,
  numero_fournisseur: texte,
  montant: z.number().nullable(),
  stade: texte,
  date_facture: texte,
  date_creation: texte,
  date_echeance: texte,
  date_visa: texte,
  date_analytique: texte,
  exercice_comptable: z.number().int().nullable(),
});

export const importerFactures = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ fichier: z.string().min(1), factures: z.array(factureSchema).max(5000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const connues = await toutLire(() => db.from("travaux_factures").select("*"));
    if (connues.error) throw new Error(`Lecture des factures : ${connues.error.message}`);
    const bilan = comparerFactures(data.factures, (connues.data ?? []) as Facture[]);
    const importe_le = new Date().toISOString();
    for (let i = 0; i < data.factures.length; i += 500) {
      const { error } = await db.from("travaux_factures").upsert(
        data.factures.slice(i, i + 500).map((f) => ({ ...f, fichier: data.fichier, importe_le })),
        { onConflict: "numero_facture" },
      );
      if (error) throw new Error(`Enregistrement des factures : ${error.message}`);
    }
    const syndics = nouvellesDeSyndics(data.factures, (connues.data ?? []) as Facture[]);
    for (let i = 0; i < syndics.length; i += 200) {
      const { error } = await db
        .from("travaux_factures")
        .update({ categorie: "syndic" })
        .in("numero_facture", syndics.slice(i, i + 200));
      if (error) throw new Error(`Classement des factures : ${error.message}`);
    }
    return bilan;
  });

/** Classe des factures à la main (« syndic » = appels de fonds), ou retire le classement. */
export const classerFactures = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(1000), syndic: z.boolean() }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const { error } = await db
      .from("travaux_factures")
      .update({ categorie: data.syndic ? "syndic" : null })
      .in("id", data.ids);
    if (error) throw new Error(`Classement des factures : ${error.message}`);
    return { nombre: data.ids.length };
  });

export type FactureSuivie = Facture & {
  id: string;
  categorie?: string | null;
  /** Commande connue du suivi annuel : tranche et objet. */
  commande: { tranche_code: string | null; descriptif: string | null } | null;
  /** Hors du suivi pour une raison normale : syndic, HO, PMR ou autre secteur. */
  aPart: MotifAPart | null;
  /** Commande retrouvée dans l'export des commandes : tranche et adresse. */
  lieu: { tranche: string | null; adresse: string | null; descriptif: string | null } | null;
};

/** Tranche, adresse et objet de la commande d'après l'export, quand il la contient. */
const lieuExporte = (c: any) =>
  c
    ? {
        tranche: (c.tranche as string | null) || null,
        adresse: [c.adresse, c.commune].filter(Boolean).join(", ") || null,
        descriptif: (c.descriptif as string | null) || null,
      }
    : null;

export const getFactures = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const db = supabaseAdmin as any;
  const [factures, commandes, exportees] = await Promise.all([
    toutLire(() => db.from("travaux_factures").select("*")),
    toutLire(() =>
      db.from("travaux_commandes").select("id, numero_commande, tranche_code, descriptif"),
    ),
    toutLire(() =>
      db
        .from("psp_import_rows")
        .select(
          "id, numero_commande_interne, nature_analytique, descriptif:donnees_brutes->>descriptif, tranche:donnees_brutes->>tranche_code, adresse:donnees_brutes->>adresse, commune:donnees_brutes->>commune",
        ),
    ),
  ]);
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`);
  if (commandes.error) throw new Error(`Lecture des commandes : ${commandes.error.message}`);
  const parNumero = new Map(
    (commandes.data ?? []).map((c: any) => [
      String(c.numero_commande),
      { tranche_code: c.tranche_code, descriptif: c.descriptif },
    ]),
  );
  if (exportees.error) throw new Error(`Lecture de l'export : ${exportees.error.message}`);
  const parExport = new Map<string, any>(
    (exportees.data ?? []).map((c: any) => [String(c.numero_commande_interne), c]),
  );
  return (factures.data ?? []).map((f: any) => {
    const commande = parNumero.get(String(f.numero_commande)) ?? null;
    return {
      ...f,
      montant: f.montant == null ? null : Number(f.montant),
      commande,
      aPart: motifAPart(f, !!commande, parExport),
      lieu: lieuExporte(parExport.get(String(f.numero_commande))),
    };
  }) as FactureSuivie[];
});
