/** Panneau de l'accueil : un titre, une action à droite, un contenu. Même gabarit pour tous. */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export default function Panneau({
  titre,
  compte,
  action,
  children,
  className,
}: {
  titre: string;
  compte?: number | undefined;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={titre}
      className={cn("flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card", className)}
    >
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2">
        <h2 className="text-sm font-semibold">
          {titre}
          {compte != null ? (
            <span className="tabnum ml-2 font-normal text-muted-foreground">{compte}</span>
          ) : null}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export const LIEN_PANNEAU = "text-sm font-medium text-primary hover:underline";
