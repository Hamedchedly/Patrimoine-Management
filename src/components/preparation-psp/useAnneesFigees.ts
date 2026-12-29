import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getPspBrouillon } from "@/lib/psp/prep.supabase.functions";

const AUCUNE: ReadonlySet<number> = new Set();

/** Années verrouillées du brouillon : leurs montants s'affichent mais ne se saisissent plus. */
export function useAnneesFigees(): ReadonlySet<number> {
  const fn = useServerFn(getPspBrouillon);
  const { data } = useQuery({
    queryKey: ["psp-brouillon-supabase"],
    queryFn: () => fn(),
    staleTime: 1000 * 30,
    retry: 1,
    select: selectionner,
  });
  return data ?? AUCUNE;
}

const selectionner = (d: {
  programmation: { annees_figees?: number[] | null } | null;
}): ReadonlySet<number> => new Set(d.programmation?.annees_figees ?? []);
