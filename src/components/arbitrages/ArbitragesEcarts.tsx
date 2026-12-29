import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { money0 } from "@/lib/formats";
import {
  STATUT_ECART_LABELS,
  operationRetenue,
  type EcartPsp,
  type StatutEcart,
} from "@/lib/psp/arbitrages";
import { PSP_ANNEES } from "@/lib/psp/prep";

const ORDRE = Object.keys(STATUT_ECART_LABELS) as StatutEcart[];

const montantsTexte = (valeurs: number[]): string =>
  PSP_ANNEES.flatMap((a, i) => (valeurs[i] ? [`${a} : ${money0(valeurs[i])}`] : [])).join(" · ") ||
  "aucun montant";

/** Comparaison en lecture seule : aucune écriture dans la Préparation PSP. */
export default function ArbitragesEcarts({ ecarts }: { ecarts: EcartPsp[] | null }) {
  const [statut, setStatut] = useState<StatutEcart | null>(null);
  if (!ecarts)
    return (
      <p className="rounded-xl border border-dashed p-10 text-center text-sm">
        Aucun brouillon 2027-2031 dans la Préparation PSP : rien à comparer.
      </p>
    );
  const visibles = ORDRE.filter((s) => (statut ? s === statut : s !== "identique")).flatMap((s) =>
    ecarts.filter((e) => e.statut === s),
  );
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Différences entre les montants retenus ici et le brouillon de la Préparation PSP. Rien n'est
        modifié dans la Préparation PSP.
      </p>
      <div className="flex flex-wrap gap-2">
        {ORDRE.map((s) => (
          <Button
            key={s}
            size="sm"
            variant={statut === s ? "default" : "outline"}
            aria-pressed={statut === s}
            onClick={() => setStatut(statut === s ? null : s)}
          >
            {STATUT_ECART_LABELS[s]} ({ecarts.filter((e) => e.statut === s).length})
          </Button>
        ))}
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tranche</TableHead>
              <TableHead>Écart</TableHead>
              <TableHead>Arbitrage</TableHead>
              <TableHead>Préparation PSP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((e) => (
              <TableRow key={e.cle}>
                <TableCell className="whitespace-nowrap align-top font-mono text-xs">
                  {e.arbitrage?.tranche_code ?? e.psp?.tranche_code}
                  <span className="block font-sans text-muted-foreground">
                    {e.arbitrage?.ville}
                  </span>
                </TableCell>
                <TableCell className="align-top">
                  <Badge variant="secondary" className="whitespace-nowrap">
                    {STATUT_ECART_LABELS[e.statut]}
                  </Badge>
                  {e.aVerifier ? (
                    <span className="mt-1 block text-xs text-warning-text">
                      Intitulés différents : rapprochement à vérifier
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="min-w-56 align-top">
                  {e.arbitrage ? (
                    <>
                      {operationRetenue(e.arbitrage)}
                      <span className="block text-xs text-muted-foreground">
                        {montantsTexte(e.retenu)}
                      </span>
                    </>
                  ) : (
                    "–"
                  )}
                </TableCell>
                <TableCell className="min-w-56 align-top">
                  {e.psp ? (
                    <>
                      {e.psp.nature_travaux}
                      <span className="block text-xs text-muted-foreground">
                        {montantsTexte(e.programmePsp)}
                      </span>
                    </>
                  ) : (
                    "–"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
