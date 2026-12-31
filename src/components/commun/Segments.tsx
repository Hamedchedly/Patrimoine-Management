import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Choix exclusif compact (vue, filtre court). */
export function Segments<T extends string>({
  valeur,
  options,
  surChange,
  label,
  variante = "boutons",
  className,
}: {
  valeur: T;
  options: { valeur: T; label: ReactNode; compte?: number }[];
  surChange: (v: T) => void;
  label: string;
  /** « onglets » : vues d'une page, posées sur le filet de l'en-tête. */
  variante?: "boutons" | "onglets";
  className?: string;
}) {
  const onglets = variante === "onglets";
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "max-w-full overflow-x-auto",
        onglets ? "flex gap-5 [scrollbar-width:none]" : "inline-flex rounded-md bg-muted p-0.5",
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          aria-pressed={valeur === o.valeur}
          onClick={() => surChange(o.valeur)}
          className={cn(
            "flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap font-medium transition-colors",
            onglets
              ? "h-10 border-b-2 border-transparent text-sm focus-visible:-outline-offset-2 [&_svg]:size-4"
              : "rounded-[5px] px-3 py-1.5 text-xs [&_svg]:size-3.5",
            valeur !== o.valeur
              ? "text-muted-foreground hover:text-foreground"
              : onglets
                ? "border-ring text-foreground"
                : "bg-card text-foreground ring-1 ring-border",
          )}
        >
          {o.label}
          {o.compte != null ? (
            <span
              className={cn(
                "tabnum",
                onglets ? "rounded-md bg-muted px-1.5 text-xs text-muted-foreground" : "opacity-70",
              )}
            >
              {o.compte}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
