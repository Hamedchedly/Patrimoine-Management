import { createServerFn } from "@tanstack/react-start";

import { exerciceCourant } from "@/lib/dates";
import { toutLire } from "@/lib/lecture";
import {
  ANNEES_RECENTES,
  calculerReperes,
  type EvenementTravaux,
  type LotRepere,
} from "@/lib/travaux/indicateurs";

const TERMINE = /termin|sold|r[ée]ceptionn|factur[ée]/i;
const ANNULE = /annul/i;

/** Repères de travaux pour tout le patrimoine (lecture seule). */
export const getReperesTravaux = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase-ext/client.server");
  const db = supabaseAdmin as any;
  const exercice = exerciceCourant();

  const programmation = await db
    .from("psp_programmations")
    .select("id")
    .eq("type", "officielle")
    .neq("statut", "archivee")
    .lte("annee_debut", exercice)
    .gte("annee_fin", exercice)
    .order("version", { ascending: false })
    .limit(1);
  if (programmation.error) throw new Error(programmation.error.message);
  const pid: string | undefined = programmation.data?.[0]?.id;

  const [lots, commandes, travaux, lignes] = await Promise.all([
    toutLire(
      () =>
        db
          .from("lots")
          .select("id, code_patrimoine, tranche_code, adresse, ville")
          .eq("actif", true),
      "code_patrimoine",
    ),
    toutLire(() =>
      db
        .from("travaux_commandes")
        .select("id, tranche_code, lot_code, adresse, annee_exercice, etat_travaux")
        .gte("annee_exercice", exercice - ANNEES_RECENTES),
    ),
    toutLire(() => db.from("travaux").select("id, tranche_code, lot_code, date_travaux, statut")),
    pid
      ? toutLire(() =>
          db.from("psp_lignes").select("id, tranche_code, programme").eq("programmation_id", pid),
        )
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [lots, commandes, travaux, lignes]) {
    if (r.error) throw new Error(r.error.message);
  }

  const evenements: EvenementTravaux[] = [];
  for (const c of commandes.data ?? []) {
    const etat = c.etat_travaux ?? "";
    if (ANNULE.test(etat)) continue;
    evenements.push({
      tranche: c.tranche_code,
      lot: c.lot_code,
      adresse: c.adresse,
      annee: Number(c.annee_exercice),
      prevu: Number(c.annee_exercice) === exercice && !TERMINE.test(etat),
    });
  }
  for (const t of travaux.data ?? []) {
    const annee = Number(String(t.date_travaux ?? "").slice(0, 4));
    if (!annee || ANNULE.test(t.statut ?? "")) continue;
    evenements.push({
      tranche: t.tranche_code,
      lot: t.lot_code,
      annee,
      prevu: annee === exercice && !TERMINE.test(t.statut ?? ""),
    });
  }

  const prevues = (lignes.data ?? []).filter(
    (l) => Number(l.programme?.[String(exercice)] ?? 0) > 0,
  );
  if (prevues.length) {
    const ids = prevues.map((l) => l.id);
    const perimetres = await toutLire(() =>
      db
        .from("psp_ligne_patrimoine")
        .select("id, psp_ligne_id, tranche_code, niveau, rue, numero, lot_id")
        .in("psp_ligne_id", ids),
    );
    if (perimetres.error) throw new Error(perimetres.error.message);
    const codeParId = new Map(
      (lots.data ?? []).map((l) => [l.id as string, l.code_patrimoine as string]),
    );
    for (const ligne of prevues) {
      const cibles = (perimetres.data ?? []).filter((p) => p.psp_ligne_id === ligne.id);
      const base = { annee: exercice, prevu: true };
      if (cibles.length === 0) evenements.push({ ...base, tranche: ligne.tranche_code });
      for (const p of cibles) {
        evenements.push({
          ...base,
          tranche: p.tranche_code,
          lot: p.lot_id ? (codeParId.get(p.lot_id) ?? null) : null,
          adresse: p.rue ? `${p.numero ?? ""} ${p.rue}` : null,
        });
      }
    }
  }

  return {
    exercice,
    reperes: calculerReperes((lots.data ?? []) as LotRepere[], evenements, exercice),
  };
});
