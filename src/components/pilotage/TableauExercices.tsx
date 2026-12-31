import { money0 } from "@/lib/formats";
import type { Exercice } from "@/lib/pilotage/analyse";
import { cn } from "@/lib/utils";

/** Les mêmes chiffres en tableau ; une ligne choisit l'exercice. */
export default function TableauExercices({
  exercices,
  choisie,
  surAnnee,
  className,
}: {
  exercices: Exercice[];
  choisie: number;
  surAnnee: (annee: number) => void;
  className?: string;
}) {
  return (
    <section
      aria-label="Exercices"
      className={cn("overflow-hidden rounded-lg border bg-card", className)}
    >
      <h3 className="px-4 pb-3 pt-4 text-sm font-semibold">Prévu, engagé, payé</h3>
      <div className="overflow-x-auto border-t">
        <table className="tableau [&_:is(td,th)]:px-1.5 [&_:is(td,th):first-child]:pl-4 [&_:is(td,th):last-child]:pr-4">
          <thead>
            <tr>
              <th>Exercice</th>
              <th className="text-right">Prévu</th>
              <th className="text-right">Engagé</th>
              <th className="text-right">Écart</th>
              <th className="text-right">Payé</th>
            </tr>
          </thead>
          <tbody>
            {[...exercices].reverse().map((e) => {
              const ecart = e.budget - e.engage;
              const sansBudget = e.budget <= 0;
              return (
                <tr key={e.annee} aria-selected={e.annee === choisie}>
                  <td>
                    <button
                      type="button"
                      onClick={() => surAnnee(e.annee)}
                      className="tabnum cursor-pointer font-medium hover:underline"
                    >
                      {e.annee}
                    </button>
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">
                    {sansBudget ? "À définir" : money0(e.budget)}
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">{money0(e.engage)}</td>
                  <td
                    className={cn(
                      "tabnum whitespace-nowrap text-right",
                      !sansBudget && ecart < 0 && "font-medium text-destructive",
                    )}
                  >
                    {sansBudget ? "–" : ecart < 0 ? `− ${money0(-ecart)}` : money0(ecart)}
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">{money0(e.paye)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Écart : ce qu'il reste à engager, ou le dépassement en rouge.
      </p>
    </section>
  );
}
