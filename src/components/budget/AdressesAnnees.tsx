/** Adresses et année par année : plus la case est foncée, plus on y a engagé. */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import { repartir, type LigneBudget } from "@/lib/travaux/repartition";
import { totaliser } from "@/lib/travaux/suivi.stats";

export default function AdressesAnnees({
  lignes,
  surOuvrir,
}: {
  lignes: LigneBudget[];
  surOuvrir: (adresse: string) => void;
}) {
  const [limite, setLimite] = useState(10);
  const groupes = repartir(lignes, "adresse").filter((g) => g.cle);
  const annees = [...new Set(lignes.flatMap((l) => (l.annee ? [l.annee] : [])))].sort();
  const liste = groupes.map((g) => ({
    ...g,
    parAnnee: new Map(
      annees.flatMap((a) => {
        const siennes = g.lignes.filter((l) => l.annee === a);
        return siennes.length ? [[a, totaliser(siennes).engage] as const] : [];
      }),
    ),
  }));
  const max = Math.max(1, ...liste.flatMap((g) => [...g.parAnnee.values()]));
  if (liste.length === 0) return null;
  return (
    <section aria-label="Par adresse" className="overflow-x-auto rounded-xl border bg-card">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">
        Par adresse, engagé année par année
      </h2>
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="px-4 py-2 text-left font-medium">Adresse</th>
            {annees.map((a) => (
              <th key={a} className="px-2 py-2 text-right font-medium">
                {a}
              </th>
            ))}
            <th className="px-2 py-2 text-right font-medium">Lignes</th>
            <th className="px-4 py-2 text-right font-medium">Engagé</th>
          </tr>
        </thead>
        <tbody>
          {liste.slice(0, limite).map((g) => (
            <tr key={g.cle} className="border-b last:border-b-0 hover:bg-muted/50">
              <td className="px-4 py-1.5">
                <button
                  type="button"
                  className="cursor-pointer text-left hover:underline"
                  onClick={() => surOuvrir(g.cle)}
                >
                  {g.label}
                  <span className="block text-xs text-muted-foreground">
                    {g.lignes[0]?.axes.ville}
                  </span>
                </button>
              </td>
              {annees.map((a) => {
                const v = g.parAnnee.get(a);
                const force = v && v > 0 ? 8 + (v / max) * 42 : 0;
                return (
                  <td
                    key={a}
                    className="tabnum px-2 py-1.5 text-right text-xs"
                    style={
                      force
                        ? {
                            backgroundColor: `color-mix(in srgb, var(--primary) ${force}%, transparent)`,
                          }
                        : undefined
                    }
                  >
                    {v === undefined ? "" : money0(v)}
                  </td>
                );
              })}
              <td className="tabnum px-2 py-1.5 text-right">{g.lignes.length}</td>
              <td className="tabnum px-4 py-1.5 text-right font-medium">{money0(g.engage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {liste.length > limite ? (
        <Button variant="ghost" className="w-full" onClick={() => setLimite((n) => n + 40)}>
          Afficher la suite ({liste.length - limite})
        </Button>
      ) : null}
    </section>
  );
}
