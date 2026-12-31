/** Vue tableau de la page Opérations : tri par colonne, tranche et adresse figées. */
import { Fragment, useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import { ficheCommande, ficheFournisseur, ficheTranche } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import {
  BadgeAlertes,
  EtatOperation,
  PastilleSuivi,
  type ActionsLigne,
  RepereDemande,
} from "@/components/operations/CarteOperation";
import { ActionPrincipale, MenuLigne } from "@/components/operations/MenuLigne";
import { EtiquetteTranche } from "@/components/tranches/EtiquetteTranche";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import { estEcartee, type LigneOperation } from "@/lib/kanban/lignes";
import { RANG_COLONNE_KANBAN } from "@/lib/kanban/view";
import { jourParis } from "@/lib/pilotage/cockpit";
import { datesDe } from "@/lib/pilotage/pastille";
import type { PlanningOperation } from "@/lib/psp/chantier";
import { cn } from "@/lib/utils";

type Cle =
  | "tranche"
  | "adresse"
  | "nature"
  | "echeance"
  | "ligne_budget"
  | "cc"
  | "montant"
  | "entreprise"
  | "etat";

/** Une colonne peut porter deux informations, donc deux tris : la seconde est sous la première. */
const COLONNES: { tris: { cle: Cle; label: string }[]; droite?: boolean }[] = [
  { tris: [{ cle: "tranche", label: "Tranche" }] },
  { tris: [{ cle: "adresse", label: "Adresse" }] },
  { tris: [{ cle: "nature", label: "Travaux" }] },
  { tris: [{ cle: "etat", label: "État" }] },
  { tris: [{ cle: "echeance", label: "Échéance" }] },
  {
    tris: [
      { cle: "montant", label: "Budget" },
      { cle: "ligne_budget", label: "Ligne" },
    ],
    droite: true,
  },
  {
    tris: [
      { cle: "entreprise", label: "Entreprise" },
      { cle: "cc", label: "Chargé" },
    ],
  },
];

const jour = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

const PAGE = 100;

export default function TableauOperations({
  lignes,
  actions,
  selection,
  surSelection,
  planning,
  etiquettesParTranche,
}: {
  lignes: LigneOperation[];
  actions: ActionsLigne;
  /** Clés cochées ; `null` = pas de sélection en cours. */
  selection: Set<string> | null;
  surSelection: (s: Set<string>) => void;
  planning: Map<string, PlanningOperation>;
  etiquettesParTranche?: Record<string, string | null> | undefined;
}) {
  const [tri, setTri] = useState<{ cle: Cle; sens: 1 | -1 }>({ cle: "tranche", sens: 1 });
  const [limite, setLimite] = useState(PAGE);

  const triees = useMemo(() => {
    const valeur = (l: LigneOperation): string | number =>
      tri.cle === "etat"
        ? RANG_COLONNE_KANBAN[l.colonne]
        : tri.cle === "echeance"
          ? (datesDe(l, planning.get(l.key))?.fin ?? "9999")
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
  }, [lignes, tri, planning]);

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
  // Les actions restent à portée, même quand le tableau défile sur le côté.
  const figeActions = "md:sticky md:right-0 z-10 bg-card";

  return (
    <div className="rounded-lg border bg-card">
      <div className="tableau-cadre rounded-lg">
        <table className="tableau min-w-[1040px]">
          <thead>
            <tr>
              {COLONNES.map((c, i) => (
                <th
                  key={c.tris[0]!.cle}
                  aria-sort={
                    c.tris.some((t) => t.cle === tri.cle)
                      ? tri.sens === 1
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className={cn(
                    c.droite && "text-right",
                    i === 0 && "z-30 min-w-24 md:left-0",
                    i === 1 && "z-30 md:left-24 md:border-r",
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
                  {c.tris.map((t, rang) => (
                    <Fragment key={t.cle}>
                      {rang ? <span aria-hidden> · </span> : null}
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                        onClick={() =>
                          setTri((avant) => ({
                            cle: t.cle,
                            sens: avant.cle === t.cle && avant.sens === 1 ? -1 : 1,
                          }))
                        }
                      >
                        {t.label}
                        {tri.cle === t.cle ? (
                          tri.sens === 1 ? (
                            <ArrowUp className="size-3" aria-hidden />
                          ) : (
                            <ArrowDown className="size-3" aria-hidden />
                          )
                        ) : null}
                      </button>
                    </Fragment>
                  ))}
                </th>
              ))}
              <th className="z-30 md:right-0">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {triees.slice(0, limite).map((l) => (
              <tr key={l.key} className="group">
                <td className={cn(fige1, "whitespace-nowrap align-top group-hover:bg-surface")}>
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
                  <LienFiche
                    fiche={ficheTranche(l.tranche)}
                    className="tabnum font-semibold hover:underline"
                  >
                    {l.tranche}
                  </LienFiche>
                  <EtiquetteTranche
                    etiquette={etiquettesParTranche?.[l.tranche]}
                    className="mt-0.5 flex w-fit"
                  />
                </td>
                <td className={cn(fige2, "align-top group-hover:bg-surface")}>
                  <span className="block w-36 truncate" title={l.adresse ?? undefined}>
                    {l.adresse ?? "Adresse à préciser"}
                  </span>
                  <span className="block w-36 truncate text-xs text-muted-foreground">
                    {l.ville}
                  </span>
                </td>
                <td className="align-top">
                  <button
                    type="button"
                    className="line-clamp-2 min-w-40 max-w-md cursor-pointer text-left hover:underline"
                    onClick={() => actions.surFiche(l)}
                  >
                    {l.nature ?? "Sans description"}
                  </button>
                  <span className="block text-xs text-muted-foreground">{l.corps_etat}</span>
                  <span className="block max-w-md">
                    <RepereDemande ligne={l} />
                  </span>
                </td>
                <td className="align-top">
                  <span className="flex items-center gap-1">
                    <PastilleSuivi ligne={l} actions={actions} />
                    <EtatOperation ligne={l} />
                  </span>
                  <BadgeAlertes alertes={actions.alertes.get(l.key)} />
                </td>
                <td className="tabnum whitespace-nowrap align-top">
                  <Echeance l={l} planning={planning.get(l.key)} />
                </td>
                <td className="tabnum whitespace-nowrap text-right align-top font-medium">
                  {l.montant ? (
                    money0(l.montant)
                  ) : (
                    <span className="font-normal text-muted-foreground">À chiffrer</span>
                  )}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {l.ligne_budget ?? "Hors PSP"}
                  </span>
                </td>
                <td className="align-top">
                  <span
                    className={cn("block w-36 truncate", !l.entreprise && "text-muted-foreground")}
                    title={l.entreprise ?? undefined}
                  >
                    {l.entreprise ? (
                      <LienFiche fiche={ficheFournisseur(l.entreprise)} className="hover:underline">
                        {l.entreprise}
                      </LienFiche>
                    ) : l.kind === "op" && l.carte.entreprisesConsultees.length > 0 ? (
                      `${l.carte.nb_devis_recus} devis sur ${l.carte.entreprisesConsultees.length}`
                    ) : (
                      "Pas d'entreprise"
                    )}
                  </span>
                  <span className="tabnum block w-36 truncate text-xs text-muted-foreground">
                    {l.numero ? (
                      <LienFiche
                        fiche={ficheCommande(l.numero)}
                        className="font-medium text-primary hover:underline"
                      >
                        n° {l.numero}
                      </LienFiche>
                    ) : null}
                    {l.numero && l.cc ? " · " : null}
                    {l.cc}
                  </span>
                </td>
                <td className={cn(figeActions, "align-top group-hover:bg-surface")}>
                  <span className="flex items-center justify-end">
                    <ActionPrincipale l={l} actions={actions} compacte />
                    <MenuLigne l={l} actions={actions} />
                  </span>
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

/** Fin prévue des travaux, en rouge si elle est dépassée ; le début est rappelé dessous. */
function Echeance({ l, planning }: { l: LigneOperation; planning: PlanningOperation | undefined }) {
  const dates = datesDe(l, planning);
  if (!dates) return <span className="text-muted-foreground">À dater</span>;
  const finie = l.signaleeTerminee || l.colonne === "fin_des_travaux" || estEcartee(l);
  const retard = !finie && dates.fin.slice(0, 10) < jourParis(new Date());
  return (
    <>
      <span className={cn(retard && "font-medium text-destructive")}>{jour(dates.fin)}</span>
      <span className="block text-xs text-muted-foreground">
        {retard ? "En retard" : `Début ${jour(dates.debut)}`}
      </span>
    </>
  );
}
