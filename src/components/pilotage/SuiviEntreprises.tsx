/** Par entreprise : commandes à solder et factures en cours. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import type { FactureSuivie } from "@/lib/factures/functions";
import { money0 } from "@/lib/formats";
import { lignesAnalyse } from "@/lib/pilotage/analyse";
import { suiviEntreprises } from "@/lib/pilotage/entreprises";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";

export default function SuiviEntreprises({
  factures,
  aujourdhui,
}: {
  factures: FactureSuivie[];
  aujourdhui: string;
}) {
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
  });
  const liste = useMemo(
    () => suiviEntreprises(lignesAnalyse(budget.data), factures, aujourdhui),
    [budget.data, factures, aujourdhui],
  );
  if (liste.length === 0) return null;
  return (
    <section
      aria-label="Suivi par entreprise"
      className="overflow-x-auto rounded-xl border bg-card"
    >
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Suivi par entreprise</h2>
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Entreprise</th>
            {[
              "Commandes à solder",
              "Reste à facturer",
              "Factures à viser",
              "En attente",
              "Échues",
            ].map((t) => (
              <th key={t} className="px-3 py-2 text-right font-medium">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {liste.map((e) => (
            <tr key={e.entreprise} className="border-b last:border-0">
              <td className="px-3 py-1.5">{e.entreprise}</td>
              <td className="tabnum px-3 py-1.5 text-right">{e.commandes}</td>
              <td className="tabnum px-3 py-1.5 text-right">{money0(e.reste)}</td>
              <td className="tabnum px-3 py-1.5 text-right">{e.aViser}</td>
              <td className="tabnum px-3 py-1.5 text-right">{e.enAttente}</td>
              <td
                className={`tabnum px-3 py-1.5 text-right ${e.echues ? "font-semibold text-destructive" : ""}`}
              >
                {e.echues ? `${e.echues} · ${money0(e.montantEchu)}` : "0"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
