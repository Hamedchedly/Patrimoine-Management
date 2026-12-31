/** Par entreprise : commandes à solder et factures en cours. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { ficheFournisseur } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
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
      className="overflow-hidden rounded-lg border bg-card"
    >
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Suivi par entreprise</h2>
      <div className="tableau-cadre">
        <table className="tableau min-w-[720px]">
          <thead>
            <tr>
              <th>Entreprise</th>
              {[
                "Commandes à solder",
                "Reste à facturer",
                "Factures à viser",
                "En attente",
                "Échues",
              ].map((t) => (
                <th key={t} className="text-right">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {liste.map((e) => (
              <tr key={e.entreprise}>
                <td>
                  <LienFiche
                    fiche={ficheFournisseur(e.entreprise)}
                    className="font-medium text-primary hover:underline"
                  >
                    {e.entreprise}
                  </LienFiche>
                </td>
                <td className="tabnum text-right">{e.commandes}</td>
                <td className="tabnum text-right">{money0(e.reste)}</td>
                <td className="tabnum text-right">{e.aViser}</td>
                <td className="tabnum text-right">{e.enAttente}</td>
                <td
                  className={`tabnum text-right ${e.echues ? "font-semibold text-destructive" : ""}`}
                >
                  {e.echues ? `${e.echues} · ${money0(e.montantEchu)}` : "0"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
