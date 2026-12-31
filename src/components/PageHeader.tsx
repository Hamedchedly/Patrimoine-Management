import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Largeur commune du contenu (« large » pour les tableaux denses). */
export const LARGEUR_PAGE = {
  normale: "w-full px-4 sm:px-6",
  large: "w-full px-4 sm:px-6",
} as const;

/**
 * En-tête de page unique : titre, phrase d'explication, actions à droite (une seule action
 * principale), onglets des vues posés sur le filet, puis la barre de filtres, qui reste visible
 * pendant le défilement sur ordinateur.
 */
export default function PageHeader({
  title,
  subtitle,
  children,
  onglets,
  bas,
  largeur = "normale",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Actions, alignées à droite. */
  children?: ReactNode;
  /** Vues de la page (`Segments` en variante « onglets »). */
  onglets?: ReactNode;
  /** Barre de filtres. */
  bas?: ReactNode;
  largeur?: keyof typeof LARGEUR_PAGE;
}) {
  return (
    <>
      <header className="border-b bg-card">
        <div className={cn(LARGEUR_PAGE[largeur], onglets ? "pt-4" : "py-4")}>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="mr-auto min-w-0">
              <h1 className="flex flex-wrap items-center gap-2 text-[1.375rem] font-semibold leading-7 tracking-[-0.018em]">
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">{subtitle}</p>
              ) : null}
            </div>
            {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
          </div>
          {onglets ? <div className="mt-2">{onglets}</div> : null}
        </div>
      </header>
      {bas ? (
        <div className="z-20 border-b bg-card lg:sticky lg:top-[var(--barre)]">
          <div className={cn(LARGEUR_PAGE[largeur], "py-2")}>{bas}</div>
        </div>
      ) : null}
    </>
  );
}
