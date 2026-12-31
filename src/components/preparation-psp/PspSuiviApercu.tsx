/**
 * V8.1 — SOCLE SUIVI : aperçu lecture seule d'une opération (test du socle).
 *
 * Consomme `getPspSuiviOperation` (vue métier agrégée : programmation +
 * consultation + commandes liées + exécution). Aucune écriture, aucun MOCK :
 * les sections vides affichent « Aucune donnée disponible ».
 * Interface volontairement minimale — le module final viendra en V8.2+.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Circle, CheckCircle2, GitBranch, Building2, Loader2 } from "lucide-react";

import { ficheCommande, ficheFournisseur } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { Badge } from "@/components/ui/badge";
import { money0 } from "@/lib/formats";
import { getPspSuiviOperation } from "@/lib/psp/prep.supabase.functions";

const fmtDate = (v: string | null | undefined): string =>
  v ? new Date(v).toLocaleDateString("fr-FR") : "—";

export default function PspSuiviApercu({ pspLigneId }: { pspLigneId: string }) {
  const fetchSuivi = useServerFn(getPspSuiviOperation);
  const { data, isLoading, error } = useQuery({
    queryKey: ["psp-suivi-operation", pspLigneId],
    queryFn: () => fetchSuivi({ data: { pspLigneId } }),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  return (
    <div className="rounded-lg border bg-card p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <GitBranch className="size-3.5" />
        Suivi — aperçu (socle V8.1)
      </p>

      {isLoading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Chargement du suivi…
        </p>
      ) : error || !data ? (
        <p className="text-xs text-muted-foreground">Aucune donnée disponible.</p>
      ) : (
        <div className="space-y-3">
          {/* Synthèse du parcours (PROGRAMMÉ → … → TERMINÉ) */}
          <div className="flex flex-wrap gap-1.5">
            {data.synthese.map((etape) => (
              <span
                key={etape.code}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${
                  etape.atteint
                    ? "border-success/40 bg-success/10 text-success"
                    : "border-muted bg-muted/40 text-muted-foreground"
                }`}
              >
                {etape.atteint ? (
                  <CheckCircle2 className="size-2.5" />
                ) : (
                  <Circle className="size-2.5" />
                )}
                {etape.label}
              </span>
            ))}
          </div>

          {/* Statuts séparés : PSP / CONSULTATION / RAPPROCHEMENT / EXÉCUTION */}
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="text-xs">
              PSP : {data.programmation.statut_psp_label}
            </Badge>
            <Badge variant="outline" className="text-xs">
              Consultation : {data.consultation.statut_label}
            </Badge>
            <Badge variant="outline" className="text-xs">
              Commande : {data.commandes.statut_rapprochement_label}
            </Badge>
            <Badge variant="outline" className="text-xs">
              Exécution : {data.execution.statut_label}
            </Badge>
            {data.consultation.relance_necessaire && (
              <Badge variant="attention">Relance nécessaire</Badge>
            )}
          </div>

          {/* Entreprises consultées (multi-devis) */}
          <div>
            <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <Building2 className="size-3" />
              Entreprises consultées ({data.consultation.nb_entreprises_consultees})
            </p>
            {data.consultation.entreprises.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aucune donnée disponible.</p>
            ) : (
              <ul className="space-y-1">
                {data.consultation.entreprises.map((e) => (
                  <li
                    key={e.fournisseur_id ?? e.entreprise}
                    className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded border border-dashed px-2 py-1 text-xs"
                  >
                    <LienFiche
                      fiche={
                        e.fournisseur_id
                          ? { type: "fournisseur", id: e.fournisseur_id }
                          : ficheFournisseur(e.entreprise)
                      }
                      className="font-semibold text-primary hover:underline"
                    >
                      {e.entreprise}
                    </LienFiche>
                    <span className="text-muted-foreground">
                      Demande : {fmtDate(e.date_demande)}
                    </span>
                    {e.date_devis && (
                      <span className="text-muted-foreground">Devis : {fmtDate(e.date_devis)}</span>
                    )}
                    <span>
                      {e.statut_consultation === "devis_retenu" ? "Devis retenu" : e.statut_devis}
                    </span>
                    <span className="font-semibold">
                      {e.montant == null ? "—" : money0(e.montant)}
                    </span>
                    {e.relance_necessaire && <Badge variant="attention">Relance</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Commandes rattachées */}
          <div>
            <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <GitBranch className="size-3" />
              Commandes rattachées ({data.commandes.nb_commandes})
            </p>
            {data.commandes.liees.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aucune donnée disponible.</p>
            ) : (
              <ul className="space-y-1">
                {data.commandes.liees.map((c) => (
                  <li
                    key={c.lien_id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded border border-dashed px-2 py-1 text-xs"
                  >
                    <LienFiche
                      fiche={ficheCommande(c.numero_commande)}
                      className="font-semibold text-primary hover:underline"
                    >
                      {c.numero_commande ?? "—"}
                    </LienFiche>
                    <span className="text-muted-foreground">{c.entreprise ?? "—"}</span>
                    <span className="text-muted-foreground">
                      {c.budget == null ? "—" : money0(c.budget)}
                    </span>
                    <span className="text-muted-foreground">{c.etat_commande ?? "—"}</span>
                    <Badge variant="outline" className="text-xs">
                      {c.statut_rapprochement_label}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Financier agrégé (B programmé + C commandé/engagé/payé — sources réelles) */}
          <div className="grid grid-cols-2 gap-1.5 rounded border border-dashed p-2 text-xs sm:grid-cols-5">
            <div>
              <p className="text-muted-foreground">Programmé</p>
              <p className="font-semibold">{money0(data.programmation.montant_total)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Commandé</p>
              <p className="font-semibold">{money0(data.commandes.budget_commande)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Engagé</p>
              <p className="font-semibold">{money0(data.commandes.engage)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Payé</p>
              <p className="font-semibold">{money0(data.commandes.paye)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Reste</p>
              <p className="font-semibold">
                {money0(data.programmation.montant_total - data.commandes.engage)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
