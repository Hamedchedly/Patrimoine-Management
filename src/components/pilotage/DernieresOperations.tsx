/** Accueil : les opérations modifiées en dernier, avec leur état et leur montant. */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";

import { EtatOperation } from "@/components/operations/CarteOperation";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import Panneau, { LIEN_PANNEAU } from "@/components/pilotage/Panneau";
import { money0 } from "@/lib/formats";
import { trierLignes } from "@/lib/kanban/lignes";

export default function DernieresOperations({ annee }: { annee: number | undefined }) {
  const { exercice, toutes, registre, ops } = useLignesOperations(annee);
  const pret = !!registre.data && !!ops.data;
  const lignes = useMemo(() => trierLignes(toutes, "recent").slice(0, 8), [toutes]);
  return (
    <Panneau
      titre="Dernières opérations"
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
                  Montant
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.key}>
                  <td className="w-full max-w-0">
                    <Link
                      to="/operations"
                      search={{
                        exercice: exercice ?? undefined,
                        ...(l.kind === "op" ? { op: l.key } : { q: l.numero ?? l.tranche }),
                      }}
                      className="block truncate font-medium hover:underline"
                    >
                      {l.nature ?? "Sans description"}
                    </Link>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[l.tranche, l.adresse, l.ville].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="hidden max-w-44 truncate md:table-cell">{l.entreprise ?? ""}</td>
                  <td>
                    <EtatOperation ligne={l} />
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">
                    {l.engage || l.montant ? money0(l.engage || l.montant) : ""}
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
