/** Travaux datés du mois ou du trimestre en cours. */
import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { Segments } from "@/components/commun/Segments";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { estEcartee } from "@/lib/kanban/lignes";
import { datesDe } from "@/lib/pilotage/pastille";

const jour = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

export default function PlanningPeriode({ annee }: { annee: number | undefined }) {
  const { exercice, toutes, planningParOp } = useLignesOperations(annee);
  const [periode, setPeriode] = useState<"mois" | "trimestre">("mois");
  const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
  const [a, m] = aujourdhui.split("-").map(Number) as [number, number];
  const premier = periode === "mois" ? m : m - ((m - 1) % 3);
  const dernier = periode === "mois" ? m : premier + 2;
  const debut = `${a}-${String(premier).padStart(2, "0")}-01`;
  const fin = `${a}-${String(dernier).padStart(2, "0")}-31`;
  const travaux = toutes
    .flatMap((l) => {
      const dates = estEcartee(l) ? null : datesDe(l, planningParOp.get(l.key));
      return dates && dates.debut.slice(0, 10) <= fin && dates.fin.slice(0, 10) >= debut
        ? [{ l, dates }]
        : [];
    })
    .sort((x, y) => x.dates.debut.localeCompare(y.dates.debut));

  return (
    <article className="rounded-xl border bg-card p-4">
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Planning des travaux ({travaux.length})</h2>
        <Segments
          label="Période"
          valeur={periode}
          surChange={(v) => setPeriode(v as "mois" | "trimestre")}
          options={[
            { valeur: "mois", label: "Ce mois" },
            { valeur: "trimestre", label: "Ce trimestre" },
          ]}
        />
      </header>
      {travaux.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun travaux daté sur cette période.</p>
      ) : (
        <ul className="max-h-72 divide-y overflow-auto">
          {travaux.map(({ l, dates }) => (
            <li key={l.key} className="flex gap-3 py-1.5 text-sm">
              <span className="tabnum w-44 shrink-0 text-muted-foreground">
                {jour(dates.debut)} au {jour(dates.fin)}
              </span>
              <Link
                to="/operations"
                search={{
                  exercice: exercice ?? undefined,
                  ...(l.kind === "op" ? { op: l.key } : {}),
                }}
                className="min-w-0 flex-1 truncate hover:underline"
              >
                {l.tranche} · {l.nature ?? "Sans description"}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/operations"
        search={{ exercice: exercice ?? undefined, vue: "planning" }}
        className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
      >
        Ouvrir le planning
      </Link>
    </article>
  );
}
