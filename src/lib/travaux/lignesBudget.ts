/**
 * Lignes du budget sans commande (module pur), partagées par Budget et l'accueil : lignes du
 * suivi annuel importé, puis programmation des années dont le suivi n'est pas encore importé.
 */
import type { CommandeTravauxEnrichie, TravauxDashboardData } from "./dashboard.functions.ts";
import { lignesProgrammees } from "./repartition.ts";
import { estNonRealisee, exerciceLigneSuivi } from "./suivi.stats.ts";

export function lignesSansCommandeDe(data: TravauxDashboardData | undefined): {
  suivi: CommandeTravauxEnrichie[];
  programmees: CommandeTravauxEnrichie[];
} {
  if (!data) return { suivi: [], programmees: [] };
  const { tranchesDetails, adresseRuesParTranche, lignesSuivi } = data;
  const suivi: CommandeTravauxEnrichie[] = lignesSuivi.map(
    (l: Record<string, unknown>): CommandeTravauxEnrichie => {
      const trancheCode = l["tranche_code"] ? String(l["tranche_code"]) : null;
      const detail = tranchesDetails.find((td) => td.code === trancheCode);
      const programme = (l["programme"] as Record<string, number> | undefined) ?? {};
      const anneeExercice = exerciceLigneSuivi(l as Parameters<typeof exerciceLigneSuivi>[0]);
      return {
        id: String(l["id"]),
        sans_commande: true,
        numero_commande: "",
        secteur: null,
        tranche_code: trancheCode,
        lot_code: null,
        batiment: null,
        charge_clientele: null,
        adresse:
          adresseRuesParTranche[trancheCode ?? ""] ??
          (detail ? [detail.libelle, detail.localite].filter(Boolean).join(" – ") : null),
        nature_analytique: l["categorie"] ? String(l["categorie"]) : null,
        corps_etat: l["corps_etat"] ? String(l["corps_etat"]) : null,
        charge_operation: null,
        ligne_budget: l["ligne_budget"] ? String(l["ligne_budget"]) : null,
        descriptif: l["nature_travaux"] ? String(l["nature_travaux"]) : null,
        budget:
          anneeExercice != null ? Number(programme[String(anneeExercice)] ?? 0) || null : null,
        numero_fournisseur: null,
        fournisseur: null,
        etat_commande: null,
        // V8.16 — engagé/payé réels des lignes sans commande (colonnes migration V8.16).
        engage: Number(l["montant_engage"]) || 0,
        ecart: null,
        paye: Number(l["montant_paye"]) || 0,
        solde: null,
        etat_travaux: estNonRealisee(l["remarques"] as string | null) ? "Non réalisée" : null,
        date_demarrage: null,
        date_fin_travaux: null,
        observations: null,
        support_communication: null,
        date_communication: null,
        annee_exercice: anneeExercice,
        classification_programmation: null,
        classification_secteur: null,
        actif: true,
        created_at: "",
        updated_at: "",
      };
    },
  );

  const importees = new Set(
    [...data.commandes, ...suivi].flatMap((r) => (r.annee_exercice ? [r.annee_exercice] : [])),
  );
  const programmees = lignesProgrammees(
    data.lignesProgrammation,
    data.commandesSaisies,
    importees,
  ).map(
    (l) =>
      ({
        id: `${l.id}-${l.annee}`,
        sans_commande: true,
        // Hors programme : le montant estimé ne grossit pas le budget de l'année.
        ...(l.origine === "hors_psp" ? {} : { cle_budget: l.id }),
        numero_commande: l.commande?.numero_commande ?? "",
        tranche_code: l.tranche_code,
        adresse: adresseRuesParTranche[l.tranche_code ?? ""] ?? null,
        nature_analytique: l.categorie,
        corps_etat: l.corps_etat,
        ligne_budget: l.ligne_budget,
        descriptif: l.nature_travaux,
        budget: l.budget,
        fournisseur: l.commande?.entreprise ?? null,
        engage: l.commande?.montant_prevu ?? 0,
        paye: 0,
        etat_commande: l.commande ? "Saisie, en attente d'import" : null,
        annee_exercice: l.annee,
        actif: true,
      }) as unknown as CommandeTravauxEnrichie,
  );
  return { suivi, programmees };
}
