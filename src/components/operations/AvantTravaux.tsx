/** Points à traiter avant travaux et dates prévues d'une opération. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { messageErreur } from "@/lib/erreurs";
import {
  POINTS_SYSTEMATIQUES,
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
import {
  enregistrerPlanning,
  enregistrerPoint,
  getPreparationTravaux,
  supprimerPoint,
} from "@/lib/psp/chantier.functions";
import { cn } from "@/lib/utils";

export const CLE_PREPARATION = ["preparation-travaux"] as const;
const SUJET_LIBRE = "libre";

export function usePreparationTravaux() {
  const lire = useServerFn(getPreparationTravaux);
  return useQuery({
    queryKey: CLE_PREPARATION,
    queryFn: () => lire(),
    staleTime: 60_000,
    retry: 1,
  });
}

/** Exécute une écriture, puis recharge les points, dates et devis reçus. */
export function useActionPreparation() {
  const queryClient = useQueryClient();
  const [enCours, setEnCours] = useState(false);
  const agir = async (action: () => Promise<unknown>, ok?: string): Promise<boolean> => {
    setEnCours(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: CLE_PREPARATION });
      if (ok) toast.success(ok);
      return true;
    } catch (e) {
      toast.error(messageErreur(e).texte);
      return false;
    } finally {
      setEnCours(false);
    }
  };
  return { agir, enCours };
}

export function ListeAlertes({ alertes }: { alertes: AlerteChantier[] }) {
  return (
    <ul className="space-y-0.5 text-xs">
      {alertes.map((a) => (
        <li
          key={`${a.cle}-${a.texte}`}
          className={cn(
            "flex items-start gap-1",
            a.niveau === "urgent" ? "font-medium text-destructive" : "text-warning-text",
          )}
        >
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span>
            {a.niveau === "urgent" ? <span className="sr-only">Urgent : </span> : null}
            {a.texte}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Dates de début et de fin, enregistrées à la sortie du champ. */
export function DatesTravaux({
  pspLigneId,
  planning,
}: {
  pspLigneId: string;
  planning: PlanningOperation | null;
}) {
  const enregistrer = useServerFn(enregistrerPlanning);
  const { agir } = useActionPreparation();
  const [debut, setDebut] = useState(planning?.debut_prevu ?? "");
  const [fin, setFin] = useState(planning?.fin_prevue ?? "");
  const incoherent = !!debut && !!fin && fin < debut;
  const sauver = () => {
    if (incoherent) return;
    if (debut === (planning?.debut_prevu ?? "") && fin === (planning?.fin_prevue ?? "")) return;
    void agir(() => enregistrer({ data: { pspLigneId, debut: debut || null, fin: fin || null } }));
  };
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      <span className="text-muted-foreground">du</span>
      <Input
        type="date"
        aria-label="Début prévu des travaux"
        value={debut}
        onChange={(e) => setDebut(e.target.value)}
        onBlur={sauver}
        className="h-8 w-[8.25rem] px-2 text-xs"
      />
      <span className="text-muted-foreground">au</span>
      <Input
        type="date"
        aria-label="Fin prévue des travaux"
        value={fin}
        min={debut || undefined}
        onChange={(e) => setFin(e.target.value)}
        onBlur={sauver}
        aria-invalid={incoherent}
        className="h-8 w-[8.25rem] px-2 text-xs"
      />
      {incoherent ? (
        <span className="w-full text-destructive">La fin doit suivre le début.</span>
      ) : null}
    </div>
  );
}

function LignePoint({
  pspLigneId,
  cle,
  libelle,
  point,
}: {
  pspLigneId: string;
  cle: string;
  libelle: string | null;
  point: PointAvantTravaux | null;
}) {
  const enregistrer = useServerFn(enregistrerPoint);
  const supprimer = useServerFn(supprimerPoint);
  const { agir, enCours } = useActionPreparation();
  const [note, setNote] = useState(point?.note ?? "");
  const nom = libellePoint(cle, libelle);
  const sauver = (champs: { statut?: StatutPoint; echeance?: string | null; note?: string }) =>
    void agir(() =>
      enregistrer({
        data: { pspLigneIds: [pspLigneId], cle, statut: point?.statut ?? "a_faire", ...champs },
      }),
    );
  return (
    <li className="grid gap-2 px-3 py-2 sm:grid-cols-[1fr_8.5rem_9rem_2rem] sm:items-center">
      <span className="text-sm font-medium">{nom}</span>
      <Select
        value={point?.statut ?? ""}
        disabled={enCours}
        onValueChange={(v) => sauver({ statut: v as StatutPoint })}
      >
        <SelectTrigger
          aria-label={`État : ${nom}`}
          className={cn("h-8 text-xs", !point && "border-warning/60 text-warning-text")}
        >
          <SelectValue placeholder="À vérifier" />
        </SelectTrigger>
        <SelectContent>
          {STATUTS_POINT.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUT_POINT_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        type="date"
        aria-label={`Échéance : ${nom}`}
        title="Échéance (facultatif)"
        defaultValue={point?.echeance ?? ""}
        onBlur={(e) => {
          if (e.target.value !== (point?.echeance ?? ""))
            sauver({ echeance: e.target.value || null });
        }}
        className="h-8 text-xs"
      />
      {POINTS_SYSTEMATIQUES.includes(cle) ? (
        <span />
      ) : (
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={enCours}
          aria-label={`Retirer : ${nom}`}
          onClick={() => void agir(() => supprimer({ data: { pspLigneId, cle } }))}
        >
          <Trash2 className="size-3.5" />
        </Button>
      )}
      <Input
        aria-label={`Note : ${nom}`}
        placeholder="Note : qui, quel document, quel numéro…"
        value={note}
        maxLength={2000}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          if (note.trim() !== (point?.note ?? "")) sauver({ note });
        }}
        className="h-8 text-xs sm:col-span-4"
      />
    </li>
  );
}

export default function AvantTravaux({ pspLigneId }: { pspLigneId: string }) {
  const { data, error } = usePreparationTravaux();
  const enregistrer = useServerFn(enregistrerPoint);
  const { agir, enCours } = useActionPreparation();
  const [type, setType] = useState("");
  const [sujet, setSujet] = useState("");

  if (error) return <p className="text-xs text-destructive">{messageErreur(error).texte}</p>;
  if (!data) return <p className="text-xs text-muted-foreground">Chargement…</p>;
  if (!data.disponible)
    return (
      <p className="text-xs text-muted-foreground">
        La base de données attend une mise à jour pour ce suivi.
      </p>
    );
  const points = pointsDeOperation(data.points.filter((p) => p.psp_ligne_id === pspLigneId));
  const planning = data.planning.find((p) => p.psp_ligne_id === pspLigneId) ?? null;
  const restants = TYPES_POINT.filter((t) => !points.some((p) => p.cle === t.cle));
  const ajouter = async () => {
    const libre = type === SUJET_LIBRE;
    const ok = await agir(() =>
      enregistrer({
        data: {
          pspLigneIds: [pspLigneId],
          cle: libre ? crypto.randomUUID() : type,
          statut: "a_faire",
          ...(libre ? { libelle: sujet } : {}),
        },
      }),
    );
    if (ok) {
      setType("");
      setSujet("");
    }
  };
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-xs text-muted-foreground">Travaux prévus</p>
        <DatesTravaux
          key={`${planning?.debut_prevu}|${planning?.fin_prevue}`}
          pspLigneId={pspLigneId}
          planning={planning}
        />
      </div>
      <ul className="divide-y rounded-lg border">
        {points.map((p) => (
          <LignePoint key={p.cle} pspLigneId={pspLigneId} {...p} />
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="h-8 w-64 text-xs" aria-label="Ajouter un point à traiter">
            <SelectValue placeholder="Ajouter un point à traiter…" />
          </SelectTrigger>
          <SelectContent>
            {restants.map((t) => (
              <SelectItem key={t.cle} value={t.cle}>
                {t.label}
              </SelectItem>
            ))}
            <SelectItem value={SUJET_LIBRE}>Autre sujet spécifique</SelectItem>
          </SelectContent>
        </Select>
        {type === SUJET_LIBRE ? (
          <Input
            value={sujet}
            maxLength={200}
            onChange={(e) => setSujet(e.target.value)}
            aria-label="Sujet spécifique"
            placeholder="Sujet à traiter avant les travaux"
            className="h-8 min-w-52 flex-1 text-xs"
          />
        ) : null}
        <Button
          size="sm"
          variant="outline"
          disabled={enCours || !type || (type === SUJET_LIBRE && !sujet.trim())}
          onClick={() => void ajouter()}
        >
          <Plus className="size-3.5" /> Ajouter
        </Button>
      </div>
    </div>
  );
}
