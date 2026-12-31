/** Filtres actifs, chacun retiré d'un clic. Rien ne s'affiche sans filtre. */
import { X } from "lucide-react";

export type FiltreActif = { cle: string; texte: string; retirer: () => void };

export function PucesFiltres({
  filtres,
  surEffacer,
}: {
  filtres: FiltreActif[];
  surEffacer: () => void;
}) {
  if (filtres.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtres actifs">
      {filtres.map((f) => (
        <button
          key={f.cle}
          type="button"
          aria-label={`Retirer le filtre ${f.texte}`}
          onClick={f.retirer}
          className="inline-flex h-6 max-w-60 cursor-pointer items-center gap-1 rounded-md bg-primary/10 px-2 text-xs font-medium text-primary hover:bg-primary/15"
        >
          <span className="truncate">{f.texte}</span>
          <X className="size-3 shrink-0" aria-hidden />
        </button>
      ))}
      <button
        type="button"
        onClick={surEffacer}
        className="cursor-pointer px-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
      >
        Tout effacer
      </button>
    </div>
  );
}
