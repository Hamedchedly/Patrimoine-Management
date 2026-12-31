/** Barre de filtres d'Opérations : recherche, critères cumulables et rappel de ce qui filtre. */
import { SlidersHorizontal, X } from "lucide-react";
import type { ReactNode } from "react";

import { ChampRecherche } from "@/components/commun/ChampRecherche";
import type { RechercheOperations } from "@/components/operations/OperationsPage";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SANS_CC, type ChoixFiltres } from "@/lib/kanban/filtres";
import { GROUPES_KANBAN } from "@/lib/kanban/view";
import { PASTILLES } from "@/lib/pilotage/pastille";
import type { Suggestion } from "@/lib/pilotage/suggestions";

const TOUS = "__tous__";
type Cle = "cc" | "ville" | "corps" | "entreprise";
const LIBELLES: Record<Cle, { label: string; tous: string }> = {
  cc: { label: "Chargé de clientèle", tous: "Tous les chargés" },
  ville: { label: "Ville", tous: "Toutes les villes" },
  corps: { label: "Corps d'état", tous: "Tous les corps d'état" },
  entreprise: { label: "Entreprise", tous: "Toutes les entreprises" },
};

export const SANS_FILTRE = {
  q: undefined,
  cc: undefined,
  ville: undefined,
  corps: undefined,
  entreprise: undefined,
  etat: undefined,
  suivi: undefined,
} satisfies RechercheOperations;

export default function FiltresOperations({
  q,
  surQ,
  recherche,
  surRecherche,
  choix,
  propositions,
  visible,
  criteres,
  parEtat,
  surEffacer,
  avant,
  children,
}: {
  q: string;
  surQ: (q: string) => void;
  recherche: RechercheOperations;
  surRecherche: (patch: RechercheOperations) => void;
  choix: ChoixFiltres;
  propositions: Suggestion[];
  /** Faux pour une vue sans recherche (devis reçus). */
  visible: boolean;
  /** Faux pour une vue où seule la recherche s'applique. */
  criteres: boolean;
  /** L'état ne filtre que le tableau : ailleurs, il n'est pas rappelé. */
  parEtat: boolean;
  surEffacer: () => void;
  avant?: ReactNode;
  children?: ReactNode;
}) {
  const liste = (cle: Cle, className?: string) => (
    <Select
      value={recherche[cle] ?? TOUS}
      onValueChange={(v) => surRecherche({ [cle]: v === TOUS ? undefined : v })}
    >
      <SelectTrigger className={className} aria-label={LIBELLES[cle].label}>
        {/* Libellé explicite : la liste n'est pas vide avant la fin du chargement. */}
        <SelectValue>
          {recherche[cle] === SANS_CC ? "Sans chargé" : (recherche[cle] ?? LIBELLES[cle].tous)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={TOUS}>{LIBELLES[cle].tous}</SelectItem>
        {/* Un filtre venu d'un autre exercice reste visible, donc effaçable. */}
        {[...new Set([...choix[cle], ...(recherche[cle] ? [recherche[cle]] : [])])]
          .filter((c) => c !== SANS_CC)
          .map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        {cle === "cc" ? <SelectItem value={SANS_CC}>Sans chargé</SelectItem> : null}
      </SelectContent>
    </Select>
  );
  const plus = (["ville", "corps", "entreprise"] as const).filter((c) => recherche[c]).length;
  const actifs: Array<{ cle: keyof RechercheOperations; texte: string }> = criteres
    ? [
        ...(["cc", "ville", "corps", "entreprise"] as const).flatMap((cle) => {
          const v = recherche[cle];
          return v ? [{ cle, texte: v === SANS_CC ? "Sans chargé" : v }] : [];
        }),
        ...GROUPES_KANBAN.filter((g) => parEtat && g.code === recherche.etat).map((g) => ({
          cle: "etat" as const,
          texte: g.label,
        })),
        ...PASTILLES.filter((p) => p.code === recherche.suivi).map((p) => ({
          cle: "suivi" as const,
          texte: p.label,
        })),
      ]
    : [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {avant}
        {visible ? (
          <ChampRecherche
            className="min-w-52 flex-1 sm:max-w-sm"
            label="Filtrer les opérations"
            placeholder="Filtrer : tranche, adresse, travaux, entreprise…"
            valeur={q}
            surChange={surQ}
            propositions={propositions}
          />
        ) : null}
        {criteres ? (
          <>
            {liste("cc", "w-44")}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">
                  <SlidersHorizontal className="size-4" /> Plus de filtres
                  {plus ? <span className="tabnum text-primary">({plus})</span> : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 space-y-3">
                {(["ville", "corps", "entreprise"] as const).map((cle) => (
                  <div key={cle} className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {LIBELLES[cle].label}
                    </p>
                    {liste(cle, "w-full")}
                  </div>
                ))}
              </PopoverContent>
            </Popover>
          </>
        ) : null}
        {children}
      </div>
      {actifs.length ? (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtres actifs"
        >
          {actifs.map((a) => (
            <button
              key={a.cle}
              type="button"
              aria-label={`Retirer le filtre ${a.texte}`}
              onClick={() => surRecherche({ [a.cle]: undefined })}
              className="inline-flex h-6 max-w-60 cursor-pointer items-center gap-1 rounded-md bg-primary/10 px-2 text-xs font-medium text-primary hover:bg-primary/15"
            >
              <span className="truncate">{a.texte}</span>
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
      ) : null}
    </div>
  );
}
