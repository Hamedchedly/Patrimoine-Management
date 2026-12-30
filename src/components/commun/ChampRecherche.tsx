/** Champ de recherche avec suggestions, au clavier comme à la souris. */
import { useId, useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { suggerer, type Suggestion } from "@/lib/pilotage/suggestions";
import { cn } from "@/lib/utils";

export function ChampRecherche({
  valeur,
  surChange,
  propositions,
  label,
  placeholder,
  className,
}: {
  valeur: string;
  surChange: (v: string) => void;
  propositions: Suggestion[];
  label: string;
  placeholder: string;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const id = useId();
  const visibles = ouvert ? suggerer(propositions, valeur) : [];
  const choisir = (v: string) => {
    surChange(v);
    setOuvert(false);
    setActif(-1);
  };

  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        role="combobox"
        aria-label={label}
        aria-expanded={visibles.length > 0}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={actif >= 0 && visibles[actif] ? `${id}-${actif}` : undefined}
        autoComplete="off"
        value={valeur}
        placeholder={placeholder}
        onChange={(e) => {
          surChange(e.target.value);
          setOuvert(true);
          setActif(-1);
        }}
        onFocus={() => setOuvert(true)}
        onBlur={() => setOuvert(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") return setOuvert(false);
          if (visibles.length === 0) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const pas = e.key === "ArrowDown" ? 1 : -1;
            setActif((a) => (a + pas + visibles.length) % visibles.length);
          } else if (e.key === "Enter" && visibles[actif]) {
            e.preventDefault();
            choisir(visibles[actif].valeur);
          }
        }}
        className="h-9 pl-8"
      />
      {visibles.length > 0 ? (
        <ul
          id={id}
          role="listbox"
          aria-label="Suggestions"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {visibles.map((s, i) => (
            <li
              key={s.valeur}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === actif}
              // Avant la perte du focus, qui fermerait la liste.
              onMouseDown={(e) => {
                e.preventDefault();
                choisir(s.valeur);
              }}
              onMouseEnter={() => setActif(i)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded px-2 py-1.5 text-sm",
                i === actif && "bg-muted",
              )}
            >
              <span className="min-w-0 truncate">{s.valeur}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{s.type}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
