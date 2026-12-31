/** États communs des écrans : vide, erreur, chargement. */
import type { ReactNode } from "react";
import { AlertTriangle, Inbox, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { messageErreur } from "@/lib/erreurs";

/** Rien à afficher : dit pourquoi et propose l'action suivante. */
export function EtatVide({
  icone: Icone = Inbox,
  titre,
  texte,
  action,
  className,
}: {
  icone?: LucideIcon;
  titre: string;
  texte?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-10 text-center",
        className,
      )}
    >
      <Icone className="size-6 text-muted-foreground" aria-hidden />
      <p className="mt-3 text-sm font-semibold">{titre}</p>
      {texte ? <p className="mt-1 max-w-md text-sm text-muted-foreground">{texte}</p> : null}
      {action ? <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

/** Erreur : une phrase claire, le détail technique reste replié. */
export function EtatErreur({
  titre = "Impossible de charger ces données",
  erreur,
  surReessayer,
  className,
}: {
  titre?: string;
  erreur: unknown;
  surReessayer?: (() => void) | undefined;
  className?: string;
}) {
  const { texte, detail } = messageErreur(erreur);
  return (
    <div
      role="alert"
      className={cn("rounded-lg border border-destructive/40 bg-destructive/5 p-4", className)}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{titre}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{texte}</p>
          {detail ? (
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer">Détail technique</summary>
              <p className="mt-1 break-words font-mono">{detail}</p>
            </details>
          ) : null}
        </div>
        {surReessayer ? (
          <Button size="sm" variant="outline" onClick={surReessayer}>
            Réessayer
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Chargement : silhouette de tableau, sans saut de mise en page. */
export function EtatChargement({
  libelle = "Chargement…",
  lignes = 6,
}: {
  libelle?: string;
  lignes?: number;
}) {
  return (
    <div role="status" className="space-y-2 rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{libelle}</p>
      {Array.from({ length: lignes }, (_, i) => (
        <div
          key={i}
          className="h-7 animate-pulse rounded-md bg-muted"
          style={{ width: `${100 - (i % 3) * 8}%` }}
        />
      ))}
    </div>
  );
}
