/** Exercice affiché, choisi une seule fois dans la barre du haut. L'adresse de la page fait foi. */
import { skipToken, useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exerciceCourant, exerciceParDefaut } from "@/lib/dates";
import { anneesKanban } from "@/lib/kanban/view";
import { rechercheExercice, ROUTES } from "@/lib/navigation";
import type { SuiviOperationVue } from "@/lib/psp/suivi.foundation";
import type { EtatSite } from "@/lib/site.functions";

const PLAGE = "plage";

export default function ChoixExercice({ etat }: { etat: EtatSite | undefined }) {
  const { chemin, recherche } = useRouterState({
    select: (r) => ({
      chemin: r.location.pathname,
      recherche: r.location.search as { exercice?: number; de?: number; a?: number },
    }),
  });
  const naviguer = useNavigate();
  const budget = chemin === ROUTES.dashboard;
  // Budgets ouvre l'année en cours ; les autres pages, le dernier exercice utile.
  const defaut = budget ? exerciceCourant() : exerciceParDefaut(etat);
  const de = budget ? (recherche.de ?? defaut) : (recherche.exercice ?? defaut);
  const a = budget ? (recherche.a ?? defaut) : de;

  // Années déjà lues par les pages : aucune lecture de plus ici.
  const { data: suivi } = useQuery<{ operations?: SuiviOperationVue[] }>({
    queryKey: ["psp-suivi-operations"],
    queryFn: skipToken,
  });
  const { data: registre } = useQuery<{ anneesDisponibles?: number[] }>({
    queryKey: ["psp-suivi-annuel", de],
    queryFn: skipToken,
  });

  if (!rechercheExercice(chemin, de)) return null;
  const annees = [
    ...new Set([
      ...anneesKanban(suivi?.operations ?? []),
      ...(registre?.anneesDisponibles ?? []),
      ...(etat?.exercice ? [etat.exercice] : []),
      de,
      a,
    ]),
  ].sort((x, y) => y - x);

  return (
    <Select
      value={de === a ? String(de) : PLAGE}
      onValueChange={(v) =>
        void naviguer({
          to: chemin,
          search: (s: object) => ({ ...s, ...rechercheExercice(chemin, Number(v)) }),
          replace: true,
        } as never)
      }
    >
      <SelectTrigger className="h-8 w-auto shrink-0 gap-2 px-2.5" aria-label="Exercice">
        <SelectValue>
          {de === a ? (
            <>
              <span className="hidden sm:inline">Exercice </span>
              {de}
            </>
          ) : (
            `${de} à ${a}`
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {de !== a ? (
          <SelectItem value={PLAGE} disabled>
            {de} à {a}
          </SelectItem>
        ) : null}
        {annees.map((x) => (
          <SelectItem key={x} value={String(x)}>
            <span className="hidden sm:inline">Exercice </span>
            {x}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
