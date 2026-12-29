import { useState } from "react";
import { ChevronRight, Lock, LockOpen } from "lucide-react";

import { CarteChiffre } from "@/components/commun/Indicateurs";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import {
  tranchesGardees,
  type ReferenceFigee,
  type TranchesGardees,
} from "@/lib/psp/annees.figees";
import {
  ANNEES_PSP_OFFICIEL,
  PSP_ANNEES,
  kpiGlobal,
  type PspAnnee,
  type PspOperation,
} from "@/lib/psp/prep";
import {
  budgetDisponibleParAnnee,
  budgetDisponibleTotalReel,
  programmeParAnneeCategorie,
  type EnveloppeMap,
} from "@/lib/psp/prep.v7";
import { cn } from "@/lib/utils";

const CATEGORIES = ["GT", "GE", "CP"] as const;

/** « Reste 12 000 € », « Dépassement 3 000 € » ou rien sans enveloppe. */
function Ecart({ enveloppe, programme }: { enveloppe: number; programme: number }) {
  if (enveloppe <= 0) return <span className="text-muted-foreground">Enveloppe à définir</span>;
  const ecart = enveloppe - programme;
  return (
    <span className={cn("tabnum font-medium", ecart < 0 ? "text-destructive" : "text-success")}>
      {ecart < 0 ? `Dépassement ${money0(-ecart)}` : `Reste ${money0(ecart)}`}
    </span>
  );
}

function Barre({ enveloppe, programme }: { enveloppe: number; programme: number }) {
  const part = enveloppe > 0 ? Math.min(1, programme / enveloppe) : 0;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
      <div
        className={cn(
          "h-full rounded-full",
          programme > enveloppe && enveloppe > 0 ? "bg-destructive" : "bg-primary",
        )}
        style={{ width: `${part * 100}%` }}
      />
    </div>
  );
}

/** « 28 tranches sur 30 gardées », avec le détail de celles qui sont sorties. */
function Gardees({ annee, etat }: { annee: number; etat: TranchesGardees }) {
  const [ouvert, setOuvert] = useState(false);
  const mouvements = etat.sorties.length + etat.entrees.length;
  return (
    <div className="mt-1 text-xs">
      <span className={etat.sorties.length > 0 ? "text-warning-text" : "text-muted-foreground"}>
        {etat.gardees} tranches gardées sur {etat.total} depuis le verrouillage
      </span>
      {mouvements > 0 ? (
        <button
          type="button"
          className="ml-2 cursor-pointer font-medium text-primary hover:underline"
          aria-expanded={ouvert}
          onClick={() => setOuvert((o) => !o)}
        >
          {ouvert ? "Masquer" : "Voir ce qui a bougé"}
        </button>
      ) : null}
      {ouvert ? (
        <ul className="mt-1 space-y-1">
          {etat.sorties.map((s) => (
            <li key={s.tranche}>
              <strong>Tranche {s.tranche}</strong>, sortie de {annee}. {s.operations.join(" ; ")}
            </li>
          ))}
          {etat.entrees.length > 0 ? (
            <li>
              <strong>Ajoutées en {annee} :</strong> {etat.entrees.join(", ")}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

const GRILLE =
  "grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 md:grid-cols-[7rem_10rem_10rem_minmax(6rem,1fr)_12rem_auto]";

/**
 * Budget de la préparation : totaux, puis une ligne par année, dépliable par catégorie.
 * Cocher une année filtre le tableau (cumulable), sans rien modifier.
 */
export default function PspKpi({
  operations,
  anneesFiltre,
  onToggleAnnee,
  enveloppes,
  onOuvrirEnveloppes,
  figee,
  anneesFigees,
  reference,
  onFiger,
}: {
  operations: PspOperation[];
  anneesFiltre: PspAnnee[];
  onToggleAnnee: (a: PspAnnee) => void;
  enveloppes: EnveloppeMap;
  onOuvrirEnveloppes: () => void;
  figee: boolean;
  /** Années verrouillées ; null si la base ne gère pas encore le verrou. */
  anneesFigees: number[] | null;
  /** Programmation telle qu'elle était au dernier verrouillage. */
  reference: ReferenceFigee | null;
  onFiger: (annee: number, figer: boolean) => void;
}) {
  const [ouverte, setOuverte] = useState<PspAnnee | null>(null);
  const kpi = kpiGlobal(operations);
  const budget = budgetDisponibleTotalReel(enveloppes);
  const programmeOfficiel = ANNEES_PSP_OFFICIEL.reduce(
    (s, a) => s + (kpi.parAnnee[String(a)] ?? 0),
    0,
  );
  const ecart = budget - programmeOfficiel;
  const programmePar = programmeParAnneeCategorie(operations);

  return (
    <section aria-label="Budget de la préparation" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CarteChiffre
          label="Enveloppes sur 5 ans"
          valeur={budget > 0 ? money0(budget) : "À définir"}
        />
        <CarteChiffre label="Programmé" valeur={money0(programmeOfficiel)} />
        <CarteChiffre
          label={ecart < 0 && budget > 0 ? "Dépassement" : "Reste à programmer"}
          valeur={budget > 0 ? money0(Math.abs(ecart)) : "À définir"}
          ton={budget <= 0 ? "neutre" : ecart < 0 ? "danger" : "succes"}
        />
        <CarteChiffre label="Opérations" valeur={kpi.nbOperations} />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
          <h2 className="text-sm font-semibold">Budget par année</h2>
          <Button variant="ghost" size="sm" onClick={onOuvrirEnveloppes} disabled={figee}>
            Modifier les enveloppes
          </Button>
        </div>
        <ul className="divide-y">
          {PSP_ANNEES.map((annee) => {
            const actif = anneesFiltre.includes(annee);
            const programme = kpi.parAnnee[String(annee)] ?? 0;
            const enveloppe = budgetDisponibleParAnnee(annee, enveloppes);
            const deplie = ouverte === annee;
            const verrou = anneesFigees?.includes(annee) ?? false;
            const gardees = verrou ? null : tranchesGardees(reference, operations, annee);
            return (
              <li key={annee} className={cn("px-4 py-2 text-sm", actif && "bg-primary/5")}>
                <div className={GRILLE}>
                  <label className="flex cursor-pointer items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={actif}
                      onChange={() => onToggleAnnee(annee)}
                      className="size-4 cursor-pointer accent-primary"
                      aria-label={`Filtrer le tableau sur ${annee}`}
                    />
                    <span className="tabnum">{annee}</span>
                    {verrou ? (
                      <Lock className="size-3.5 text-muted-foreground" aria-label="Année figée" />
                    ) : null}
                  </label>
                  <span className="tabnum text-right md:text-left">
                    {money0(programme)}
                    <span className="hidden text-muted-foreground md:inline"> programmés</span>
                  </span>
                  <span className="tabnum hidden text-muted-foreground md:block">
                    {enveloppe > 0 ? `sur ${money0(enveloppe)}` : ""}
                  </span>
                  <div className="hidden md:block">
                    <Barre enveloppe={enveloppe} programme={programme} />
                  </div>
                  <span className="col-span-2 col-start-1 row-start-2 text-xs md:col-span-1 md:col-start-auto md:row-start-auto md:text-right md:text-sm">
                    <Ecart enveloppe={enveloppe} programme={programme} />
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-expanded={deplie}
                    aria-label={`Détail ${annee} par catégorie`}
                    onClick={() => setOuverte(deplie ? null : annee)}
                  >
                    <ChevronRight
                      className={cn("size-4 transition-transform", deplie && "rotate-90")}
                    />
                  </Button>
                </div>
                {gardees && gardees.total > 0 ? <Gardees annee={annee} etat={gardees} /> : null}
                {annee > ANNEES_PSP_OFFICIEL[ANNEES_PSP_OFFICIEL.length - 1]! ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    À préparer. Cette année n'entre ni dans les totaux sur 5 ans, ni dans l'export.
                  </p>
                ) : null}
                {deplie && anneesFigees && !figee && annee <= ANNEES_PSP_OFFICIEL.at(-1)! ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                    <p className="text-muted-foreground">
                      {verrou
                        ? "Année figée : les montants et les tranches ne bougent plus. Les devis, les dates et les commandes continuent."
                        : "Figer l'année bloque ses montants et ses tranches. Les autres années restent ajustables."}
                    </p>
                    <Button size="sm" variant="outline" onClick={() => onFiger(annee, !verrou)}>
                      {verrou ? <LockOpen className="size-4" /> : <Lock className="size-4" />}
                      {verrou ? `Libérer ${annee}` : `Figer ${annee}`}
                    </Button>
                  </div>
                ) : null}
                {deplie ? (
                  <div className="mt-2 grid gap-4 border-t pt-3 pb-1 sm:grid-cols-3">
                    {CATEGORIES.map((cat) => {
                      const env = enveloppes[`${annee}|${cat}`] ?? 0;
                      const prog = programmePar[`${annee}|${cat}`] ?? 0;
                      return (
                        <div key={cat} className="space-y-1 text-xs">
                          <p className="flex justify-between gap-2">
                            <span className="font-semibold">{cat}</span>
                            <span className="tabnum">
                              {money0(prog)}
                              {env > 0 ? ` sur ${money0(env)}` : ""}
                            </span>
                          </p>
                          <Barre enveloppe={env} programme={prog} />
                          <Ecart enveloppe={env} programme={prog} />
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
