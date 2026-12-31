/**
 * V8.9.1 — REVUE DES ANCIENNES PROGRAMMATIONS (lecture seule).
 *
 * Source de vérité : `psp_lignes.programme` (multi-années) — une entrée par
 * couple (opération, année < référence réellement programmée). Aucune écriture,
 * aucun mock, aucune donnée inventée : une ligne sans clé historique n'apparaît
 * pas ; un devis/une commande seule ne créent pas d'entrée.
 *
 * Badges :
 *  · « Sans commande » — aucune commande liée (psp_command_links vide) ;
 *  · « En cours » / « Terminée » / « À vérifier » — dérivés de l'état réel
 *    de la commande liée (travaux_commandes, READ-ONLY).
 */
import { useMemo, useState } from "react";
import { Archive, Info } from "lucide-react";

import { ficheCommande } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  ETAT_REVUE_ANCIENNE_LABEL,
  type EtatRevueAncienne,
  type RevueAncienneProgrammation,
} from "@/lib/psp/prep.suivi";
import { STATUT_CONSULTATION_PREP_LABELS, statutConsultationDepuisDevis } from "@/lib/psp/prep.v7";
import { cn } from "@/lib/utils";

const ETAT_BADGE: Record<EtatRevueAncienne, string> = {
  sans_commande: "border-warning/40 bg-warning/15 text-warning-text",
  en_cours: "border-primary/40 bg-primary/10 text-primary",
  terminee: "border-success/40 bg-success/10 text-success",
  a_verifier: "border-destructive/40 bg-destructive/10 text-destructive",
};

type FiltresRevueAnciennes = {
  etat: "toutes" | EtatRevueAncienne;
  annee: number | "toutes";
};

export default function PspRevueAnciennes({
  entrees,
  anneeReference,
}: {
  entrees: RevueAncienneProgrammation[];
  anneeReference: number;
}) {
  const [filtres, setFiltres] = useState<FiltresRevueAnciennes>({
    etat: "toutes",
    annee: "toutes",
  });

  const annees = useMemo(
    () => [...new Set(entrees.map((e) => e.annee))].sort((a, b) => a - b),
    [entrees],
  );

  const visibles = useMemo(
    () =>
      entrees.filter((e) => {
        if (filtres.etat !== "toutes" && e.etat !== filtres.etat) return false;
        if (filtres.annee !== "toutes" && e.annee !== filtres.annee) return false;
        return true;
      }),
    [entrees, filtres],
  );

  const comptes = useMemo(() => {
    const compte: Record<EtatRevueAncienne, number> = {
      sans_commande: 0,
      en_cours: 0,
      terminee: 0,
      a_verifier: 0,
    };
    for (const e of entrees) compte[e.etat]++;
    return compte;
  }, [entrees]);

  return (
    <Card className="">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Archive className="size-4 text-muted-foreground" />
          Anciennes programmations
          <span className="ml-auto text-xs font-semibold text-muted-foreground">
            avant {anneeReference}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {entrees.length === 0 ? (
          <p className="flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-4 text-xs text-muted-foreground">
            <Info className="size-3.5" />
            Aucune opération programmée avant {anneeReference}.
          </p>
        ) : (
          <>
            {/* Filtres */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(["toutes", "sans_commande", "en_cours", "terminee", "a_verifier"] as const).map(
                (etat) => (
                  <button
                    key={etat}
                    type="button"
                    onClick={() => setFiltres((f) => ({ ...f, etat }))}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
                      etat === "toutes" && "border-border bg-muted text-foreground",
                      etat === "sans_commande" && ETAT_BADGE.sans_commande,
                      etat === "en_cours" && ETAT_BADGE.en_cours,
                      etat === "terminee" && ETAT_BADGE.terminee,
                      etat === "a_verifier" && ETAT_BADGE.a_verifier,
                      filtres.etat === etat && "ring-2 ring-primary ring-offset-1",
                    )}
                  >
                    {etat === "toutes"
                      ? `Toutes (${entrees.length})`
                      : `${comptes[etat]} ${ETAT_REVUE_ANCIENNE_LABEL[etat].toLowerCase()}`}
                  </button>
                ),
              )}
              <select
                value={filtres.annee === "toutes" ? "toutes" : String(filtres.annee)}
                onChange={(e) =>
                  setFiltres((f) => ({
                    ...f,
                    annee: e.target.value === "toutes" ? "toutes" : Number(e.target.value),
                  }))
                }
                className="h-7 rounded-md border bg-card px-2 text-xs focus:outline-none"
              >
                <option value="toutes">Toutes années</option>
                {annees.map((a) => (
                  <option key={a} value={String(a)}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2 overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>TR</TableHead>
                    <TableHead>Adresse</TableHead>
                    <TableHead>Descriptif</TableHead>
                    <TableHead>Corps d'état</TableHead>
                    <TableHead className="text-right">Année</TableHead>
                    <TableHead className="text-right">Montant programmé</TableHead>
                    <TableHead>Origine</TableHead>
                    <TableHead>Commande</TableHead>
                    <TableHead>État</TableHead>
                    <TableHead>Consultation / Devis</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibles.map((e, i) => (
                    <TableRow key={`${e.pspLigneId}-${e.annee}-${i}`}>
                      <TableCell className="font-mono text-xs font-semibold">{e.tranche}</TableCell>
                      <TableCell className="text-xs">{e.adresse ?? "—"}</TableCell>
                      <TableCell className="text-xs">{e.nature ?? "—"}</TableCell>
                      <TableCell className="text-xs">{e.corps_etat ?? "—"}</TableCell>
                      <TableCell className="text-right text-xs font-semibold">{e.annee}</TableCell>
                      <TableCell className="text-right tabnum text-xs">
                        {money0(e.montant)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {e.origine}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.commande ? (
                          <>
                            <LienFiche
                              fiche={ficheCommande(e.commande.numero_commande)}
                              className="font-semibold text-primary hover:underline"
                            >
                              {e.commande.numero_commande}
                            </LienFiche>
                            {e.commande.etat_commande ? (
                              <p className="text-xs text-muted-foreground">
                                {e.commande.etat_commande}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">Sans commande</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge className={ETAT_BADGE[e.etat]}>
                          {ETAT_REVUE_ANCIENNE_LABEL[e.etat]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.devis.length > 0 ? (
                          <>
                            <Badge className="mb-1 text-xs">
                              {
                                STATUT_CONSULTATION_PREP_LABELS[
                                  statutConsultationDepuisDevis(e.devis).code
                                ]
                              }
                            </Badge>
                            <ul className="space-y-0.5">
                              {e.devis.map((d, j) => (
                                <li key={j} className="flex items-center gap-1">
                                  <span className="text-xs">{d.entreprise ?? "—"}</span>
                                  <Badge variant="outline" className="text-xs">
                                    {d.statut}
                                  </Badge>
                                  {d.montant != null ? (
                                    <span className="tabnum text-xs">{money0(d.montant)}</span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : (
                          <span className="text-muted-foreground">Aucune demande</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {visibles.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={10}
                        className="py-4 text-center text-xs text-muted-foreground"
                      >
                        Aucune entrée pour ces filtres.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {visibles.length} ligne(s) sur {entrees.length}, une par opération et par année.
              L'état vient de la commande liée.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
