/** Répartition du budget : tuiles résumées sur la page, détail complet en fenêtre. */
import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronRight, Search } from "lucide-react";

import { EtatVide } from "@/components/commun/Etats";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { money0 } from "@/lib/formats";
import {
  AXES,
  repartir,
  type CleAxe,
  type GroupeBudget,
  type LigneBudget,
} from "@/lib/travaux/repartition";
import { resteAFacturer, totaliser } from "@/lib/travaux/suivi.stats";
import { cn } from "@/lib/utils";

export type DetailOuvert = { axe: CleAxe; groupe?: string | undefined };

const NB_TUILE = 3;
const PAGE = 100;

/** Aperçu d'un axe : les trois premiers groupes, et l'accès au détail. */
export function TuileRepartition({
  axe,
  lignes,
  surOuvrir,
}: {
  axe: (typeof AXES)[number];
  lignes: LigneBudget[];
  surOuvrir: (d: DetailOuvert) => void;
}) {
  const groupes = repartir(lignes, axe.cle).filter((g) => g.cle);
  if (groupes.length === 0) return null;
  // Avant les premières commandes, seul le budget programmé a un sens.
  const mesure = groupes.some((g) => g.engage > 0) ? "engage" : "budget";
  const tete = [...groupes].sort((a, b) => b[mesure] - a[mesure]).slice(0, NB_TUILE);
  const max = tete[0]?.[mesure] || 1;
  return (
    <button
      type="button"
      onClick={() => surOuvrir({ axe: axe.cle })}
      className="flex cursor-pointer flex-col rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/50"
    >
      <span className="flex w-full items-center justify-between gap-2 text-sm font-semibold">
        <span>
          {axe.label}{" "}
          <span className="tabnum font-normal text-muted-foreground">{groupes.length}</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </span>
      <span className="mt-3 block w-full space-y-2.5">
        {tete.map((g) => (
          <span key={g.cle} className="block">
            <span className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate">{g.label}</span>
              <span className="tabnum shrink-0 font-medium">{money0(g[mesure])}</span>
            </span>
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${(g[mesure] / max) * 100}%` }}
              />
            </span>
          </span>
        ))}
      </span>
    </button>
  );
}

type CleTri = "label" | "nb" | "budget" | "engage" | "facture" | "reste";
const COLONNES: Array<{ cle: CleTri; label: string }> = [
  { cle: "nb", label: "Lignes" },
  { cle: "budget", label: "Budget" },
  { cle: "engage", label: "Engagé" },
  { cle: "facture", label: "Facturé" },
  { cle: "reste", label: "Reste à facturer" },
];
const valeurTri = (g: GroupeBudget, cle: CleTri) =>
  cle === "label" ? g.label : cle === "nb" ? g.lignes.length : g[cle];

const sansAccent = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Fenêtre de détail : un axe au choix, puis les lignes d'un groupe. */
export function DetailRepartition({
  detail,
  lignes,
  periode,
  surChange,
  surCommande,
}: {
  detail: DetailOuvert | null;
  lignes: LigneBudget[];
  periode: string;
  surChange: (d: DetailOuvert | null) => void;
  surCommande: (numero: string) => void;
}) {
  const [q, setQ] = useState("");
  const [tri, setTri] = useState<{ cle: CleTri; sens: 1 | -1 } | null>(null);
  const [limite, setLimite] = useState(PAGE);
  const axe = detail?.axe;
  const cleGroupe = detail?.groupe;
  useEffect(() => {
    setQ("");
    setLimite(PAGE);
  }, [axe, cleGroupe]);
  if (!detail) return null;

  const infos = AXES.find((a) => a.cle === detail.axe) ?? AXES[0];
  const groupes = repartir(lignes, detail.axe);
  const groupe =
    cleGroupe === undefined ? null : (groupes.find((g) => g.cle === cleGroupe) ?? null);
  const mots = sansAccent(q).split(/\s+/).filter(Boolean);
  const garde = (texte: string) => {
    const t = sansAccent(texte);
    return mots.every((m) => t.includes(m));
  };
  const visibles = groupes.filter((g) => garde(g.label));
  if (tri)
    visibles.sort((a, b) => {
      const [x, y] = [valeurTri(a, tri.cle), valeurTri(b, tri.cle)];
      return (
        tri.sens *
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y), "fr", { numeric: true }))
      );
    });
  const lignesVisibles = (groupe?.lignes ?? []).filter((l) =>
    garde([l.numero, l.travaux, ...Object.values(l.axes)].join(" ")),
  );
  const retenues = new Set(visibles.flatMap((g) => g.lignes));
  const total = totaliser(groupe ? lignesVisibles : lignes.filter((l) => retenues.has(l)));
  const nombre = groupe ? lignesVisibles.length : visibles.length;

  const trier = (cle: CleTri) =>
    setTri((t) => ({ cle, sens: t?.cle === cle ? (-t.sens as 1 | -1) : cle === "label" ? 1 : -1 }));
  const entete = (cle: CleTri, label: string) => {
    const Icone = tri?.sens === 1 ? ArrowUp : ArrowDown;
    return (
      <th
        key={cle}
        aria-sort={tri?.cle === cle ? (tri.sens === 1 ? "ascending" : "descending") : "none"}
        className={cn("px-3 py-2 font-medium", cle !== "label" && "text-right")}
      >
        <button
          type="button"
          onClick={() => trier(cle)}
          className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap hover:text-foreground"
        >
          {label}
          {tri?.cle === cle ? <Icone className="size-3" aria-hidden /> : null}
        </button>
      </th>
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && surChange(null)}>
      <DialogContent className="flex max-h-[90dvh] w-[min(96vw,1080px)] max-w-none flex-col">
        <DialogHeader>
          <DialogTitle>{groupe ? groupe.label : infos.label}</DialogTitle>
          <DialogDescription>
            {groupe ? `${infos.label}, ${periode}.` : `Budget, engagé et facturé, ${periode}.`} «
            Facturé » reprend le montant payé du suivi annuel.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          {groupe ? (
            <Button variant="outline" size="sm" onClick={() => surChange({ axe: detail.axe })}>
              <ArrowLeft className="size-4" /> {infos.label}
            </Button>
          ) : (
            <Select
              value={detail.axe}
              onValueChange={(v) => {
                setTri(null);
                surChange({ axe: v as CleAxe });
              }}
            >
              <SelectTrigger className="w-52" aria-label="Regrouper par">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AXES.map((a) => (
                  <SelectItem key={a.cle} value={a.cle}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="relative min-w-48 flex-1">
            <Search
              className="absolute left-2.5 top-2.5 size-4 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Rechercher dans le détail"
              placeholder="Rechercher…"
              className="pl-9"
            />
          </div>
        </div>
        {nombre === 0 ? (
          <EtatVide titre="Aucun résultat" />
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-muted text-xs text-muted-foreground">
                {groupe ? (
                  <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
                    <th>Commande</th>
                    <th>Tranche</th>
                    <th>Travaux</th>
                    <th>Entreprise</th>
                    <th className="text-right">Budget</th>
                    <th className="text-right">Engagé</th>
                    <th className="text-right">Facturé</th>
                    <th className="text-right">Reste à facturer</th>
                  </tr>
                ) : (
                  <tr>
                    {entete("label", infos.label)}
                    {COLONNES.map((c) => entete(c.cle, c.label))}
                  </tr>
                )}
              </thead>
              <tbody className="divide-y">
                {groupe
                  ? lignesVisibles.slice(0, limite).map((l) => (
                      <tr key={l.id} className="align-top [&>td]:px-3 [&>td]:py-2">
                        <td className="tabnum whitespace-nowrap">
                          {l.numero && l.commandeImportee ? (
                            <button
                              type="button"
                              className="cursor-pointer font-medium text-primary hover:underline"
                              onClick={() => surCommande(l.numero ?? "")}
                            >
                              {l.numero}
                            </button>
                          ) : (
                            <span className="text-muted-foreground">
                              {l.numero ?? "Sans commande"}
                            </span>
                          )}
                          <span className="block text-xs text-muted-foreground">{l.annee}</span>
                        </td>
                        <td className="tabnum">
                          {l.axes.tranche ?? "—"}
                          <span className="block text-xs text-muted-foreground">
                            {l.axes.ville}
                          </span>
                        </td>
                        <td className="max-w-72">
                          <span className="line-clamp-2">{l.travaux ?? "Sans description"}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[l.axes.nature, l.axes.corps_etat].filter(Boolean).join(" · ")}
                          </span>
                        </td>
                        <td className="max-w-44 truncate">{l.axes.entreprise ?? "—"}</td>
                        <td className="tabnum whitespace-nowrap text-right">
                          {l.budget ? money0(l.budget) : "—"}
                        </td>
                        <td className="tabnum whitespace-nowrap text-right font-medium">
                          {money0(l.engage ?? 0)}
                        </td>
                        <td className="tabnum whitespace-nowrap text-right">
                          {money0(l.paye ?? 0)}
                        </td>
                        <td className="tabnum whitespace-nowrap text-right">
                          {money0(resteAFacturer(l))}
                        </td>
                      </tr>
                    ))
                  : visibles.slice(0, limite).map((g) => (
                      <tr key={g.cle} className="hover:bg-accent/50 [&>td]:px-3 [&>td]:py-2">
                        <td>
                          <button
                            type="button"
                            className={cn(
                              "cursor-pointer text-left font-medium hover:underline",
                              !g.cle && "font-normal text-muted-foreground",
                            )}
                            onClick={() => surChange({ axe: detail.axe, groupe: g.cle })}
                          >
                            {g.label}
                          </button>
                        </td>
                        <td className="tabnum text-right text-muted-foreground">
                          {g.lignes.length}
                        </td>
                        <td className="tabnum whitespace-nowrap text-right">
                          {g.budget ? money0(g.budget) : "—"}
                        </td>
                        <td className="tabnum whitespace-nowrap text-right font-medium">
                          {money0(g.engage)}
                          {g.budget > 0 && g.engage > g.budget + 1 ? (
                            <span className="block text-xs font-normal text-destructive">
                              + {money0(g.engage - g.budget)} sur le budget
                            </span>
                          ) : null}
                        </td>
                        <td className="tabnum whitespace-nowrap text-right">{money0(g.facture)}</td>
                        <td className="tabnum whitespace-nowrap text-right">{money0(g.reste)}</td>
                      </tr>
                    ))}
              </tbody>
              <tfoot className="sticky bottom-0 border-t bg-muted text-sm font-semibold">
                <tr className="tabnum [&>td]:whitespace-nowrap [&>td]:px-3 [&>td]:py-2">
                  <td colSpan={groupe ? 4 : 2}>Total</td>
                  <td className="text-right">{total.budget ? money0(total.budget) : "—"}</td>
                  <td className="text-right">{money0(total.engage)}</td>
                  <td className="text-right">{money0(total.facture)}</td>
                  <td className="text-right">{money0(total.reste)}</td>
                </tr>
              </tfoot>
            </table>
            {nombre > limite ? (
              <div className="border-t p-2 text-center">
                <Button variant="ghost" size="sm" onClick={() => setLimite((n) => n + PAGE)}>
                  Afficher la suite ({nombre - limite})
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
