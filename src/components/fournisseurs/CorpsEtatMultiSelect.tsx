/** Choix de plusieurs corps d'état, avec recherche ; les choix s'affichent en puces sous les filtres. */
import { useEffect, useMemo, useRef, useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { premierePropositionCorpsEtat } from "@/lib/fournisseurs";

export default function CorpsEtatMultiSelect({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Recherche sur le libellé complet (le code est conservé en préfixe : « (j) Couvertures »).
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
    return [...list].sort((a, b) => a.localeCompare(b));
  }, [options, search]);

  const toggle = (c: string) =>
    onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c]);
  const tout = () => onChange(options.length ? [...options] : []);
  const effacer = () => onChange([]);

  // ENTER → sélectionne la première proposition PERTINENTE non déjà cochée
  // (jamais de doublon, jamais de suppression des sélections existantes).
  const onEnter = () => {
    const ajout = premierePropositionCorpsEtat(search, options, selected);
    if (ajout) onChange([...selected, ajout]);
    setSearch("");
    setOpen(false);
  };

  // Fermeture au clic extérieur.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const premiere = premierePropositionCorpsEtat(search, options, selected);

  return (
    <div ref={containerRef} className="relative w-52">
      <div className="flex h-9 items-center gap-1 rounded-md border bg-card px-2 focus-within:ring-1 focus-within:ring-ring">
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onEnter();
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder={
            selected.length === 0
              ? "Corps d'état"
              : `${selected.length} corps d'état choisi${selected.length > 1 ? "s" : ""}`
          }
          className="min-w-0 flex-1 border-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          aria-label="Rechercher un corps d'état"
        />
      </div>
      {open ? (
        <div className="absolute z-50 mt-1 w-72 rounded-lg border bg-popover p-2">
          <div className="flex justify-between px-1 pb-1 text-xs font-semibold">
            <button className="text-primary hover:underline" onClick={tout}>
              Tout sélectionner
            </button>
            <button className="text-destructive hover:underline" onClick={effacer}>
              Effacer
            </button>
          </div>
          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="py-2 text-center text-xs text-muted-foreground">Aucun corps d'état.</p>
            ) : (
              filtered.map((c) => (
                <label
                  key={c}
                  className="flex cursor-pointer items-start gap-2 rounded p-1 hover:bg-muted/50"
                >
                  <Checkbox checked={selected.includes(c)} onCheckedChange={() => toggle(c)} />
                  <span className="text-xs font-medium">{c}</span>
                </label>
              ))
            )}
          </div>
          {search.trim() !== "" ? (
            <p className="mt-1 border-t pt-1 text-xs text-muted-foreground">
              {premiere
                ? `Entrée ↵ → sélectionner « ${premiere} »`
                : "Toutes les propositions sont déjà sélectionnées (Entrée sans effet)."}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
