/** Légende des pastilles, avec leur nombre : un clic ne garde que cette couleur. */
import type { LigneOperation } from "@/lib/kanban/lignes";
import { PASTILLES, type CouleurPastille, type Pastille } from "@/lib/pilotage/pastille";
import { cn } from "@/lib/utils";

export default function FiltrePastilles({
  lignes,
  pastilles,
  choisie,
  surChoix,
}: {
  lignes: LigneOperation[];
  pastilles: Map<string, Pastille>;
  choisie: CouleurPastille | null;
  surChoix: (couleur: CouleurPastille | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par pastille">
      {PASTILLES.map((p) => (
        <button
          key={p.code}
          type="button"
          aria-pressed={choisie === p.code}
          onClick={() => surChoix(choisie === p.code ? null : p.code)}
          className={cn(
            "flex cursor-pointer items-center gap-2 rounded-full border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary",
            choisie === p.code && "border-primary ring-1 ring-primary",
          )}
        >
          <span className={cn("size-2.5 rounded-full", p.classe)} aria-hidden />
          {p.label}
          <span className="tabnum font-semibold">
            {lignes.filter((l) => pastilles.get(l.key)?.couleur === p.code).length}
          </span>
        </button>
      ))}
    </div>
  );
}
