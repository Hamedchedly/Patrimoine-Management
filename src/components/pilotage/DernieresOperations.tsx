/** Accueil : les opérations modifiées en dernier, avec leur état, le budget prévu et l'engagé. */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";

import { ficheDeLigne, ficheFournisseur } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { EtatOperation } from "@/components/operations/CarteOperation";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import Panneau, { LIEN_PANNEAU } from "@/components/pilotage/Panneau";
import { money0 } from "@/lib/formats";
import { trierLignes } from "@/lib/kanban/lignes";
import { RANG_COLONNE_KANBAN } from "@/lib/kanban/view";

export default function DernieresOperations({ annee }: { annee: number | undefined }) {
  const { exercice, toutes, registre, ops } = useLignesOperations(annee);
  const pret = !!registre.data && !!ops.data;
  const lignes = useMemo(() => trierLignes(toutes, "recent").slice(0, 8), [toutes]);
  return (
    <Panneau
      titre="Opérations modifiées en dernier"
      action={
        <Link
          to="/operations"
          search={{ exercice: exercice ?? undefined }}
          className={LIEN_PANNEAU}
        >
          Toutes les opérations
        </Link>
      }
    >
      {!pret || !lignes.length ? (
        <p role={pret ? undefined : "status"} className="px-4 py-6 text-sm text-muted-foreground">
          {pret ? "Aucune opération sur cet exercice." : "Lecture en cours…"}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tableau">
            <thead>
              <tr>
                <th scope="col">Opération</th>
                <th scope="col" className="hidden md:table-cell">
                  Entreprise
                </th>
                <th scope="col">État</th>
                <th scope="col" className="text-right">
                  Budget prévu
                </th>
                <th scope="col" className="text-right">
                  Engagé
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.key}>
                  <td className="w-full max-w-0">
                    <LienFiche
                      fiche={ficheDeLigne(l)}
                      className="block truncate font-medium hover:underline"
                    >
                      {l.nature ?? "Sans description"}
                    </LienFiche>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[l.tranche, l.adresse, l.ville].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="hidden max-w-44 truncate md:table-cell">
                    <LienFiche fiche={ficheFournisseur(l.entreprise)} className="hover:underline">
                      {l.entreprise ?? ""}
                    </LienFiche>
                  </td>
                  <td>
                    <EtatOperation ligne={l} />
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">
                    {l.montant ? money0(l.montant) : "–"}
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">
                    {l.engage ? (
                      <span className="font-medium">{money0(l.engage)}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {RANG_COLONNE_KANBAN[l.colonne] < RANG_COLONNE_KANBAN.commande_passee
                          ? "Pas commandé"
                          : "–"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panneau>
  );
}
