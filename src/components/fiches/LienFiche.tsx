/** Lien vers une fiche : elle s'ouvre par-dessus la page (voir `fiches.ts`). */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

import { pageDeFiche, useFiches, type Fiche } from "@/components/fiches/fiches";

export default function LienFiche({
  fiche,
  children,
  className,
  title,
}: {
  /** Sans fiche, le texte reste du texte. */
  fiche: Fiche | null | undefined;
  children: ReactNode;
  className?: string | undefined;
  title?: string | undefined;
}) {
  const { ouvrir } = useFiches();
  if (!fiche)
    return (
      <span className={className?.replace(/\bhover:\S+/g, "")} title={title}>
        {children}
      </span>
    );
  return (
    <Link
      {...pageDeFiche(fiche)}
      className={className}
      title={title}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        ouvrir(fiche);
      }}
    >
      {children}
    </Link>
  );
}
