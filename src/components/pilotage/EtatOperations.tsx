/** Accueil : où en est le travail, sur une seule ligne ; chaque nombre ouvre sa liste. */
import { Link, linkOptions } from "@tanstack/react-router";

import { useAlertes } from "@/components/pilotage/useAlertes";
import { useSemaine } from "@/components/pilotage/useSemaine";
import { estEcartee, groupeDeLigne, type LigneOperation } from "@/lib/kanban/lignes";
import { cn } from "@/lib/utils";

export default function EtatOperations({ annee }: { annee: number | undefined }) {
  const { exercice, ops, registre, toutes, preparation, nbRelances } = useSemaine(annee);
  const { sansReponse, pret: alertesPretes } = useAlertes();
  const pret = !!(ops.data && registre.data && exercice);
  const suivies = toutes.filter((l) => !estEcartee(l));
  const nb = (f: (l: LigneOperation) => boolean) => (pret ? suivies.filter(f).length : null);
  const ex = exercice ?? undefined;
  const cellules = [
    {
      label: "Opérations actives",
      valeur: nb((l) => groupeDeLigne(l) !== "termines"),
      lien: linkOptions({ to: "/operations", search: { exercice: ex } }),
    },
    {
      label: "Commandes en cours",
      valeur: nb((l) => groupeDeLigne(l) === "commande_travaux"),
      lien: linkOptions({ to: "/operations", search: { exercice: ex, etat: "commande_travaux" } }),
    },
    {
      label: "Devis attendus",
      valeur: nb((l) => l.colonne === "demande_devis"),
      note: pret && nbRelances ? `${nbRelances} à relancer` : null,
      lien: linkOptions({ to: "/operations", search: { exercice: ex, vue: "campagne" } }),
    },
    {
      label: "Devis reçus à enregistrer",
      valeur: preparation.data ? preparation.data.devisRecus.length : null,
      lien: linkOptions({ to: "/operations", search: { exercice: ex, vue: "devis-recus" } }),
    },
    {
      label: "Alertes à traiter",
      valeur: alertesPretes ? sansReponse.length : null,
      lien: linkOptions({ to: "/alertes" }),
    },
  ];
  return (
    <nav
      aria-label="Où en sont les opérations"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 lg:grid-cols-5"
    >
      {cellules.map((c) => (
        <Link
          key={c.label}
          {...c.lien}
          className="flex items-baseline justify-between gap-2 bg-card px-4 py-3 transition-colors hover:bg-muted max-lg:last:col-span-2"
        >
          <span className="min-w-0 text-sm">
            {c.label}
            {c.note ? <span className="block text-xs text-warning-text">{c.note}</span> : null}
          </span>
          <span
            className={cn("tabnum text-xl font-semibold", !c.valeur && "text-muted-foreground")}
          >
            {c.valeur ?? "…"}
          </span>
        </Link>
      ))}
    </nav>
  );
}
