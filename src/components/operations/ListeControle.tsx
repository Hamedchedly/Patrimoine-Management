/**
 * Vue « Liste de contrôle » : pour chaque ligne de l'exercice, où en sont les devis, le plan
 * de prévention, la commande ISIS, les travaux et la facturation, et quoi faire ensuite.
 */
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, CheckCircle2, Circle, CircleDot, Minus, Send } from "lucide-react";

import { EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import AvantTravaux, {
  ListeAlertes,
  useActionPreparation,
} from "@/components/operations/AvantTravaux";
import type { ActionsLigne } from "@/components/operations/CarteOperation";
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
import { money0 } from "@/lib/formats";
import {
  ACTION_ETAPE,
  ETAPES,
  etapesLigne,
  prochaineEtape,
  type CleEtape,
  type EtatEtape,
} from "@/lib/kanban/etapes";
import type { LigneOperation } from "@/lib/kanban/lignes";
import { RANG_COLONNE_KANBAN } from "@/lib/kanban/view";
import {
  STATUTS_POINT,
  STATUT_POINT_LABELS,
  TYPES_POINT,
  libellePoint,
  type AlerteChantier,
  type PlanningOperation,
  type PointAvantTravaux,
  type StatutPoint,
} from "@/lib/psp/chantier";
import { enregistrerPoint } from "@/lib/psp/chantier.functions";
import { cn } from "@/lib/utils";

type Filtre = "a_faire" | "urgent" | "soldees" | CleEtape;
const PAGE = 60;

const STYLE_ETAPE: Record<EtatEtape, { classe: string; Icone: typeof Check; label: string }> = {
  fait: { classe: "text-success", Icone: Check, label: "fait" },
  en_cours: { classe: "text-warning-text", Icone: CircleDot, label: "en cours" },
  a_faire: { classe: "text-muted-foreground", Icone: Circle, label: "à faire" },
  sans_objet: { classe: "text-muted-foreground", Icone: Minus, label: "sans objet" },
};

export default function ListeControle({
  lignes,
  points,
  planning,
  alertes,
  actions,
  surDemanderDevis,
}: {
  lignes: LigneOperation[];
  points: Map<string, PointAvantTravaux[]>;
  planning: Map<string, PlanningOperation>;
  alertes: Map<string, AlerteChantier[]>;
  actions: ActionsLigne;
  surDemanderDevis: (cles: string[]) => void;
}) {
  const [filtre, setFiltre] = useState<Filtre>("a_faire");
  const [limite, setLimite] = useState(PAGE);
  const [cochees, setCochees] = useState<ReadonlySet<string>>(new Set());
  const [pointLot, setPointLot] = useState<string>("plan_prevention");
  const [statutLot, setStatutLot] = useState<StatutPoint>("fait");
  const [detail, setDetail] = useState<LigneOperation | null>(null);
  const enregistrer = useServerFn(enregistrerPoint);
  const { agir, enCours } = useActionPreparation();

  const suivies = useMemo(
    () =>
      lignes
        .map((ligne) => {
          const etapes = etapesLigne(
            ligne,
            points.get(ligne.key) ?? [],
            planning.get(ligne.key) ?? null,
          );
          const mesAlertes = alertes.get(ligne.key) ?? [];
          return {
            ligne,
            etapes,
            suite: prochaineEtape(etapes),
            alertes: mesAlertes,
            urgente: mesAlertes.some((a) => a.niveau === "urgent"),
          };
        })
        .sort(
          (a, b) =>
            Number(b.urgente) - Number(a.urgente) ||
            a.ligne.tranche.localeCompare(b.ligne.tranche, "fr", { numeric: true }),
        ),
    [lignes, points, planning, alertes],
  );
  const garde = (s: (typeof suivies)[number], f: Filtre) =>
    f === "a_faire"
      ? s.suite !== null
      : f === "soldees"
        ? s.suite === null
        : f === "urgent"
          ? s.urgente
          : s.suite?.cle === f;
  const visibles = suivies.filter((s) => garde(s, filtre));
  const affichees = visibles.slice(0, limite);
  const cochables = affichees.filter((s) => s.ligne.kind === "op").map((s) => s.ligne.key);
  const selection = visibles.filter((s) => cochees.has(s.ligne.key)).map((s) => s.ligne);
  const sansCommande = selection.filter(
    (l) => RANG_COLONNE_KANBAN[l.colonne] < RANG_COLONNE_KANBAN.commande_a_passer,
  );
  const toutCoche = cochables.length > 0 && cochables.every((c) => cochees.has(c));

  const cocher = (cles: string[], oui: boolean) =>
    setCochees((prev) => {
      const s = new Set(prev);
      for (const c of cles) {
        if (oui) s.add(c);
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
      `${libellePoint(pointLot)} : ${STATUT_POINT_LABELS[statutLot].toLowerCase()} (lignes mises à jour : ${selection.length}).`,
    );
    if (ok) setCochees(new Set());
  };

  const ouvrir = (l: LigneOperation, cle: CleEtape) => {
    if (l.kind === "cmd") return actions.surFiche(l);
    if (cle === "plan_prevention" || cle === "travaux") return setDetail(l);
    if (
      (cle === "devis" || cle === "commande") &&
      RANG_COLONNE_KANBAN[l.colonne] <= RANG_COLONNE_KANBAN.commande_a_passer
    )
      return actions.surEtape(l);
    return actions.surFiche(l);
  };

  return (
    <div className="space-y-4">
      <Segments
        label="Étape à faire"
        valeur={filtre}
        surChange={(f) => {
          setFiltre(f);
          setLimite(PAGE);
          setCochees(new Set());
        }}
        options={[
          { valeur: "a_faire" as Filtre, label: "À faire" },
          { valeur: "urgent" as Filtre, label: "Urgent" },
          ...ETAPES.map((e) => ({ valeur: e.cle as Filtre, label: e.label })),
          { valeur: "soldees" as Filtre, label: "Soldées" },
        ].map((o) => ({ ...o, compte: suivies.filter((s) => garde(s, o.valeur)).length }))}
      />

      {selection.length > 0 ? (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm shadow-sm">
          <span className="font-medium">
            {selection.length === 1 ? "1 ligne" : `${selection.length} lignes`}
          </span>
          {sansCommande.length > 0 ? (
            <Button size="sm" onClick={() => surDemanderDevis(sansCommande.map((l) => l.key))}>
              <Send className="size-4" /> Demander les devis ({sansCommande.length})
            </Button>
          ) : null}
          <span className="hidden h-6 border-l sm:block" aria-hidden />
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
          <Button size="sm" variant="outline" disabled={enCours} onClick={() => void appliquer()}>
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
          titre={filtre === "soldees" ? "Aucune ligne soldée" : "Rien à faire à cette étape"}
        />
      ) : (
        <div className="rounded-lg border bg-card">
          {cochables.length > 0 ? (
            <label className="flex w-fit cursor-pointer items-center gap-3 px-4 py-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={toutCoche}
                onChange={() => cocher(cochables, !toutCoche)}
              />
              Tout cocher
            </label>
          ) : null}
          <ul className="divide-y border-t">
            {affichees.map(({ ligne: l, etapes, suite, alertes: mesAlertes }) => (
              <li
                key={l.key}
                className="grid gap-x-6 gap-y-3 px-4 py-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_12.5rem] xl:items-center"
              >
                <div className="flex min-w-0 gap-3">
                  <input
                    type="checkbox"
                    className={cn(
                      "mt-1 size-4 shrink-0 accent-primary",
                      l.kind === "cmd" && "invisible",
                    )}
                    disabled={l.kind === "cmd"}
                    aria-label={`Cocher la tranche ${l.tranche}, ${l.nature ?? ""}`}
                    checked={cochees.has(l.key)}
                    onChange={() => cocher([l.key], !cochees.has(l.key))}
                  />
                  <div className="min-w-0">
                    <button
                      type="button"
                      className="line-clamp-2 cursor-pointer text-left text-sm font-medium hover:underline"
                      onClick={() => actions.surFiche(l)}
                    >
                      <span className="tabnum">{l.tranche}</span> · {l.nature ?? "Sans description"}
                    </button>
                    <p className="truncate text-xs text-muted-foreground">
                      {[l.montant ? money0(l.montant) : null, l.adresse, l.ville]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <ListeAlertes alertes={mesAlertes.filter((a) => a.niveau === "urgent")} />
                  </div>
                </div>
                <ol className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-5">
                  {etapes.map((e) => {
                    const { classe, Icone, label } = STYLE_ETAPE[e.etat];
                    return (
                      <li key={e.cle} className="min-w-0">
                        <button
                          type="button"
                          onClick={() => ouvrir(l, e.cle)}
                          title={`${e.label} : ${e.texte}`}
                          className={cn(
                            "w-full cursor-pointer rounded-md px-2 py-1 text-left hover:bg-accent",
                            suite?.cle === e.cle && "bg-primary/5 ring-1 ring-primary/40",
                          )}
                        >
                          <span className="flex items-center gap-1 text-xs">
                            <Icone className={cn("size-3.5 shrink-0", classe)} aria-hidden />
                            <span className="truncate text-muted-foreground">{e.court}</span>
                            <span className="sr-only">, {label}</span>
                          </span>
                          <span
                            className={cn(
                              "block truncate text-xs",
                              e.etat === "sans_objet" ? "text-muted-foreground" : "font-medium",
                            )}
                          >
                            {e.texte}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {suite ? (
                  <Button size="sm" variant="outline" onClick={() => ouvrir(l, suite.cle)}>
                    {ACTION_ETAPE[suite.cle]}
                  </Button>
                ) : (
                  <span className="flex items-center gap-1 text-sm text-success">
                    <CheckCircle2 className="size-4" aria-hidden /> Soldée
                  </span>
                )}
              </li>
            ))}
          </ul>
          {visibles.length > limite ? (
            <div className="border-t p-2 text-center">
              <Button variant="ghost" size="sm" onClick={() => setLimite((n) => n + PAGE)}>
                Afficher la suite ({visibles.length - limite})
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90vh] w-[min(96vw,720px)] max-w-none overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Préparer les travaux, tranche {detail?.tranche}</DialogTitle>
            <DialogDescription>{detail?.nature}</DialogDescription>
          </DialogHeader>
          {detail ? (
            <>
              <AvantTravaux pspLigneId={detail.key} />
              {RANG_COLONNE_KANBAN[detail.colonne] >= RANG_COLONNE_KANBAN.commande_passee &&
              detail.colonne !== "fin_des_travaux" ? (
                <div className="flex justify-end border-t pt-3">
                  <Button
                    size="sm"
                    onClick={() => {
                      setDetail(null);
                      actions.surDeclarer(detail);
                    }}
                  >
                    {detail.signaleeTerminee ? "Pièces jointes" : "Déclarer les travaux terminés"}
                  </Button>
                </div>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
