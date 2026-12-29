import { useState } from "react";
import { ChevronRight } from "lucide-react";

import { CarteChiffre } from "@/components/commun/Indicateurs";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import { PSP_ANNEES, kpiGlobal, type PspAnnee, type PspOperation } from "@/lib/psp/prep";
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
}: {
  operations: PspOperation[];
  anneesFiltre: PspAnnee[];
  onToggleAnnee: (a: PspAnnee) => void;
  enveloppes: EnveloppeMap;
  onOuvrirEnveloppes: () => void;
  figee: boolean;
}) {
  const [ouverte, setOuverte] = useState<PspAnnee | null>(null);
  const kpi = kpiGlobal(operations);
  const budget = budgetDisponibleTotalReel(enveloppes);
  const ecart = budget - kpi.programme;
  const programmePar = programmeParAnneeCategorie(operations);

  return (
    <section aria-label="Budget de la préparation" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CarteChiffre
          label="Enveloppes sur 5 ans"
          valeur={budget > 0 ? money0(budget) : "À définir"}
        />
        <CarteChiffre label="Programmé" valeur={money0(kpi.programme)} />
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
