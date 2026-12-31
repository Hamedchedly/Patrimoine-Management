/** Travaux datés du mois, du trimestre ou des trois mois à venir, sur une frise. */
import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { Segments } from "@/components/commun/Segments";
import Panneau, { LIEN_PANNEAU } from "@/components/pilotage/Panneau";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { estEcartee } from "@/lib/kanban/lignes";
import { datesDe, PASTILLES } from "@/lib/pilotage/pastille";
import { placerSurPeriode } from "@/lib/pilotage/planning";
import { cn } from "@/lib/utils";

const jour = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const JOUR = 86_400_000;
type Periode = "mois" | "trimestre" | "avenir";

/** Repères de la frise : les semaines d'un mois, ou les mois d'un trimestre. */
function graduations(t0: number, t1: number, parMois: boolean) {
  const reperes: Array<{ gauche: number; label: string }> = [];
  for (let t = t0; t < t1; t += JOUR) {
    const d = new Date(t);
    if (parMois ? d.getUTCDate() !== 1 : (d.getUTCDate() - 1) % 7 !== 0) continue;
    reperes.push({
      gauche: ((t - t0) / (t1 - t0)) * 100,
      label: d.toLocaleDateString("fr-FR", {
        ...(parMois ? {} : { day: "numeric" }),
        month: "short",
        timeZone: "UTC",
      }),
    });
  }
  return reperes;
}

export default function PlanningPeriode({ annee }: { annee: number | undefined }) {
  const { exercice, toutes, planningParOp, pastilles } = useLignesOperations(annee);
  const [choisie, setChoisie] = useState<Periode | null>(null);
  const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
  const [a, m] = aujourdhui.split("-").map(Number) as [number, number];
  const bornes = (p: Periode) => {
    const premier = p === "trimestre" ? m - ((m - 1) % 3) : p === "avenir" ? m + 1 : m;
    return {
      t0: Date.UTC(a, premier - 1, 1),
      t1: Date.UTC(a, premier - 1 + (p === "mois" ? 1 : 3), 1),
    };
  };
  const datesEntre = (t0: number, t1: number) =>
    toutes
      .flatMap((l) => {
        const dates = estEcartee(l) ? null : datesDe(l, planningParOp.get(l.key));
        return dates &&
          dates.debut.slice(0, 10) <= iso(t1 - JOUR) &&
          dates.fin.slice(0, 10) >= iso(t0)
          ? [{ l, dates }]
          : [];
      })
      .sort((x, y) => x.dates.debut.localeCompare(y.dates.debut));
  // Sans choix de votre part : ce mois, ou la suite s'il n'y a rien ce mois-ci.
  const duMois = datesEntre(bornes("mois").t0, bornes("mois").t1);
  const periode = choisie ?? (duMois.length ? "mois" : "avenir");
  const { t0, t1 } = bornes(periode);
  const travaux = datesEntre(t0, t1);
  const reperes = graduations(t0, t1, periode !== "mois");
  const maintenant = ((Date.parse(`${aujourdhui}T00:00:00Z`) + JOUR / 2 - t0) / (t1 - t0)) * 100;
  const visible = maintenant >= 0 && maintenant <= 100;
  const couleurs = PASTILLES.filter((p) =>
    travaux.some(({ l }) => pastilles.get(l.key)?.couleur === p.code),
  );

  return (
    <Panneau
      titre="Planning des travaux"
      compte={travaux.length}
      action={
        <div className="flex flex-wrap items-center gap-3">
          <Segments
            label="Période"
            valeur={periode}
            surChange={(v) => setChoisie(v)}
            options={[
              { valeur: "mois", label: "Ce mois" },
              { valeur: "trimestre", label: "Ce trimestre" },
              { valeur: "avenir", label: "3 mois à venir" },
            ]}
          />
          <Link
            to="/operations"
            search={{ exercice: exercice ?? undefined, vue: "planning" }}
            className={LIEN_PANNEAU}
          >
            Ouvrir le planning
          </Link>
        </div>
      }
    >
      {travaux.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          Aucun travaux daté sur cette période.
        </p>
      ) : (
        <div className="max-h-[26rem] min-h-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 hidden border-b bg-card sm:flex" aria-hidden>
            <span className="w-2/5 shrink-0" />
            <span className="relative mr-4 h-7 flex-1">
              {reperes.map((r) => (
                <span
                  key={r.gauche}
                  className="absolute top-1.5 whitespace-nowrap text-xs text-muted-foreground"
                  style={{ left: `${r.gauche}%` }}
                >
                  {r.label}
                </span>
              ))}
            </span>
          </div>
          <ul className="divide-y">
            {travaux.map(({ l, dates }) => {
              const place = placerSurPeriode(t0, t1, dates.debut, dates.fin);
              const style = PASTILLES.find((p) => p.code === pastilles.get(l.key)?.couleur);
              const quand = `${jour(dates.debut)} au ${jour(dates.fin)}`;
              return (
                <li key={l.key}>
                  <Link
                    to="/operations"
                    search={{
                      exercice: exercice ?? undefined,
                      ...(l.kind === "op" ? { op: l.key } : { q: l.numero ?? l.tranche }),
                    }}
                    title={`${quand}${style ? `, ${style.label.toLowerCase()}` : ""}`}
                    className="flex min-h-10 flex-wrap items-center hover:bg-muted sm:flex-nowrap"
                  >
                    <span className="min-w-0 basis-full truncate px-4 pt-1.5 text-sm sm:basis-2/5 sm:py-1.5">
                      <span className="tabnum text-muted-foreground">{l.tranche}</span>{" "}
                      {l.nature ?? "Sans description"}
                      <span className="tabnum block text-xs text-muted-foreground sm:sr-only">
                        {quand}
                      </span>
                    </span>
                    <span className="relative mx-4 h-6 flex-1 sm:ml-0" aria-hidden>
                      {reperes.map((r) => (
                        <span
                          key={r.gauche}
                          className="absolute -inset-y-2 w-px bg-border"
                          style={{ left: `${r.gauche}%` }}
                        />
                      ))}
                      {place ? (
                        <span
                          className={cn("absolute inset-y-1.5 rounded-sm", style?.classe)}
                          style={{
                            left: `${place.gauche}%`,
                            width: `${Math.max(place.large, 1)}%`,
                          }}
                        />
                      ) : null}
                      {visible ? (
                        <span
                          className="absolute -inset-y-2 w-px bg-destructive"
                          style={{ left: `${maintenant}%` }}
                        />
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {couleurs.length ? (
        <p className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2 text-xs text-muted-foreground">
          {couleurs.map((c) => (
            <span key={c.code} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-[2px]", c.classe)} aria-hidden /> {c.label}
            </span>
          ))}
          {visible ? (
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-px bg-destructive" aria-hidden /> Aujourd'hui
            </span>
          ) : null}
        </p>
      ) : null}
    </Panneau>
  );
}
