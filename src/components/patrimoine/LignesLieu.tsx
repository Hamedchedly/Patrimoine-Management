/** Programmation ou commandes d'un lieu, année par année, la plus utile d'abord. */
import { useState } from "react";

import { ficheFournisseur } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { EtatVide } from "@/components/commun/Etats";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import type { LigneAnalyse } from "@/lib/pilotage/analyse";
import { nomCorpsEtat } from "@/lib/pilotage/ensemble";
import { totaliser } from "@/lib/travaux/suivi.stats";

/** Années montrées d'emblée ; les autres s'ouvrent à la demande. */
const ANNEES_VISIBLES = 2;

export default function LignesLieu({
  lignes,
  mode,
  vide,
  surCommande,
}: {
  lignes: LigneAnalyse[];
  mode: "programmation" | "commandes";
  vide: string;
  surCommande: (id: string) => void;
}) {
  const [tout, setTout] = useState(false);
  const programmation = mode === "programmation";
  const annees = [...new Set(lignes.map((l) => l.annee))].sort((a, b) =>
    programmation ? a - b : b - a,
  );
  if (annees.length === 0) return <EtatVide titre={vide} />;
  const visibles = tout ? annees : annees.slice(0, ANNEES_VISIBLES);
  const cachees = annees.length - visibles.length;

  return (
    <>
      <div className="tableau-cadre">
        <table className="tableau">
          <thead>
            <tr>
              <th className="w-full">Travaux</th>
              {programmation ? <th className="text-right">Prévu</th> : null}
              <th className="text-right">Engagé</th>
              {programmation ? null : <th className="text-right">Payé</th>}
            </tr>
          </thead>
          {visibles.map((annee) => {
            const deLAnnee = lignes
              .filter((l) => l.annee === annee)
              .sort((a, b) => (b.engage || b.budget || 0) - (a.engage || a.budget || 0));
            const total = totaliser(deLAnnee);
            return (
              <tbody key={annee}>
                <tr className="bg-muted/60 font-medium">
                  <th scope="rowgroup" className="text-left">
                    {annee}
                    <span className="ml-2 font-normal text-muted-foreground">
                      {deLAnnee.length} {programmation ? "ligne" : "commande"}
                      {deLAnnee.length > 1 ? "s" : ""}
                    </span>
                  </th>
                  {programmation ? (
                    <td className="tabnum whitespace-nowrap text-right">{money0(total.budget)}</td>
                  ) : null}
                  <td className="tabnum whitespace-nowrap text-right">{money0(total.engage)}</td>
                  {programmation ? null : (
                    <td className="tabnum whitespace-nowrap text-right">{money0(total.facture)}</td>
                  )}
                </tr>
                {deLAnnee.map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.importee ? (
                        <button
                          type="button"
                          onClick={() => surCommande(l.id)}
                          className="line-clamp-2 cursor-pointer text-left font-medium text-primary hover:underline"
                        >
                          {l.libelle || nomCorpsEtat(l.corps_etat)}
                        </button>
                      ) : (
                        <span className="line-clamp-2 font-medium">
                          {l.libelle || nomCorpsEtat(l.corps_etat)}
                        </span>
                      )}
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {[
                          l.categorie ?? l.apart,
                          programmation
                            ? l.ligne_budget && `Ligne ${l.ligne_budget}`
                            : l.numero_commande && `N° ${l.numero_commande}`,
                          programmation ? nomCorpsEtat(l.corps_etat) : null,
                          programmation ? `Tranche ${l.tranche ?? "?"}` : (l.adresse ?? l.tranche),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        {!programmation && l.entreprise ? (
                          <>
                            {" · "}
                            <LienFiche
                              fiche={ficheFournisseur(l.entreprise)}
                              className="font-medium text-primary hover:underline"
                            >
                              {l.entreprise}
                            </LienFiche>
                          </>
                        ) : null}
                      </span>
                    </td>
                    {programmation ? (
                      <td className="tabnum whitespace-nowrap text-right">
                        {l.budget ? money0(l.budget) : "–"}
                      </td>
                    ) : null}
                    <td className="tabnum whitespace-nowrap text-right">
                      {l.engage ? money0(l.engage) : "–"}
                    </td>
                    {programmation ? null : (
                      <td className="tabnum whitespace-nowrap text-right">
                        {l.paye ? money0(l.paye) : "–"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
      {cachees > 0 || tout ? (
        <div className="border-t px-4 py-2">
          <Button variant="ghost" size="sm" onClick={() => setTout(!tout)}>
            {tout
              ? "Réduire la liste"
              : `Afficher ${cachees} autre${cachees > 1 ? "s" : ""} année${cachees > 1 ? "s" : ""}`}
          </Button>
        </div>
      ) : null}
    </>
  );
}
