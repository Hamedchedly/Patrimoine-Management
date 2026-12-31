/** Lignes d'opérations d'un exercice : une seule lecture pour Opérations et l'accueil. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { usePreparationTravaux } from "@/components/operations/AvantTravaux";
import { exerciceCourant } from "@/lib/dates";
import {
  getKanbanClotures,
  getKanbanCommandesPassees,
  type ClotureKanban,
} from "@/lib/kanban/functions";
import { avecCommandesSaisies, construireLignesOperations, estEcartee } from "@/lib/kanban/lignes";
import type { CommandePasseeKanban } from "@/lib/kanban/view";
import { getPspSuiviAnnuel, getPspSuiviOperations } from "@/lib/psp/prep.supabase.functions";
import { pastilleDe, type Pastille } from "@/lib/pilotage/pastille";
import { alertesChantier, type PointAvantTravaux } from "@/lib/psp/chantier";
import type { SuiviOperationVue } from "@/lib/psp/suivi.foundation";
import type { LigneRegistreAnnuel } from "@/lib/psp/suivi.view";
import { getEtatSite } from "@/lib/site.functions";

export function useLignesOperations(exerciceDemande?: number | undefined) {
  const etatFn = useServerFn(getEtatSite);
  const etatSite = useQuery({
    queryKey: ["etat-site"],
    queryFn: () => etatFn(),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  // Exercice par défaut : l'année en cours dès qu'elle est programmée (au 1er janvier, les
  // commandes à passer), sinon le dernier exercice qui contient des commandes.
  const exercice =
    exerciceDemande ??
    (etatSite.data || etatSite.isError
      ? etatSite.data && !etatSite.data.anneeProgrammee && etatSite.data.exercice
        ? etatSite.data.exercice
        : exerciceCourant()
      : null);
  const pret = exercice != null;

  const opsFn = useServerFn(getPspSuiviOperations);
  const registreFn = useServerFn(getPspSuiviAnnuel);
  const passeesFn = useServerFn(getKanbanCommandesPassees);
  const cloturesFn = useServerFn(getKanbanClotures);

  const ops = useQuery({
    queryKey: ["psp-suivi-operations"],
    queryFn: () => opsFn(),
    staleTime: 60_000,
    retry: 1,
  });
  const registre = useQuery({
    queryKey: ["psp-suivi-annuel", exercice],
    queryFn: () => registreFn({ data: { annee: exercice as number } }),
    enabled: pret,
    staleTime: 30_000,
    retry: 1,
  });
  const passees = useQuery({
    queryKey: ["kanban-commandes-passees", exercice],
    queryFn: () => passeesFn({ data: { exercice: exercice as number } }),
    enabled: pret,
    staleTime: 30_000,
    retry: false,
  });
  const clotures = useQuery({
    queryKey: ["kanban-clotures", exercice],
    queryFn: () => cloturesFn({ data: { exercice: exercice as number } }),
    enabled: pret,
    staleTime: 30_000,
    retry: false,
  });
  const preparation = usePreparationTravaux();

  const operations = useMemo(() => (ops.data?.operations ?? []) as SuiviOperationVue[], [ops.data]);
  const parId = useMemo(() => new Map(operations.map((o) => [o.identite.id, o])), [operations]);
  const commandesPassees = useMemo(
    () => (passees.data ?? []) as CommandePasseeKanban[],
    [passees.data],
  );
  const lignesRegistre = useMemo(
    () =>
      avecCommandesSaisies(
        (registre.data?.lignes ?? []) as LigneRegistreAnnuel[],
        commandesPassees,
        registre.data?.anneeImportee ?? true,
      ),
    [registre.data, commandesPassees],
  );
  const clotureParCle = useMemo(() => {
    const m = new Map<string, ClotureKanban>();
    for (const c of (clotures.data ?? []) as ClotureKanban[]) {
      const cle = c.psp_ligne_id ? `psp:${c.psp_ligne_id}` : `cmd:${c.commande_id}`;
      if (!m.has(cle)) m.set(cle, c);
    }
    return m;
  }, [clotures.data]);

  const toutes = useMemo(
    () =>
      construireLignesOperations({
        registre: lignesRegistre,
        operations: parId,
        exercice: exercice ?? 0,
        commandesPassees,
        cloturees: new Set(clotureParCle.keys()),
      }),
    [lignesRegistre, parId, exercice, commandesPassees, clotureParCle],
  );
  const pointsParOp = useMemo(() => {
    const m = new Map<string, PointAvantTravaux[]>();
    for (const p of preparation.data?.points ?? [])
      m.set(p.psp_ligne_id, [...(m.get(p.psp_ligne_id) ?? []), p]);
    return m;
  }, [preparation.data]);
  const planningParOp = useMemo(
    () => new Map((preparation.data?.planning ?? []).map((p) => [p.psp_ligne_id, p])),
    [preparation.data],
  );
  const alertes = useMemo(() => {
    const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
    return new Map(
      (preparation.data?.disponible ? toutes : []).flatMap((l) =>
        l.kind === "op" && !estEcartee(l)
          ? [
              [
                l.key,
                alertesChantier({
                  colonne: l.colonne,
                  terminee: l.signaleeTerminee,
                  points: pointsParOp.get(l.key) ?? [],
                  planning: planningParOp.get(l.key) ?? null,
                  aujourdhui,
                }),
              ] as const,
            ]
          : [],
      ),
    );
  }, [toutes, preparation.data, pointsParOp, planningParOp]);
  const pastilles = useMemo(
    () =>
      new Map<string, Pastille>(
        toutes.map((l) => [
          l.key,
          pastilleDe(l, pointsParOp.get(l.key) ?? [], planningParOp.get(l.key)),
        ]),
      ),
    [toutes, pointsParOp, planningParOp],
  );
  return {
    pastilles,
    etatSite,
    exercice,
    ops,
    registre,
    preparation,
    operations,
    parId,
    commandesPassees,
    lignesRegistre,
    clotureParCle,
    toutes,
    pointsParOp,
    planningParOp,
    alertes,
  };
}
