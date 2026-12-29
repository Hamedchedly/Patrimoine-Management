/** Notifications de la barre du haut : les mêmes compteurs que « À faire cette semaine ». */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { useSemaine } from "@/components/pilotage/useSemaine";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function Cloche() {
  const [ouvert, setOuvert] = useState(false);
  const { exercice, ops, registre, preparation, semaine, nbRelances } = useSemaine();
  const pret = !!(ops.data && registre.data && exercice);
  const notes = pret
    ? [
        { texte: "Devis à relancer", nombre: nbRelances, search: {} },
        {
          texte: "Devis reçus à enregistrer",
          nombre: preparation.data?.devisRecus.length ?? 0,
          search: { vue: "devis-recus" as const },
        },
        {
          texte: "Points urgents avant travaux",
          nombre: semaine.urgences.length,
          search: { vue: "preparer" as const },
        },
        {
          texte: "Commandes à passer sur ISIS",
          nombre: semaine.commandesAPasser.length,
          search: {},
        },
        {
          texte: "Travaux en retard",
          nombre: semaine.retards.length,
          search: { vue: "planning" as const },
        },
      ].filter((n) => n.nombre > 0)
    : [];
  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative shrink-0 cursor-pointer rounded-md p-2 hover:bg-muted"
        >
          <Bell className="size-5" aria-hidden />
          {notes.length > 0 ? (
            <span
              aria-hidden
              className="tabnum absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-warning px-1 text-[10px] font-semibold text-warning-foreground"
            >
              {notes.length}
            </span>
          ) : null}
          <span className="sr-only">Notifications ({notes.length})</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-1">
        {!pret ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">Lecture en cours…</p>
        ) : notes.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">Rien à signaler.</p>
        ) : (
          notes.map((n) => (
            <Link
              key={n.texte}
              to={n.texte === "Devis à relancer" ? "/" : "/operations"}
              search={(n.texte === "Devis à relancer" ? {} : { exercice, ...n.search }) as never}
              onClick={() => setOuvert(false)}
              className="flex justify-between gap-3 rounded-md px-3 py-2 text-sm hover:bg-muted"
            >
              <span>{n.texte}</span>
              <span className="tabnum font-semibold">{n.nombre}</span>
            </Link>
          ))
        )}
      </PopoverContent>
    </Popover>
  );
}
