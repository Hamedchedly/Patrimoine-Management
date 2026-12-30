/** Panneau latéral : les lignes derrière un chiffre, avec leur total et l'accès à la commande. */
import { Link } from "@tanstack/react-router";

import { PANNEAU_LATERAL } from "@/components/commun/panneau";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { money0 } from "@/lib/formats";
import type { LigneAnalyse } from "@/lib/pilotage/analyse";
import { cn } from "@/lib/utils";

export type Detail = { titre: string; lignes: LigneAnalyse[] };

export default function DetailLignes({
  detail,
  onFermer,
}: {
  detail: Detail | null;
  onFermer: () => void;
}) {
  const lignes = [...(detail?.lignes ?? [])].sort(
    (a, b) => b.annee - a.annee || (b.engage || b.budget || 0) - (a.engage || a.budget || 0),
  );
  return (
    <Dialog open={detail !== null} onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className={cn(PANNEAU_LATERAL, "max-w-2xl")}>
        <div className="border-b px-5 py-4">
          <DialogTitle className="text-base">{detail?.titre}</DialogTitle>
          <DialogDescription>
            {lignes.length} ligne{lignes.length > 1 ? "s" : ""}, engagé{" "}
            {money0(lignes.reduce((s, l) => s + (l.engage ?? 0), 0))}
          </DialogDescription>
        </div>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {lignes.map((l) => (
            <li key={`${l.id}-${l.annee}`} className="px-5 py-3">
              <p className="text-sm font-medium">
                {l.libelle || l.corps_etat || "Sans description"}
              </p>
              <p className="text-xs text-muted-foreground">
                {[l.annee, l.categorie, l.tranche, l.adresse, l.ville].filter(Boolean).join(" · ")}
              </p>
              <p className="tabnum mt-1 flex flex-wrap gap-x-4 text-xs">
                <span>Prévu {money0(l.budget ?? 0)}</span>
                <span>Engagé {money0(l.engage ?? 0)}</span>
                <span>Payé {money0(l.paye ?? 0)}</span>
                {l.entreprise ? <span>{l.entreprise}</span> : null}
                {l.numero_commande ? (
                  <Link
                    to="/dashboard-travaux"
                    search={{ commande: l.numero_commande, de: l.annee, a: l.annee }}
                    className="font-medium text-primary underline"
                  >
                    Commande {l.numero_commande}
                  </Link>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
