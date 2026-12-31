/** Vue tableau de la page Opérations : tri par colonne, tranche et adresse figées. */
import { useMemo, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";

import {
  BadgeAlertes,
  EtatOperation,
  PastilleSuivi,
  type ActionsLigne,
  RepereDemande,
} from "@/components/operations/CarteOperation";
import { EtiquetteTranche } from "@/components/tranches/EtiquetteTranche";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import type { LigneOperation } from "@/lib/kanban/lignes";
import { RANG_COLONNE_KANBAN } from "@/lib/kanban/view";
import { cn } from "@/lib/utils";

type Cle =
  "tranche" | "adresse" | "nature" | "ligne_budget" | "cc" | "montant" | "entreprise" | "etat";

const COLONNES: { cle: Cle; label: string; droite?: boolean }[] = [
  { cle: "tranche", label: "Tranche" },
  { cle: "adresse", label: "Adresse" },
  { cle: "nature", label: "Travaux" },
  { cle: "ligne_budget", label: "Ligne budget" },
  { cle: "cc", label: "Chargé" },
  { cle: "montant", label: "Budget", droite: true },
  { cle: "entreprise", label: "Entreprise" },
  { cle: "etat", label: "État" },
];

const PAGE = 100;

export default function TableauOperations({
  lignes,
  actions,
  selection,
  surSelection,
  etiquettesParTranche,
}: {
  lignes: LigneOperation[];
  actions: ActionsLigne;
  /** Clés cochées ; `null` = pas de sélection en cours. */
  selection: Set<string> | null;
  surSelection: (s: Set<string>) => void;
  etiquettesParTranche?: Record<string, string | null> | undefined;
}) {
  const [tri, setTri] = useState<{ cle: Cle; sens: 1 | -1 }>({ cle: "tranche", sens: 1 });
  const [limite, setLimite] = useState(PAGE);

  const triees = useMemo(() => {
    const valeur = (l: LigneOperation): string | number =>
      tri.cle === "etat"
        ? RANG_COLONNE_KANBAN[l.colonne]
        : tri.cle === "montant"
          ? (l.montant ?? 0)
          : (l[tri.cle] ?? "");
    return [...lignes].sort((a, b) => {
      const [va, vb] = [valeur(a), valeur(b)];
      const c =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "fr", { numeric: true });
      return c * tri.sens;
    });
  }, [lignes, tri]);

  const cochables = triees.filter((l) => l.kind === "op");
  const toutCoche = selection != null && cochables.every((l) => selection.has(l.key));
  const basculer = (cle: string) => {
    const s = new Set(selection);
    if (!s.delete(cle)) s.add(cle);
    surSelection(s);
  };

  // Colonnes figées à partir de la tablette : sur téléphone elles prendraient tout l'écran.
  const fige1 = "md:sticky md:left-0 z-10 bg-card";
  const fige2 = "md:sticky md:left-24 z-10 bg-card md:border-r";

  return (
    <div className="rounded-xl border bg-card">
      <div className="max-h-[calc(100dvh-9rem)] overflow-auto rounded-xl">
        <table className="w-full min-w-[1080px] border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-20 text-left text-xs text-muted-foreground">
            <tr>
              {COLONNES.map((c, i) => (
                <th
                  key={c.cle}
                  aria-sort={
                    tri.cle === c.cle ? (tri.sens === 1 ? "ascending" : "descending") : "none"
                  }
                  className={cn(
                    "whitespace-nowrap border-b bg-card px-3 py-2 font-medium",
                    c.droite && "text-right",
                    i === 0 && cn(fige1, "z-30 min-w-24"),
                    i === 1 && cn(fige2, "z-30"),
                  )}
                >
                  {i === 0 && selection ? (
                    <input
                      type="checkbox"
                      className="mr-2 size-4 align-middle accent-primary"
                      aria-label="Tout sélectionner"
                      checked={toutCoche}
                      onChange={() =>
                        surSelection(toutCoche ? new Set() : new Set(cochables.map((l) => l.key)))
                      }
                    />
                  ) : null}
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    onClick={() =>
                      setTri((t) => ({
                        cle: c.cle,
                        sens: t.cle === c.cle && t.sens === 1 ? -1 : 1,
                      }))
                    }
                  >
                    {c.label}
                    {tri.cle === c.cle ? (
                      tri.sens === 1 ? (
                        <ArrowUp className="size-3" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3" aria-hidden />
                      )
                    ) : null}
                  </button>
                </th>
              ))}
              <th className="border-b bg-card px-3 py-2">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {triees.slice(0, limite).map((l) => (
              <tr key={l.key} className="group [&>td]:border-b [&>td]:px-3 [&>td]:py-2">
                <td className={cn(fige1, "whitespace-nowrap align-top group-hover:bg-background")}>
                  {selection ? (
                    <input
                      type="checkbox"
                      className="mr-2 size-4 align-middle accent-primary disabled:opacity-30"
                      aria-label={`Sélectionner la tranche ${l.tranche}, ${l.nature ?? ""}`}
                      disabled={l.kind !== "op"}
                      checked={selection.has(l.key)}
                      onChange={() => basculer(l.key)}
                    />
                  ) : null}
                  <span className="tabnum font-semibold">{l.tranche}</span>
                  <EtiquetteTranche
                    etiquette={etiquettesParTranche?.[l.tranche]}
                    className="mt-0.5 flex w-fit"
                  />
                </td>
                <td className={cn(fige2, "align-top group-hover:bg-background")}>
                  <span className="block w-52 truncate" title={l.adresse ?? undefined}>
                    {l.adresse ?? "Adresse à préciser"}
                  </span>
                  <span className="block w-52 truncate text-xs text-muted-foreground">
                    {l.ville}
                  </span>
                </td>
                <td className="align-top">
                  <button
                    type="button"
                    className="line-clamp-2 min-w-56 max-w-md cursor-pointer text-left hover:underline"
                    onClick={() => actions.surFiche(l)}
                  >
                    {l.nature ?? "Sans description"}
                  </button>
                  <span className="block text-xs text-muted-foreground">{l.corps_etat}</span>
                  <span className="block max-w-md">
                    <RepereDemande ligne={l} />
                  </span>
                </td>
                <td className="tabnum align-top">{l.ligne_budget ?? "Hors PSP"}</td>
                <td className="align-top">{l.cc ?? "—"}</td>
                <td className="tabnum whitespace-nowrap text-right align-top font-medium">
                  {l.montant ? (
                    money0(l.montant)
                  ) : (
                    <span className="font-normal text-muted-foreground">À chiffrer</span>
                  )}
                </td>
                <td className="align-top">
                  <span className="block max-w-48 truncate" title={l.entreprise ?? undefined}>
                    {l.entreprise ??
                      (l.kind === "op" && l.carte.entreprisesConsultees.length > 0
                        ? `${l.carte.entreprisesConsultees.length} consultées, ${l.carte.nb_devis_recus} reçus`
                        : "—")}
                  </span>
                  {l.numero ? (
                    <span className="tabnum block text-xs text-muted-foreground">
                      n° {l.numero}
                    </span>
                  ) : null}
                </td>
                <td className="align-top">
                  <PastilleSuivi ligne={l} actions={actions} />
                  <EtatOperation ligne={l} />
                  <BadgeAlertes alertes={actions.alertes.get(l.key)} />
                </td>
                <td className="text-right align-top">
                  {l.kind === "op" &&
                  RANG_COLONNE_KANBAN[l.colonne] <= RANG_COLONNE_KANBAN.commande_a_passer ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-primary"
                      onClick={() => actions.surEtape(l)}
                    >
                      Étape suivante <ArrowRight className="size-3.5" />
                    </Button>
                  ) : RANG_COLONNE_KANBAN[l.colonne] < RANG_COLONNE_KANBAN.fin_des_travaux ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => actions.surDeclarer(l)}
                    >
                      {l.signaleeTerminee ? "Pièces jointes" : "Déclarer terminée"}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {triees.length > limite ? (
        <div className="flex items-center justify-center gap-3 border-t p-2 text-sm text-muted-foreground">
          {limite} lignes affichées sur {triees.length}
          <Button variant="outline" size="sm" onClick={() => setLimite((n) => n + PAGE * 2)}>
            Afficher la suite
          </Button>
        </div>
      ) : null}
    </div>
  );
}
