/** Ce qui attend une action : lu à l'identique par l'accueil et la cloche. */
import { useMemo } from "react";

import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { relancesParEntreprise } from "@/lib/pilotage/relances";
import { aFaire } from "@/lib/pilotage/semaine";

export function useSemaine(choix?: number) {
  const donnees = useLignesOperations(choix);
  const { operations, toutes, planningParOp, alertes } = donnees;

  const relances = useMemo(() => relancesParEntreprise(operations, new Date()), [operations]);
  const semaine = useMemo(() => {
    const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
    const finImport = new Map(operations.map((o) => [o.identite.id, o.execution.date_fin]));
    return aFaire(
      toutes,
      alertes,
      (cle) => planningParOp.get(cle)?.fin_prevue ?? finImport.get(cle) ?? null,
      aujourdhui,
    );
  }, [toutes, alertes, planningParOp, operations]);

  return {
    ...donnees,
    relances,
    semaine,
    nbRelances: relances.reduce((n, r) => n + r.demandes.length, 0),
  };
}
