import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Largeur commune du contenu (« large » pour les tableaux denses). */
export const LARGEUR_PAGE = {
  normale: "mx-auto w-full max-w-7xl px-4 sm:px-6",
  large: "mx-auto w-full max-w-[1900px] px-4 sm:px-6",
} as const;

/**
 * En-tête de page unique : titre, phrase d'explication, actions à droite
 * (une seule action principale), puis une rangée libre (filtres, onglets).
 */
export default function PageHeader({
  title,
  subtitle,
  children,
  bas,
  largeur = "normale",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Actions, alignées à droite. */
  children?: ReactNode;
  /** Rangée sous le titre (filtres, onglets). */
  bas?: ReactNode;
  largeur?: keyof typeof LARGEUR_PAGE;
}) {
  return (
    <header className="border-b bg-card">
      <div className={cn(LARGEUR_PAGE[largeur], "py-4")}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="mr-auto min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold leading-tight">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
          {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
        </div>
        {bas ? <div className="mt-3">{bas}</div> : null}
      </div>
    </header>
  );
}
