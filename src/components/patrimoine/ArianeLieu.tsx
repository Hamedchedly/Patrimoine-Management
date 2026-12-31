/** Emplacement d'un lieu dans le secteur ; chaque étape remonte d'un niveau. */
import { ChevronRight } from "lucide-react";

import { entreeDe } from "@/lib/adresses";
import type { Lieu } from "@/lib/patrimoine.arbre";

export default function ArianeLieu({ lieu, aller }: { lieu: Lieu; aller: (l: Lieu) => void }) {
  const { ville, tranche, rue } = lieu;
  const etapes: { libelle: string; lieu: Lieu }[] = [
    { libelle: "Tout le secteur", lieu: {} },
    ...(ville ? [{ libelle: ville, lieu: { ville } }] : []),
    ...(tranche ? [{ libelle: `Tranche ${tranche}`, lieu: { ville, tranche } }] : []),
    ...(rue ? [{ libelle: entreeDe(rue), lieu }] : []),
  ];
  if (etapes.length < 2) return null;
  return (
    <nav
      aria-label="Emplacement"
      className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
    >
      {etapes.map((e, i) => (
        <span key={e.libelle} className="flex items-center gap-1">
          {i ? <ChevronRight className="size-3" aria-hidden /> : null}
          {i === etapes.length - 1 ? (
            <span aria-current="location">{e.libelle}</span>
          ) : (
            <button
              type="button"
              onClick={() => aller(e.lieu)}
              className="cursor-pointer hover:text-primary hover:underline"
            >
              {e.libelle}
            </button>
          )}
        </span>
      ))}
    </nav>
  );
}
