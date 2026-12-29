import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Choix exclusif compact (vue, filtre court). */
export function Segments<T extends string>({
  valeur,
  options,
  surChange,
  label,
  className,
}: {
  valeur: T;
  options: { valeur: T; label: ReactNode; compte?: number }[];
  surChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex max-w-full overflow-x-auto rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          aria-pressed={valeur === o.valeur}
          onClick={() => surChange(o.valeur)}
          className={cn(
            "flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors [&_svg]:size-3.5",
            valeur === o.valeur
              ? "bg-card text-foreground ring-1 ring-border"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
          {o.compte != null ? <span className="tabnum opacity-70">{o.compte}</span> : null}
        </button>
      ))}
    </div>
  );
}
