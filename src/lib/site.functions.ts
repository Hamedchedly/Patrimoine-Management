/** Données transverses de l'en-tête : fraîcheur, commandes à rapprocher, recherche globale. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { exerciceCourant } from "@/lib/dates";
import { nettoyerRecherche, toutLire } from "@/lib/lecture";
import { rattacheeParLigneBudget, type LigneRattachable } from "@/lib/travaux/rattachement";
import { categorieAPart } from "@/lib/travaux/suivi.stats";

export type EtatSite = {
  /** Date ISO du dernier import du suivi annuel terminé. */
  dernierImport: string | null;
  /** Dernier exercice contenant des commandes. */
  exercice: number | null;
  /** Des opérations sont programmées sur l'année en cours. */
  anneeProgrammee: boolean;
  /** Commandes de cet exercice sans opération rattachée. */
  aRapprocher: number;
};

export const getEtatSite = createServerFn({ method: "GET" }).handler(
  async (): Promise<EtatSite> => {
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const annee = exerciceCourant();
    const [importR, exerciceR, liensR, programmeR, lignesR] = await Promise.all([
      db
        .from("import_travaux")
        .select("demarre_at")
        .eq("statut", "termine")
        .order("demarre_at", { ascending: false })
        .limit(1),
      db
        .from("travaux_commandes")
        .select("annee_exercice")
        .not("annee_exercice", "is", null)
        .order("annee_exercice", { ascending: false })
        .limit(1),
      toutLire(() => db.from("psp_command_links").select("id, commande_id")),
      db.from("psp_lignes").select("id").gt(`programme->"${annee}"`, 0).limit(1),
      toutLire(() =>
        db
          .from("psp_lignes")
          .select("id, origine, tranche_code, ligne_budget, categorie, programme"),
      ),
    ]);
    const erreur =
      importR.error ?? exerciceR.error ?? liensR.error ?? programmeR.error ?? lignesR.error;
    if (erreur) throw new Error(erreur.message);
    const exercice = (exerciceR.data?.[0]?.annee_exercice ?? null) as number | null;
    let aRapprocher = 0;
    if (exercice != null) {
      const { data, error } = await toutLire(() =>
        db
          .from("travaux_commandes")
          .select("id, nature_analytique, descriptif, ligne_budget, tranche_code, annee_exercice")
          .eq("annee_exercice", exercice),
      );
      if (error) throw new Error(error.message);
      const liees = new Set((liensR.data ?? []).map((l) => l.commande_id));
      const lignes = (lignesR.data ?? []) as LigneRattachable[];
      aRapprocher = (data ?? []).filter(
        (c) => !liees.has(c.id) && !categorieAPart(c) && !rattacheeParLigneBudget(c, lignes),
      ).length;
    }
    return {
      dernierImport: importR.data?.[0]?.demarre_at ?? null,
      exercice,
      anneeProgrammee: (programmeR.data ?? []).length > 0,
      aRapprocher,
    };
  },
);

export type ResultatsSite = {
  tranches: { code: string; ville: string }[];
  adresses: { adresse: string; ville: string; tranche: string }[];
  logements: { code: string; adresse: string; ville: string }[];
  fournisseurs: { id: string; nom: string }[];
  commandes: { numero: string; fournisseur: string; descriptif: string; exercice: number | null }[];
  operations: { id: string; tranche: string; nature: string }[];
};

/** Recherche globale (Ctrl+K) : quelques résultats par famille, filtrés par la base. */
export const rechercherSite = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ q: z.string().max(120) }).parse(d))
  .handler(async ({ data }): Promise<ResultatsSite> => {
    const q = nettoyerRecherche(data.q);
    const vide: ResultatsSite = {
      tranches: [],
      adresses: [],
      logements: [],
      fournisseurs: [],
      commandes: [],
      operations: [],
    };
    if (q.length < 2) return vide;
    const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
    const db = supabaseAdmin as any;
    const m = `%${q}%`;
    const [tr, ad, lo, fo, co, op] = await Promise.all([
      db
        .from("tranches")
        .select("code, localite")
        .eq("actif", true)
        .or(`code.ilike.${q}%,localite.ilike.${m}`)
        .order("code")
        .limit(5),
      db
        .from("lots")
        .select("adresse, ville, tranche_code")
        .eq("actif", true)
        .ilike("adresse", m)
        .order("adresse")
        .limit(200),
      db
        .from("lots")
        .select("code_patrimoine, adresse, ville")
        .eq("actif", true)
        .or(`code_patrimoine.ilike.${m},locataire_nom.ilike.${m}`)
        .order("code_patrimoine")
        .limit(5),
      db.from("fournisseurs").select("id, nom").ilike("nom", m).order("nom").limit(5),
      db
        .from("travaux_commandes")
        .select("numero_commande, fournisseur, descriptif, annee_exercice")
        .or(`numero_commande.ilike.${m},fournisseur.ilike.${m},descriptif.ilike.${m}`)
        .order("annee_exercice", { ascending: false, nullsFirst: false })
        .limit(6),
      db
        .from("psp_lignes")
        .select("id, tranche_code, nature_travaux")
        .or(`nature_travaux.ilike.${m},tranche_code.ilike.${q}%`)
        .order("tranche_code")
        .limit(6),
    ]);
    const erreur = [tr, ad, lo, fo, co, op].find((r) => r.error)?.error;
    if (erreur) throw new Error(erreur.message);

    const adresses = new Map<string, ResultatsSite["adresses"][number]>();
    for (const l of ad.data ?? []) {
      const cle = `${l.adresse}|${l.ville}|${l.tranche_code}`;
      if (adresses.size < 5 && !adresses.has(cle))
        adresses.set(cle, {
          adresse: l.adresse ?? "",
          ville: l.ville ?? "",
          tranche: l.tranche_code ?? "",
        });
    }
    return {
      tranches: (tr.data ?? []).map((t: any) => ({ code: t.code, ville: t.localite ?? "" })),
      adresses: [...adresses.values()],
      logements: (lo.data ?? []).map((l: any) => ({
        code: l.code_patrimoine,
        adresse: l.adresse ?? "",
        ville: l.ville ?? "",
      })),
      fournisseurs: (fo.data ?? []).map((f: any) => ({ id: f.id, nom: f.nom ?? "" })),
      commandes: (co.data ?? []).map((c: any) => ({
        numero: c.numero_commande,
        fournisseur: c.fournisseur ?? "",
        descriptif: c.descriptif ?? "",
        exercice: c.annee_exercice,
      })),
      operations: (op.data ?? []).map((o: any) => ({
        id: o.id,
        tranche: o.tranche_code ?? "",
        nature: o.nature_travaux ?? "",
      })),
    };
  });
