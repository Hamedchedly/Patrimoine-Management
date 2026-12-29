import { Fragment, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Columns3 } from "lucide-react";

import PspDetailFilters from "@/components/preparation-psp/PspDetailFilters";
import PspOperationRow from "@/components/preparation-psp/PspOperationRow";
import PspOperationRowEdit from "@/components/preparation-psp/PspOperationRowEdit";
import PspQuickAddRow from "@/components/preparation-psp/PspQuickAddRow";
import type { ModeAffichage } from "@/components/preparation-psp/PspGroupingSelector";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { money0 } from "@/lib/formats";
import {
  PSP_ANNEES,
  filtrerOperations,
  sommeParAnnee,
  statsOperations,
  trierOperationsDetail,
  type CleTri,
  type FiltresDetail,
  type PspOperation,
  type SaisieOperation,
} from "@/lib/psp/prep";
import type { LotInfo, PerimetreLigne } from "@/lib/psp/prep.v7";
import type { ReferencePatrimoine } from "@/lib/psp/prep.data";
import { cn } from "@/lib/utils";

const COLONNES: Array<{ cle: CleTri | null; label: string; align?: "right" }> = [
  { cle: "tranche", label: "TR" },
  { cle: "adresse", label: "Adresse" },
  { cle: "charge_clientele", label: "CC" },
  { cle: "corps_etat", label: "Corps d'état" },
  { cle: "secteur", label: "C" },
  { cle: "nature_travaux", label: "Nature des travaux" },
  ...PSP_ANNEES.map((a) => ({
    cle: String(a) as CleTri,
    label: String(a),
    align: "right" as const,
  })),
  { cle: "total", label: "Total", align: "right" as const },
  { cle: null, label: "Devis" },
  { cle: "priorite", label: "Priorité" },
  { cle: null, label: "Statut et notes" },
  { cle: null, label: "" },
];
const NB_COLS_TOTAL = COLONNES.length;

/** Colonnes masquables ; TR, adresse, nature, montants et actions restent toujours là. */
const MASQUABLES = ["CC", "Corps d'état", "C", "Devis", "Priorité", "Statut et notes"];
const CLE_COLONNES = "psp-colonnes-masquees";
const MASQUEES_DEFAUT = ["CC", "Priorité"];

/** Ligne de séparateur VISUEL (non repliable) — V7.4 §8-9. */
function SeparateurLigne({ label }: { label: string }) {
  return (
    <TableRow className="border-y border-border bg-muted hover:bg-muted">
      <TableCell colSpan={NB_COLS_TOTAL} className="px-3 py-1.5">
        <span className="sticky left-3 text-xs font-semibold text-foreground">{label}</span>
      </TableCell>
    </TableRow>
  );
}

/**
 * Tableau de la programmation : TR et adresse figés à gauche, tri par en-tête,
 * colonnes masquables, séparateurs de groupe dans les vues par tranche et par chargé.
 */
export default function PspTable({
  mode,
  operations,
  filters,
  onFiltersChange,
  ajoutOuvert,
  onOpenOperation,
  onModifier,
  onDevis,
  onEditInline,
  onDelete,
  perimetresParLigne,
  lotsParId,
  quickAdd,
  figee,
  reference = null,
  etiquettesParTranche,
}: {
  mode: ModeAffichage;
  operations: PspOperation[];
  filters: FiltresDetail;
  onFiltersChange: (f: FiltresDetail) => void;
  /** Affiche la ligne de saisie en tête de tableau. */
  ajoutOuvert: boolean;
  onOpenOperation: (op: PspOperation) => void;
  onModifier: (op: PspOperation) => void;
  onDevis: (op: PspOperation) => void;
  /** V8.16y — enregistrement du formulaire complet étendu (périmètre, montants, tranche…). */
  onEditInline: (op: PspOperation, saisie: SaisieOperation) => void;
  onDelete: (id: string) => void;
  perimetresParLigne: Map<string, PerimetreLigne[]>;
  lotsParId: Map<string, LotInfo>;
  quickAdd: {
    programmationId: string;
    reference: ReferencePatrimoine | null;
    onSaved: () => void;
  } | null;
  figee: boolean;
  reference?: ReferencePatrimoine | null;
  /** V8.18 — étiquettes des tranches (VEFA, RACHAT…) : code → etiquette. */
  etiquettesParTranche?: Record<string, string | null>;
}) {
  const [tri, setTri] = useState<{ cle: CleTri; asc: boolean } | null>(null);
  // V8.16y (partie 2) — ligne en cours d'édition : ses CASES sont débloquées
  // (comme la ligne d'ajout), pas de gros formulaire étendu.
  const [editionId, setEditionId] = useState<string | null>(null);
  const [masquees, setMasquees] = useState<string[]>(MASQUEES_DEFAUT);
  useEffect(() => {
    try {
      const memo = JSON.parse(localStorage.getItem(CLE_COLONNES) ?? "null") as unknown;
      if (Array.isArray(memo)) setMasquees(memo.filter((c) => MASQUABLES.includes(c)));
    } catch {
      // Préférence illisible : colonnes par défaut.
    }
  }, []);
  const basculerColonne = (label: string) => {
    const suite = masquees.includes(label)
      ? masquees.filter((c) => c !== label)
      : [...masquees, label];
    setMasquees(suite);
    localStorage.setItem(CLE_COLONNES, JSON.stringify(suite));
  };
  // Pendant une saisie, tous les champs doivent être visibles.
  const toutVisible = editionId !== null || (ajoutOuvert && quickAdd !== null);
  const reglesMasquage = toutVisible
    ? ""
    : COLONNES.map((c, i) =>
        masquees.includes(c.label)
          ? `.table-psp tr>:nth-child(${i + 1}):not([colspan]){display:none}`
          : "",
      ).join("");

  /** Rend la ligne d'une opération : la ligne ÉDITABLE si elle est en cours
   *  d'édition (cases débloquées, type saisie directe), sinon la ligne affichage. */
  const renderLigne = (op: PspOperation) =>
    op.id === editionId ? (
      <PspOperationRowEdit
        op={op}
        reference={reference}
        perimetres={perimetresParLigne.get(op.id) ?? []}
        lotsParId={lotsParId}
        figee={figee}
        onSave={(saisie) => {
          onEditInline(op, saisie);
          setEditionId(null);
        }}
        onCancel={() => setEditionId(null)}
      />
    ) : (
      <PspOperationRow
        op={op}
        perimetres={perimetresParLigne.get(op.id) ?? []}
        lotsParId={lotsParId}
        onOpen={onOpenOperation}
        onModifier={onModifier}
        onDevis={onDevis}
        onDelete={onDelete}
        editionActive={false}
        onEditRequest={() => setEditionId(op.id)}
        etiquette={etiquettesParTranche?.[op.tranche] ?? null}
      />
    );

  const filtrees = useMemo(() => filtrerOperations(operations, filters), [operations, filters]);
  const triees = useMemo(
    () => (tri ? trierOperationsDetail(filtrees, tri.cle, tri.asc) : filtrees),
    [filtrees, tri],
  );
  const totauxDetail = useMemo(() => statsOperations(triees), [triees]);
  const parAnneeDetail = useMemo(() => sommeParAnnee(triees), [triees]);

  const changerTri = (cle: CleTri) => {
    setTri((prev) => {
      if (prev?.cle === cle) return { cle, asc: !prev.asc };
      const numerique = cle === "total" || PSP_ANNEES.map(String).includes(cle);
      return { cle, asc: !numerique };
    });
  };

  const localiteTranche = (code: string): string => reference?.tranches.get(code)?.localite ?? "";

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        {mode === "detail" ? (
          <div className="min-w-0 flex-1">
            <PspDetailFilters
              filters={filters}
              onChange={onFiltersChange}
              operations={operations}
            />
          </div>
        ) : null}
        <p className="tabnum text-xs text-muted-foreground">
          {triees.length} opération{triees.length > 1 ? "s" : ""}
        </p>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="ml-auto h-8 text-xs">
              <Columns3 className="size-3.5" />
              Colonnes
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-52 p-2">
            {MASQUABLES.map((label) => (
              <label
                key={label}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={!masquees.includes(label)}
                  onChange={() => basculerColonne(label)}
                />
                {label}
              </label>
            ))}
          </PopoverContent>
        </Popover>
      </div>
      {reglesMasquage ? <style>{reglesMasquage}</style> : null}

      <div className="max-h-[62vh] overflow-auto">
        <table
          className={cn(
            "table-psp w-full caption-bottom text-sm [&_td]:px-2 [&_th]:px-2",
            toutVisible ? "min-w-[1800px]" : "min-w-[1100px]",
          )}
        >
          <TableHeader>
            <TableRow className="border-b bg-muted/50">
              {COLONNES.map((col, i) => (
                <TableHead
                  key={`${col.label}-${i}`}
                  className={cn(
                    "sticky top-0 z-10 whitespace-nowrap bg-muted text-xs font-semibold",
                    col.align === "right" && "text-right",
                    col.cle && "cursor-pointer select-none hover:text-foreground",
                  )}
                  onClick={col.cle ? () => changerTri(col.cle as CleTri) : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    {col.cle ? (
                      tri?.cle === col.cle ? (
                        tri.asc ? (
                          <ArrowUp className="size-3" />
                        ) : (
                          <ArrowDown className="size-3" />
                        )
                      ) : (
                        <ChevronsUpDown className="size-3 opacity-40" />
                      )
                    ) : null}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {/* Ligne de saisie directe — VRAIE LIGNE, juste sous l'en-tête */}
            {ajoutOuvert && quickAdd ? (
              <PspQuickAddRow
                programmationId={quickAdd.programmationId}
                reference={quickAdd.reference}
                onSaved={quickAdd.onSaved}
                figee={figee}
              />
            ) : null}

            {mode === "detail"
              ? triees.map((op) => <Fragment key={op.id}>{renderLigne(op)}</Fragment>)
              : null}

            {mode === "tranche"
              ? triees.map((op, i) => {
                  const precedent = i > 0 ? triees[i - 1] : null;
                  const nouveauGroupe = !precedent || precedent.tranche !== op.tranche;
                  return (
                    <Fragment key={op.id}>
                      {nouveauGroupe ? (
                        <SeparateurLigne
                          label={[`TR ${op.tranche}`, localiteTranche(op.tranche)]
                            .filter(Boolean)
                            .join(" — ")}
                        />
                      ) : null}
                      {renderLigne(op)}
                    </Fragment>
                  );
                })
              : null}

            {mode === "charge"
              ? triees.map((op, i) => {
                  const precedent = i > 0 ? triees[i - 1] : null;
                  const nouveauGroupe =
                    !precedent ||
                    (op.charge_clientele ?? "") !== (precedent.charge_clientele ?? "");
                  return (
                    <Fragment key={op.id}>
                      {nouveauGroupe ? (
                        <SeparateurLigne
                          label={op.charge_clientele || "Sans chargé de clientèle"}
                        />
                      ) : null}
                      {renderLigne(op)}
                    </Fragment>
                  );
                })
              : null}
          </TableBody>

          {mode === "detail" ? (
            <TableFooter>
              <TableRow>
                {COLONNES.map((col, i) => {
                  const estAnnee = PSP_ANNEES.map(String).includes(col.cle ?? "");
                  const somme = estAnnee ? (parAnneeDetail[col.label] ?? 0) : 0;
                  return (
                    <TableCell
                      key={`${col.label}-${i}`}
                      className="tabnum sticky bottom-0 bg-muted py-2 text-right text-xs font-semibold"
                    >
                      {i === 0 ? "Total" : null}
                      {estAnnee && somme > 0 ? money0(somme) : null}
                      {col.cle === "total" ? money0(totauxDetail.total) : null}
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableFooter>
          ) : null}
        </table>
      </div>
    </div>
  );
}
