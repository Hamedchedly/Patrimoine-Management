/** Carte du Kanban : une opération ou une commande importée. */
import { ficheCommande, ficheFournisseur, ficheTranche } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { PASTILLES, type Pastille } from "@/lib/pilotage/pastille";
import { AlertTriangle } from "lucide-react";

import { ActionPrincipale, MenuLigne } from "@/components/operations/MenuLigne";
import { money0 } from "@/lib/formats";
import { libelleEtat, type LigneOperation } from "@/lib/kanban/lignes";
import type { AlerteChantier } from "@/lib/psp/chantier";
import type { EtatEntrepriseDevis } from "@/lib/kanban/view";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { TonStatut } from "@/lib/statuts";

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
  surDemanderDevis: (l: LigneOperation) => void;
  surSaisirDevis: (l: LigneOperation) => void;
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

const TON_ETAT: Record<LigneOperation["colonne"], TonStatut> = {
  sans_devis: "neutre",
  demande_devis: "attention",
  devis_recus: "info",
  commande_a_passer: "info",
  commande_passee: "accent",
  travaux_en_cours: "accent",
  fin_des_travaux: "succes",
};

export function EtatOperation({ ligne }: { ligne: LigneOperation }) {
  return (
    <Badge variant={ligne.signaleeTerminee ? "attention" : TON_ETAT[ligne.colonne]}>
      {ligne.kind === "op" && ligne.carte.conflit_pilotage ? (
        <AlertTriangle className="size-3" aria-label="État fixé à la main, différent de l'import" />
      ) : null}
      {libelleEtat(ligne)}
    </Badge>
  );
}

/** Urgence de l'opération et date promise ou demande en attente. */
export function RepereDemande({ ligne }: { ligne: LigneOperation }) {
  if (!ligne.urgent && !ligne.engagement && !ligne.report && !ligne.reporteeSur) return null;
  return (
    <span className="mt-1 flex min-w-0 items-center gap-1 text-xs">
      {ligne.urgent ? (
        <Badge variant="danger" className="shrink-0">
          Urgent
        </Badge>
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
    <Badge
      variant="danger"
      className="mt-1 flex w-fit"
      title={urgentes.map((a) => a.texte).join("\n")}
    >
      <AlertTriangle className="size-3" aria-hidden />
      {urgentes.length === 1 ? urgentes[0]?.texte : `${urgentes.length} points avant travaux`}
    </Badge>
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
  const lieu = [ligne.adresse, ligne.ville].filter(Boolean).join(", ");
  return (
    <article className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2">
        <PastilleSuivi ligne={ligne} actions={actions} />
        <LienFiche
          fiche={ficheTranche(ligne.tranche)}
          className="tabnum text-sm font-semibold hover:underline"
        >
          {ligne.tranche}
        </LienFiche>
        <EtatOperation ligne={ligne} />
      </div>
      <button
        type="button"
        onClick={() => actions.surFiche(ligne)}
        className="mt-1.5 block w-full cursor-pointer text-left hover:underline"
      >
        <span className="line-clamp-2 text-sm">{ligne.nature ?? "Sans description"}</span>
      </button>
      <p className="mt-0.5 flex items-baseline gap-2">
        <span className="min-w-0 truncate text-xs text-muted-foreground" title={lieu}>
          {lieu}
        </span>
        <span className="tabnum ml-auto shrink-0 text-sm font-medium">
          {ligne.montant ? money0(ligne.montant) : "À chiffrer"}
        </span>
      </p>

      <RepereDemande ligne={ligne} />
      <BadgeAlertes alertes={actions.alertes.get(ligne.key)} />

      {ligne.entreprise ? (
        <p className="mt-2 truncate text-xs">
          <LienFiche fiche={ficheFournisseur(ligne.entreprise)} className="hover:underline">
            {ligne.entreprise}
          </LienFiche>
          {ligne.numero ? (
            <span className="tabnum text-muted-foreground">
              {" · "}
              <LienFiche
                fiche={ficheCommande(ligne.numero)}
                className="font-medium text-primary hover:underline"
              >
                n° {ligne.numero}
              </LienFiche>
            </span>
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

      <div className="mt-2 flex items-center justify-between gap-1 border-t pt-1.5">
        <span className="-ml-2">
          <ActionPrincipale l={ligne} actions={actions} />
        </span>
        <MenuLigne l={ligne} actions={actions} />
      </div>
    </article>
  );
}
