/**
 * Vue « Préparer » : dates prévues, points à traiter avant chantier et alertes, par mois.
 */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";

import { EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import AvantTravaux, {
  DatesTravaux,
  ListeAlertes,
  useActionPreparation,
} from "@/components/operations/AvantTravaux";
import { EtatOperation } from "@/components/operations/CarteOperation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LigneOperation } from "@/lib/kanban/lignes";
import {
  STATUTS_POINT,
  STATUT_POINT_LABELS,
  TYPES_POINT,
  libellePoint,
  pointsDeOperation,
  type AlerteChantier,
  type PlanningOperation,
  type PointAvantTravaux,
  type StatutPoint,
} from "@/lib/psp/chantier";
import { enregistrerPoint } from "@/lib/psp/chantier.functions";
import { cn } from "@/lib/utils";

type Filtre = "toutes" | "urgent" | "a_prevoir";
const SANS_DATE = "9999";

const COULEUR_POINT: Record<StatutPoint | "a_verifier", string> = {
  a_verifier: "bg-warning/15 text-warning-text",
  a_faire: "bg-warning/15 text-warning-text",
  en_cours: "bg-info/10 text-info-text",
  fait: "bg-success/10 text-success",
  sans_objet: "bg-muted text-muted-foreground",
};

const libelleMois = (mois: string): string => {
  if (mois === SANS_DATE) return "Dates à fixer";
  const t = new Date(`${mois}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function PreparerTravaux({
  lignes,
  points,
  planning,
  alertes,
  surFiche,
}: {
  lignes: LigneOperation[];
  points: Map<string, PointAvantTravaux[]>;
  planning: Map<string, PlanningOperation>;
  alertes: Map<string, AlerteChantier[]>;
  surFiche: (l: LigneOperation) => void;
}) {
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [cochees, setCochees] = useState<ReadonlySet<string>>(new Set());
  const [pointLot, setPointLot] = useState<string>("plan_prevention");
  const [statutLot, setStatutLot] = useState<StatutPoint>("fait");
  const [detail, setDetail] = useState<LigneOperation | null>(null);
  const enregistrer = useServerFn(enregistrerPoint);
  const { agir, enCours } = useActionPreparation();

  const aUn = (l: LigneOperation, niveau: AlerteChantier["niveau"]) =>
    (alertes.get(l.key) ?? []).some((a) => a.niveau === niveau);
  const visibles = filtre === "toutes" ? lignes : lignes.filter((l) => aUn(l, filtre));
  const selection = visibles.filter((l) => cochees.has(l.key));

  const mois = new Map<string, LigneOperation[]>();
  for (const l of visibles) {
    const cle = planning.get(l.key)?.debut_prevu?.slice(0, 7) ?? SANS_DATE;
    mois.set(cle, [...(mois.get(cle) ?? []), l]);
  }
  const debut = (l: LigneOperation) => planning.get(l.key)?.debut_prevu ?? "";
  const groupes = [...mois]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([cle, liste]) =>
        [
          cle,
          liste.sort(
            (a, b) =>
              Number(aUn(b, "urgent")) - Number(aUn(a, "urgent")) ||
              debut(a).localeCompare(debut(b)) ||
              a.tranche.localeCompare(b.tranche, "fr", { numeric: true }),
          ),
        ] as const,
    );

  const basculer = (cles: string[], cocher: boolean) =>
    setCochees((prev) => {
      const s = new Set(prev);
      for (const c of cles) {
        if (cocher) s.add(c);
        else s.delete(c);
      }
      return s;
    });
  const appliquer = async () => {
    const ok = await agir(
      () =>
        enregistrer({
          data: { pspLigneIds: selection.map((l) => l.key), cle: pointLot, statut: statutLot },
        }),
      `${libellePoint(pointLot)} : ${STATUT_POINT_LABELS[statutLot].toLowerCase()} pour ${selection.length} opérations.`,
    );
    if (ok) setCochees(new Set());
  };

  return (
    <div className="space-y-4">
      <Segments
        label="Alertes"
        valeur={filtre}
        surChange={setFiltre}
        options={[
          { valeur: "toutes" as const, label: "Toutes", compte: lignes.length },
          {
            valeur: "urgent" as const,
            label: "Urgent",
            compte: lignes.filter((l) => aUn(l, "urgent")).length,
          },
          {
            valeur: "a_prevoir" as const,
            label: "À prévoir",
            compte: lignes.filter((l) => aUn(l, "a_prevoir")).length,
          },
        ]}
      />
      {selection.length > 0 ? (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 text-sm shadow-sm">
          <span className="font-medium">
            {selection.length === 1 ? "1 opération" : `${selection.length} opérations`}
          </span>
          <Select value={pointLot} onValueChange={setPointLot}>
            <SelectTrigger className="h-8 w-60 text-xs" aria-label="Point à mettre à jour">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES_POINT.map((t) => (
                <SelectItem key={t.cle} value={t.cle}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statutLot} onValueChange={(v) => setStatutLot(v as StatutPoint)}>
            <SelectTrigger className="h-8 w-32 text-xs" aria-label="Nouvel état">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUTS_POINT.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUT_POINT_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" disabled={enCours} onClick={() => void appliquer()}>
            Appliquer
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setCochees(new Set())}>
            Annuler
          </Button>
        </div>
      ) : null}
      {visibles.length === 0 ? (
        <EtatVide
          icone={CheckCircle2}
          titre={filtre === "toutes" ? "Aucune opération à préparer" : "Aucune alerte de ce type"}
        />
      ) : null}
      {groupes.map(([cle, liste]) => {
        const cles = liste.map((l) => l.key);
        const tout = cles.every((c) => cochees.has(c));
        return (
          <section key={cle} aria-label={libelleMois(cle)}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                aria-label={`Tout cocher : ${libelleMois(cle)}`}
                checked={tout}
                onChange={() => basculer(cles, !tout)}
              />
              {libelleMois(cle)}
              <span className="tabnum font-normal text-muted-foreground">{liste.length}</span>
            </h2>
            <ul className="divide-y rounded-xl border bg-card">
              {liste.map((l) => {
                const plan = planning.get(l.key) ?? null;
                const liste = alertes.get(l.key) ?? [];
                return (
                  <li
                    key={l.key}
                    className="grid gap-x-4 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1.2fr)_auto] lg:items-start"
                  >
                    <div className="flex min-w-0 gap-3">
                      <input
                        type="checkbox"
                        className="mt-1 size-4 shrink-0 accent-primary"
                        aria-label={`Cocher la tranche ${l.tranche}, ${l.nature ?? ""}`}
                        checked={cochees.has(l.key)}
                        onChange={() => basculer([l.key], !cochees.has(l.key))}
                      />
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="tabnum text-sm font-semibold">{l.tranche}</span>
                          <EtatOperation ligne={l} />
                        </p>
                        <button
                          type="button"
                          className="line-clamp-2 cursor-pointer text-left text-sm hover:underline"
                          onClick={() => surFiche(l)}
                        >
                          {l.nature ?? "Sans description"}
                        </button>
                        <p className="truncate text-xs text-muted-foreground">
                          {[l.adresse, l.ville, l.entreprise].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                    <DatesTravaux
                      key={`${plan?.debut_prevu}|${plan?.fin_prevue}`}
                      pspLigneId={l.key}
                      planning={plan}
                    />
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {pointsDeOperation(points.get(l.key) ?? []).map((p) => (
                          <span
                            key={p.cle}
                            className={cn(
                              "rounded-md px-2 py-0.5 text-xs",
                              COULEUR_POINT[p.point?.statut ?? "a_verifier"],
                            )}
                          >
                            {libellePoint(p.cle, p.libelle, true)} :{" "}
                            {p.point
                              ? STATUT_POINT_LABELS[p.point.statut].toLowerCase()
                              : "à vérifier"}
                          </span>
                        ))}
                      </div>
                      <ListeAlertes alertes={liste} />
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setDetail(l)}>
                      Compléter
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90vh] w-[min(96vw,720px)] max-w-none overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Avant travaux, tranche {detail?.tranche}</DialogTitle>
            <DialogDescription>{detail?.nature}</DialogDescription>
          </DialogHeader>
          {detail ? <AvantTravaux pspLigneId={detail.key} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
