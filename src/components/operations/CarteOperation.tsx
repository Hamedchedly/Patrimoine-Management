/** Carte du Kanban : une opération ou une commande importée. */
import { PASTILLES, type Pastille } from "@/lib/pilotage/pastille";
import { AlertTriangle, ArrowRight, Paperclip, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import { libelleEtat, type LigneOperation } from "@/lib/kanban/lignes";
import type { AlerteChantier } from "@/lib/psp/chantier";
import type { EtatEntrepriseDevis } from "@/lib/kanban/view";
import { cn } from "@/lib/utils";

export type ActionsLigne = {
  surFiche: (l: LigneOperation) => void;
  surEtape: (l: LigneOperation) => void;
  surDeclarer: (l: LigneOperation) => void;
  surRetirerSignalement: (l: LigneOperation) => void;
  surSupprimerCommande: (id: string) => void;
  /** Alertes « avant travaux » par opération. */
  alertes: Map<string, AlerteChantier[]>;
  pastilles: Map<string, Pastille>;
  /** Ouvre les dates et les points avant travaux d'une ligne. */
  surPlanifier: (l: LigneOperation) => void;
};

/** La pastille de suivi : un clic ouvre la planification. */
export function PastilleSuivi({
  ligne,
  actions,
}: {
  ligne: LigneOperation;
  actions: ActionsLigne;
}) {
  const p = actions.pastilles.get(ligne.key);
  const style = PASTILLES.find((x) => x.code === p?.couleur);
  if (!p || !style) return null;
  const texte = p.manques.length ? `${style.label} : ${p.manques.join(", ")}` : style.label;
  return (
    <button
      type="button"
      title={texte}
      aria-label={`Planifier. ${texte}`}
      onClick={() => actions.surPlanifier(ligne)}
      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-muted"
    >
      <span className={cn("size-3 rounded-full", style.classe)} aria-hidden />
    </button>
  );
}

const PASTILLE: Record<EtatEntrepriseDevis, { classe: string; label: string }> = {
  attente: { classe: "bg-warning", label: "en attente" },
  relance: { classe: "bg-destructive", label: "à relancer" },
  recu: { classe: "bg-success", label: "reçu" },
};

export const COULEUR_ETAT: Record<LigneOperation["colonne"], string> = {
  sans_devis: "bg-muted text-foreground",
  demande_devis: "bg-warning/15 text-warning-text",
  devis_recus: "bg-info/10 text-info-text",
  commande_a_passer: "bg-info/10 text-info-text",
  commande_passee: "bg-primary/10 text-primary",
  travaux_en_cours: "bg-primary/10 text-primary",
  fin_des_travaux: "bg-success/10 text-success",
};

export function EtatOperation({ ligne }: { ligne: LigneOperation }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium",
        ligne.signaleeTerminee ? "bg-warning/15 text-warning-text" : COULEUR_ETAT[ligne.colonne],
      )}
    >
      {ligne.kind === "op" && ligne.carte.conflit_pilotage ? (
        <AlertTriangle className="size-3" aria-label="État fixé à la main, différent de l'import" />
      ) : null}
      {libelleEtat(ligne)}
    </span>
  );
}

/** Urgence de l'opération et date promise ou demande en attente. */
export function RepereDemande({ ligne }: { ligne: LigneOperation }) {
  if (!ligne.urgent && !ligne.engagement && !ligne.report && !ligne.reporteeSur) return null;
  return (
    <span className="mt-1 flex min-w-0 items-center gap-1 text-xs">
      {ligne.urgent ? (
        <span className="shrink-0 rounded-md bg-destructive/10 px-1.5 font-medium text-destructive">
          Urgent
        </span>
      ) : null}
      {ligne.report || ligne.reporteeSur ? (
        <span className="shrink-0 rounded-md bg-muted px-1.5 font-medium">
          {ligne.report ? `Report ${ligne.report}` : `Reportée sur ${ligne.reporteeSur}`}
        </span>
      ) : null}
      {ligne.engagement ? (
        <span className="truncate text-warning-text" title={ligne.engagement}>
          {ligne.engagement}
        </span>
      ) : null}
    </span>
  );
}

/** Signale les points urgents avant travaux. */
export function BadgeAlertes({ alertes }: { alertes: AlerteChantier[] | undefined }) {
  const urgentes = (alertes ?? []).filter((a) => a.niveau === "urgent");
  if (urgentes.length === 0) return null;
  return (
    <span
      className="mt-1 flex w-fit items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
      title={urgentes.map((a) => a.texte).join("\n")}
    >
      <AlertTriangle className="size-3" aria-hidden />
      {urgentes.length === 1 ? urgentes[0]?.texte : `${urgentes.length} points avant travaux`}
    </span>
  );
}

export default function CarteOperation({
  ligne,
  actions,
}: {
  ligne: LigneOperation;
  actions: ActionsLigne;
}) {
  const op = ligne.kind === "op" ? ligne.carte : null;
  const enTravaux = ligne.colonne === "commande_passee" || ligne.colonne === "travaux_en_cours";
  const saisie = op?.commandePassee && op.commandePassee.statut !== "confirme" ? op : null;
  const lieu = [ligne.adresse, ligne.ville].filter(Boolean).join(", ");
  return (
    <article className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2">
        <PastilleSuivi ligne={ligne} actions={actions} />
        <span className="tabnum text-sm font-semibold">{ligne.tranche}</span>
        <EtatOperation ligne={ligne} />
        <span className="tabnum ml-auto text-sm font-medium">
          {ligne.montant ? money0(ligne.montant) : "À chiffrer"}
        </span>
      </div>
      <button
        type="button"
        onClick={() => actions.surFiche(ligne)}
        className="mt-1.5 block w-full cursor-pointer text-left hover:underline"
      >
        <span className="line-clamp-2 text-sm">{ligne.nature ?? "Sans description"}</span>
      </button>
      {lieu ? (
        <p className="mt-0.5 truncate text-xs text-muted-foreground" title={lieu}>
          {lieu}
        </p>
      ) : null}

      <RepereDemande ligne={ligne} />
      <BadgeAlertes alertes={actions.alertes.get(ligne.key)} />

      {ligne.entreprise ? (
        <p className="mt-2 truncate text-xs">
          {ligne.entreprise}
          {ligne.numero ? (
            <span className="tabnum text-muted-foreground"> · n° {ligne.numero}</span>
          ) : null}
        </p>
      ) : op && op.entreprisesConsultees.length > 0 ? (
        <ul className="mt-2 space-y-0.5 text-xs">
          {op.entreprisesConsultees.slice(0, 4).map((d) => (
            <li key={d.entreprise} className="flex items-center gap-1.5">
              <span
                className={cn("size-2 shrink-0 rounded-full", PASTILLE[d.etat].classe)}
                aria-hidden
              />
              <span className="truncate">{d.entreprise}</span>
              <span className="tabnum ml-auto shrink-0 text-muted-foreground">
                {d.etat === "recu" && d.montant != null
                  ? money0(d.montant)
                  : PASTILLE[d.etat].label}
              </span>
            </li>
          ))}
          {op.entreprisesConsultees.length > 4 ? (
            <li className="text-muted-foreground">
              et {op.entreprisesConsultees.length - 4} autres
            </li>
          ) : null}
        </ul>
      ) : null}

      {op || enTravaux ? (
        <div className="mt-2 flex flex-wrap items-center gap-1 border-t pt-2">
          {op && !enTravaux && ligne.colonne !== "fin_des_travaux" ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-primary"
              onClick={() => actions.surEtape(ligne)}
            >
              Étape suivante <ArrowRight className="size-3.5" />
            </Button>
          ) : null}
          {enTravaux ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2"
              onClick={() => actions.surDeclarer(ligne)}
              title="Signaler la fin des travaux et joindre facture ou PV"
            >
              {ligne.signaleeTerminee ? (
                <>
                  <Paperclip className="size-3.5" /> Pièces jointes
                </>
              ) : (
                "Déclarer terminée"
              )}
            </Button>
          ) : null}
          {ligne.signaleeTerminee ? (
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto size-7"
              aria-label="Retirer le signalement de fin de travaux"
              title="Retirer le signalement de fin de travaux"
              onClick={() => actions.surRetirerSignalement(ligne)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          ) : saisie?.commandePassee ? (
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto size-7"
              aria-label="Supprimer la commande saisie à la main"
              title="Supprimer la commande saisie à la main"
              onClick={() =>
                saisie.commandePassee && actions.surSupprimerCommande(saisie.commandePassee.id)
              }
            >
              <Trash2 className="size-3.5" />
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
