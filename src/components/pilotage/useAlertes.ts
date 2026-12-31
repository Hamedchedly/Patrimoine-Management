/** Alertes à trancher : le même calcul pour la page Alertes et l'accueil. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { exerciceCourant } from "@/lib/dates";
import { etatFacture } from "@/lib/factures";
import { getFactures } from "@/lib/factures/functions";
import { calculerAlertes } from "@/lib/pilotage/alertes";
import { getCommandesHorsSuivi, getReponsesAlertes } from "@/lib/pilotage/alertes.functions";
import { lignesAnalyse } from "@/lib/pilotage/analyse";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";

export const CLE_REPONSES = ["alertes-reponses"] as const;

export function useAlertes() {
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
  });
  const fetchFactures = useServerFn(getFactures);
  const factures = useQuery({ queryKey: ["factures"], queryFn: () => fetchFactures(), retry: 1 });
  const fetchHorsSuivi = useServerFn(getCommandesHorsSuivi);
  const horsSuivi = useQuery({
    queryKey: ["commandes-hors-suivi"],
    queryFn: () => fetchHorsSuivi(),
    retry: 1,
  });
  const fetchReponses = useServerFn(getReponsesAlertes);
  const reponses = useQuery({ queryKey: CLE_REPONSES, queryFn: () => fetchReponses() });

  const alertes = useMemo(
    () =>
      calculerAlertes(
        lignesAnalyse(budget.data),
        (factures.data ?? []).map((f) => ({ ...f, etat: etatFacture(f), connue: !!f.commande })),
        exerciceCourant(),
        horsSuivi.data ?? [],
      ),
    [budget.data, factures.data, horsSuivi.data],
  );
  const parCle = useMemo(
    () => new Map((reponses.data?.reponses ?? []).map((r) => [r.cle, r])),
    [reponses.data],
  );
  const sansReponse = useMemo(
    () =>
      alertes.filter((a) => {
        const reponse = parCle.get(a.cle);
        return !reponse || (a.persiste && !a.clos?.includes(reponse.choix ?? ""));
      }),
    [alertes, parCle],
  );
  return {
    budget,
    factures,
    reponses,
    parCle,
    sansReponse,
    /** Vrai quand le compte est définitif (toutes les sources lues). */
    pret: !!budget.data && !!reponses.data && !factures.isPending && !horsSuivi.isPending,
  };
}
