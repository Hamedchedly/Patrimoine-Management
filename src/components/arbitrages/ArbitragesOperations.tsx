import { ChampRecherche } from "@/components/commun/ChampRecherche";
import { suggestions } from "@/lib/pilotage/suggestions";
import { useMemo, useState } from "react";

import PspSecteurBadge from "@/components/preparation-psp/PspSecteurBadge";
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
  CATEGORIES_ARBITRAGE,
  CHOIX,
  CHOIX_LABELS,
  categorieRetenue,
  corpsRetenu,
  montantsRetenus,
  operationRetenue,
  prioriteRetenue,
  totalMontants,
  type ArbitrageLigne,
} from "@/lib/psp/arbitrages";
import { ANNEES_PSP_OFFICIEL } from "@/lib/psp/prep";

const SELECT = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const sansAccents = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function ArbitragesOperations({
  lignes,
  onOuvrir,
}: {
  lignes: ArbitrageLigne[];
  onOuvrir: (l: ArbitrageLigne) => void;
}) {
  const [q, setQ] = useState("");
  const [categorie, setCategorie] = useState("");
  const [annee, setAnnee] = useState("");
  const [choix, setChoix] = useState("");
  const propositions = useMemo(
    () =>
      suggestions([
        ...lignes.map((l): [string, string | null] => ["Tranche", l.tranche_code]),
        ...lignes.map((l): [string, string | null] => ["Ville", l.ville]),
        ...lignes.map((l): [string, string | null] => ["Opération", operationRetenue(l)]),
        ...lignes.map((l): [string, string | null] => ["Corps d'état", corpsRetenu(l)]),
      ]),
    [lignes],
  );
  const visibles = useMemo(() => {
    const cherche = sansAccents(q.trim());
    const i = ANNEES_PSP_OFFICIEL.findIndex((a) => String(a) === annee);
    return lignes.filter(
      (l) =>
        (!cherche ||
          sansAccents(
            [l.tranche_code, l.ville, operationRetenue(l), corpsRetenu(l), l.contexte.adresse].join(
              " ",
            ),
          ).includes(cherche)) &&
        (!categorie || categorieRetenue(l) === categorie) &&
        (i < 0 || (montantsRetenus(l)[i] ?? 0) > 0) &&
        (!choix || (l.choix ?? "aucun") === choix),
    );
  }, [lignes, q, categorie, annee, choix]);
  const totaux = ANNEES_PSP_OFFICIEL.map((_, i) =>
    visibles.reduce((s, l) => s + (montantsRetenus(l)[i] ?? 0), 0),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <ChampRecherche
          className="w-full sm:w-80"
          label="Rechercher"
          placeholder="Opération, tranche, ville, adresse…"
          valeur={q}
          surChange={setQ}
          propositions={propositions}
        />
        <select
          aria-label="Catégorie"
          className={SELECT}
          value={categorie}
          onChange={(e) => setCategorie(e.target.value)}
        >
          <option value="">GT, GE et CP</option>
          {CATEGORIES_ARBITRAGE.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Année"
          className={SELECT}
          value={annee}
          onChange={(e) => setAnnee(e.target.value)}
        >
          <option value="">Toutes les années</option>
          {ANNEES_PSP_OFFICIEL.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label="Décision"
          className={SELECT}
          value={choix}
          onChange={(e) => setChoix(e.target.value)}
        >
          <option value="">Toutes les décisions</option>
          {CHOIX.map((c) => (
            <option key={c} value={c}>
              {CHOIX_LABELS[c]}
            </option>
          ))}
          <option value="aucun">Sans décision</option>
        </select>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tranche</TableHead>
              <TableHead>Opération</TableHead>
              {ANNEES_PSP_OFFICIEL.map((a) => (
                <TableHead key={a} className="text-right">
                  {a}
                </TableHead>
              ))}
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Décision</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="bg-muted/50 font-semibold">
              <TableCell colSpan={2}>{visibles.length} opération(s) affichée(s)</TableCell>
              {[...totaux, totalMontants(totaux)].map((v, i) => (
                <TableCell key={i} className="tabnum whitespace-nowrap text-right">
                  {money0(v)}
                </TableCell>
              ))}
              <TableCell colSpan={2} />
            </TableRow>
            {visibles.map((l) => {
              const retenu = montantsRetenus(l);
              return (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap align-top font-mono text-xs">
                    {l.tranche_code}
                    <span className="block font-sans text-muted-foreground">{l.ville}</span>
                  </TableCell>
                  <TableCell className="min-w-64 align-top">
                    {operationRetenue(l)}
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <PspSecteurBadge categorie={categorieRetenue(l)} />
                      {corpsRetenu(l)}
                      {prioriteRetenue(l) ? <span>· {prioriteRetenue(l)}</span> : null}
                    </span>
                    {l.contexte.alerte ? (
                      <span className="mt-1 block text-xs text-warning-text">
                        {l.contexte.alerte}
                      </span>
                    ) : null}
                  </TableCell>
                  {retenu.map((v, i) => {
                    const fourni = l.programme_fourni[i] ?? 0;
                    return (
                      <TableCell key={i} className="tabnum whitespace-nowrap text-right align-top">
                        {v ? money0(v) : "–"}
                        {v !== fourni ? (
                          <span className="block text-xs text-muted-foreground line-through">
                            {money0(fourni)}
                          </span>
                        ) : null}
                      </TableCell>
                    );
                  })}
                  <TableCell className="tabnum whitespace-nowrap text-right align-top font-semibold">
                    {money0(totalMontants(retenu))}
                  </TableCell>
                  <TableCell className="min-w-48 max-w-96 align-top">
                    <Badge variant={l.choix ? "secondary" : "outline"}>
                      {l.choix ? CHOIX_LABELS[l.choix] : "Sans décision"}
                    </Badge>
                    {l.commentaire ? (
                      <span
                        className="mt-1 line-clamp-3 text-xs text-muted-foreground"
                        title={l.commentaire}
                      >
                        {l.commentaire}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="align-top">
                    <Button size="sm" variant="outline" onClick={() => onOuvrir(l)}>
                      Ouvrir
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Le montant barré est celui de la programmation fournie avant arbitrage.
      </p>
    </div>
  );
}
