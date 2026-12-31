/** Notifications de la barre du haut : les mêmes compteurs que « À faire cette semaine ». */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";

import RelancesDialog from "@/components/pilotage/RelancesDialog";
import { useSemaine } from "@/components/pilotage/useSemaine";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function Cloche() {
  const [ouvert, setOuvert] = useState(false);
  const [relancer, setRelancer] = useState(false);
  const queryClient = useQueryClient();
  const { exercice, ops, registre, preparation, semaine, relances, nbRelances } = useSemaine();
  const pret = !!(ops.data && registre.data && exercice);
  const notes = pret
    ? [
        // Sans destination : ouvre les relances prêtes à envoyer, sur la page en cours.
        { texte: "Devis à relancer", nombre: nbRelances, search: null },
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
    <>
      <RelancesDialog
        relances={relances}
        ouvert={relancer}
        onFermer={() => setRelancer(false)}
        onEnregistre={async () => {
          await queryClient.invalidateQueries({ queryKey: ["psp-suivi-operations"] });
        }}
      />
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
            notes.map((n) => {
              const classe =
                "flex w-full cursor-pointer justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted";
              const contenu = (
                <>
                  <span>{n.texte}</span>
                  <span className="tabnum font-semibold">{n.nombre}</span>
                </>
              );
              return n.search ? (
                <Link
                  key={n.texte}
                  to="/operations"
                  search={{ exercice, ...n.search } as never}
                  onClick={() => setOuvert(false)}
                  className={classe}
                >
                  {contenu}
                </Link>
              ) : (
                <button
                  key={n.texte}
                  type="button"
                  onClick={() => {
                    setOuvert(false);
                    setRelancer(true);
                  }}
                  className={classe}
                >
                  {contenu}
                </button>
              );
            })
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
