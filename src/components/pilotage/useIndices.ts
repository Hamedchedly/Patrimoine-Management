import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { getFactures } from "@/lib/factures/functions";
import { lignesAnalyse } from "@/lib/pilotage/analyse";
import { indices } from "@/lib/pilotage/indices";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";

/** Les mêmes indices pour l'accueil, la page Budget et l'export. */
export function useIndices(annee: number | undefined) {
  const lireBudget = useServerFn(getTravauxDashboard);
  const lireFactures = useServerFn(getFactures);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => lireBudget(),
    staleTime: 60_000,
  });
  const factures = useQuery({
    queryKey: ["factures"],
    queryFn: () => lireFactures(),
    retry: false,
  });
  const { lignesRegistre, exercice } = useLignesOperations(annee);
  const lignes = useMemo(() => lignesAnalyse(budget.data), [budget.data]);
  const reports = lignesRegistre.filter((l) => l.report).reduce((s, l) => s + (l.engage ?? 0), 0);
  const de = (a: number) => indices(lignes, a, a === exercice ? reports : 0, factures.data ?? []);
  return {
    pret: !!budget.data && !!exercice,
    erreur: budget.error,
    exercice,
    de,
  };
}
