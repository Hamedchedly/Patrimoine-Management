import { useState } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileInput } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  preparerReport,
  type EcartPsp,
  type StatutEcart,
} from "@/lib/psp/arbitrages";
import { reporterArbitragesDansPsp } from "@/lib/psp/arbitrages.functions";
import { messageErreur } from "@/lib/erreurs";
import { ANNEES_PSP_OFFICIEL } from "@/lib/psp/prep";

const ORDRE = Object.keys(STATUT_ECART_LABELS) as StatutEcart[];

const montantsTexte = (valeurs: number[]): string =>
  ANNEES_PSP_OFFICIEL.flatMap((a, i) => (valeurs[i] ? [`${a} : ${money0(valeurs[i])}`] : [])).join(
    " · ",
  ) || "aucun montant";

/** Comparaison avec la Préparation PSP, et report en un clic après aperçu. */
export default function ArbitragesEcarts({ ecarts }: { ecarts: EcartPsp[] | null }) {
  const [statut, setStatut] = useState<StatutEcart | null>(null);
  const [confirmes, setConfirmes] = useState<ReadonlySet<string>>(new Set());
  const [apercu, setApercu] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const queryClient = useQueryClient();
  const reporter = useServerFn(reporterArbitragesDansPsp);
  if (!ecarts)
    return (
      <p className="rounded-xl border border-dashed p-10 text-center text-sm">
        Aucun brouillon 2027-2031 dans la Préparation PSP : rien à comparer.
      </p>
    );
  const visibles = ORDRE.filter((s) => (statut ? s === statut : s !== "identique")).flatMap((s) =>
    ecarts.filter((e) => e.statut === s),
  );
  const report = preparerReport(ecarts, confirmes);
  const nbReport = report.majs.length + report.ajouts.length + report.retraits.length;
  const sansArbitrage = ecarts.filter((e) => e.statut === "sans_arbitrage").length;
  const basculer = (cle: string) =>
    setConfirmes((prev) => {
      const s = new Set(prev);
      if (!s.delete(cle)) s.add(cle);
      return s;
    });
  const lancer = async () => {
    setEnCours(true);
    try {
      const r = await reporter({ data: { confirmes: [...confirmes] } });
      toast.success(
        `PSP mise à jour : ${r.corrigees} opérations corrigées, ${r.ajoutees} ajoutées, ${r.retirees} remises à zéro.`,
      );
      if (r.tranchesInconnues > 0)
        toast.warning(`Tranche inconnue pour ${r.tranchesInconnues} opération(s), non ajoutée(s).`);
      setApercu(false);
    } catch (e) {
      toast.error(messageErreur(e).texte);
    } finally {
      setEnCours(false);
      await queryClient.invalidateQueries();
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Différences entre vos arbitrages et le brouillon de la Préparation PSP. Les demandes de
          devis partent de la PSP : reportez vos arbitrages avant de consulter les entreprises.
        </p>
        <Button disabled={nbReport === 0} onClick={() => setApercu(true)}>
          <FileInput className="size-4" /> Reporter dans la PSP ({nbReport})
        </Button>
      </div>
      <Dialog open={apercu} onOpenChange={(o) => !enCours && setApercu(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reporter vos arbitrages dans la PSP</DialogTitle>
            <DialogDescription>
              Le brouillon 2027-2031 prend les montants et les intitulés que vous avez retenus.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>{report.majs.length} opérations corrigées</li>
            <li>{report.ajouts.length} opérations ajoutées</li>
            <li>
              {report.retraits.length} opérations écartées, remises à zéro sans être supprimées
            </li>
            <li>Budgets annuels GT, GE et CP remplacés par ceux des arbitrages</li>
          </ul>
          {sansArbitrage > 0 ? (
            <p className="text-sm text-muted-foreground">
              {sansArbitrage} opérations de la PSP n'ont pas d'arbitrage : elles restent telles
              quelles.
            </p>
          ) : null}
          {report.ignores > 0 ? (
            <p className="text-sm text-warning-text">
              {report.ignores} rapprochements incertains ne seront pas repris. Pour les inclure,
              fermez cette fenêtre et cochez « C'est la même opération » dans la liste.
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" disabled={enCours} onClick={() => setApercu(false)}>
              Annuler
            </Button>
            <Button disabled={enCours} onClick={() => void lancer()}>
              {enCours ? "Report en cours…" : "Reporter dans la PSP"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
                    <label className="mt-1 flex cursor-pointer items-start gap-1.5 text-xs text-warning-text">
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-primary"
                        checked={confirmes.has(e.cle)}
                        onChange={() => basculer(e.cle)}
                      />
                      Intitulés différents. C'est la même opération
                    </label>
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
