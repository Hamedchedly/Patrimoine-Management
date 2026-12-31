/** Lectures communes à la page Patrimoine et aux fiches de lieu, une seule fois pour toutes. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import type { LotItem } from "@/lib/adresses";
import { exerciceCourant } from "@/lib/dates";
import { getVillesGeo } from "@/lib/geo/functions";
import { getCcParTranche, getPatrimoine } from "@/lib/isis/functions";
import type { Lieu } from "@/lib/patrimoine.arbre";
import { lignesAnalyse } from "@/lib/pilotage/analyse";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";
import { getReperesTravaux } from "@/lib/travaux/indicateurs.functions";

export function usePatrimoine() {
  const fetchReperes = useServerFn(getReperesTravaux);
  const { data: reperesData } = useQuery({
    queryKey: ["reperes-travaux"],
    queryFn: () => fetchReperes(),
    staleTime: 1000 * 60 * 5,
  });
  // V8.16w : chargé de clientèle courant par tranche.
  const fetchCc = useServerFn(getCcParTranche);
  const { data: ccData } = useQuery({
    queryKey: ["patrimoine-cc"],
    queryFn: () => fetchCc(),
    staleTime: 1000 * 60 * 5,
  });
  const ccParTranche = useMemo(
    () => (ccData ?? {}) as Record<string, { sousSecteur: string | null; cc: string | null }>,
    [ccData],
  );
  // Tout le patrimoine en une lecture, partagée avec l'accueil : on passe d'un lieu à l'autre
  // sans attendre.
  const fetchPatrimoine = useServerFn(getPatrimoine);
  const patrimoine = useQuery({
    queryKey: ["patrimoine"],
    queryFn: () => fetchPatrimoine(),
    staleTime: 1000 * 60,
  });
  const lots = useMemo(() => (patrimoine.data?.lots ?? []) as LotItem[], [patrimoine.data]);
  // Budget et commandes : mêmes données et mêmes calculs que Budgets et la vue d'ensemble.
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
  });
  const fetchVillesGeo = useServerFn(getVillesGeo);
  const villesGeo = useQuery({
    queryKey: ["villes-geo"],
    queryFn: () => fetchVillesGeo(),
    staleTime: 1000 * 60 * 30,
  });
  const lignes = useMemo(
    () =>
      budget.data && !villesGeo.isLoading ? lignesAnalyse(budget.data, villesGeo.data) : undefined,
    [budget.data, villesGeo.data, villesGeo.isLoading],
  );
  const infosTranche = (lieu: Lieu) => {
    if (!lieu.tranche) return undefined;
    const infos = patrimoine.data?.tranches.find((t) => t.code === lieu.tranche);
    const cc = ccParTranche[lieu.tranche];
    return {
      libelle: infos?.libelle ?? null,
      copro: infos?.copro_numero ?? null,
      sousSecteur: cc?.sousSecteur ?? infos?.sous_secteur ?? null,
      cc: cc?.cc ?? null,
    };
  };
  return {
    reperes: reperesData?.reperes,
    exercice: reperesData?.exercice ?? exerciceCourant(),
    ccParTranche,
    patrimoine,
    lots,
    lignes,
    erreurLignes: budget.error,
    infosTranche,
  };
}
