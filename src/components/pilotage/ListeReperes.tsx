/** Accueil : prochaines échéances et activité récente, deux listes datées de même forme. */
import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, linkOptions } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { useLignesOperations } from "@/components/operations/useLignesOperations";
import Panneau, { LIEN_PANNEAU } from "@/components/pilotage/Panneau";
import { Badge } from "@/components/ui/badge";
import { getFactures } from "@/lib/factures/functions";
import {
  activiteRecente,
  jourParis,
  prochainesEcheances,
  type Repere,
} from "@/lib/pilotage/cockpit";

const jourCourt = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function useReperes(annee: number | undefined) {
  const donnees = useLignesOperations(annee);
  const lireFactures = useServerFn(getFactures);
  const factures = useQuery({
    queryKey: ["factures"],
    queryFn: () => lireFactures(),
    retry: false,
  });
  return {
    ...donnees,
    factures: factures.data,
    aujourdhui: jourParis(new Date()),
    pret: !!donnees.ops.data && !!donnees.registre.data && !factures.isPending,
  };
}

function Liste({
  reperes,
  pret,
  vide,
  exercice,
}: {
  reperes: Repere[];
  pret: boolean;
  vide: string;
  exercice: number | null;
}) {
  if (!pret || !reperes.length)
    return (
      <p role={pret ? undefined : "status"} className="px-4 py-6 text-sm text-muted-foreground">
        {pret ? vide : "Lecture en cours…"}
      </p>
    );
  return (
    <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
      {reperes.map((r) => {
        const contenu: ReactNode = (
          <>
            <span className="tabnum w-14 shrink-0 text-xs text-muted-foreground">
              {jourCourt(r.date)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{r.texte}</span>
              {r.detail ? (
                <span className="block truncate text-xs text-muted-foreground">{r.detail}</span>
              ) : null}
            </span>
            <Badge variant={r.ton}>{r.type}</Badge>
          </>
        );
        const cible = r.op
          ? linkOptions({
              to: "/operations",
              search: { exercice: exercice ?? undefined, op: r.op },
            })
          : r.page
            ? linkOptions({ to: r.page })
            : null;
        const classe = "flex min-h-11 items-center gap-2 px-4 py-1.5";
        return (
          <li key={r.cle}>
            {cible ? (
              <Link {...cible} className={`${classe} hover:bg-muted`}>
                {contenu}
              </Link>
            ) : (
              <div className={classe}>{contenu}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Echeances({ annee }: { annee: number | undefined }) {
  const { toutes, planningParOp, operations, factures, aujourdhui, pret, exercice } =
    useReperes(annee);
  const reperes = useMemo(
    () =>
      prochainesEcheances({
        lignes: toutes,
        planning: planningParOp,
        operations,
        factures: factures ?? [],
        aujourdhui,
      }),
    [toutes, planningParOp, operations, factures, aujourdhui],
  );
  return (
    <Panneau
      titre="Prochaines échéances"
      compte={pret ? reperes.length : undefined}
      action={<span className="text-xs text-muted-foreground">45 jours</span>}
      className="max-h-96"
    >
      <Liste
        reperes={reperes}
        pret={pret}
        exercice={exercice}
        vide="Aucune date à venir dans les 45 prochains jours."
      />
    </Panneau>
  );
}

export function ActiviteRecente({ annee }: { annee: number | undefined }) {
  const { operations, commandesPassees, factures, etatSite, aujourdhui, pret, exercice } =
    useReperes(annee);
  const reperes = useMemo(
    () =>
      activiteRecente({
        operations,
        commandesPassees,
        factures: factures ?? [],
        dernierImport: etatSite.data?.dernierImport ?? null,
        aujourdhui,
      }),
    [operations, commandesPassees, factures, etatSite.data, aujourdhui],
  );
  return (
    <Panneau
      titre="Activité récente"
      action={
        <Link to="/imports" className={LIEN_PANNEAU}>
          Imports
        </Link>
      }
    >
      <Liste
        reperes={reperes}
        pret={pret}
        exercice={exercice}
        vide="Les imports, devis et commandes apparaîtront ici."
      />
    </Panneau>
  );
}
