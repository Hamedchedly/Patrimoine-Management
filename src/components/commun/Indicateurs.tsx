/** Indicateurs communs : carte chiffre, barre empilée, bloc Engagé / Payé / Reste. */
import type { ReactNode } from "react";

import { money0 } from "@/lib/formats";
import { cn } from "@/lib/utils";

export function CarteChiffre({
  label,
  valeur,
  note,
  ton = "neutre",
}: {
  label: string;
  valeur: ReactNode;
  note?: ReactNode;
  ton?: "neutre" | "succes" | "alerte" | "danger";
}) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "tabnum mt-0.5 text-xl font-semibold",
          ton === "succes" && "text-success",
          ton === "alerte" && "text-warning-text",
          ton === "danger" && "text-destructive",
        )}
      >
        {valeur}
      </p>
      {note ? <p className="mt-0.5 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export type SegmentBarre = { label: string; valeur: number; couleur: string };

/** Barre empilée avec sa légende chiffrée (la couleur n'est jamais seule à informer). */
export function BarreEmpilee({
  titre,
  total,
  segments,
  format = (v) => String(v),
}: {
  titre: string;
  total?: string;
  segments: SegmentBarre[];
  format?: (v: number) => string;
}) {
  const somme = segments.reduce((s, x) => s + Math.max(0, x.valeur), 0);
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
        {titre}
        {total ? (
          <span className="tabnum text-base font-semibold text-foreground">{total}</span>
        ) : null}
      </p>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        {somme > 0
          ? segments.map((s) =>
              s.valeur > 0 ? (
                <div
                  key={s.label}
                  style={{ width: `${(s.valeur / somme) * 100}%`, backgroundColor: s.couleur }}
                />
              ) : null,
            )
          : null}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: s.couleur }}
              aria-hidden
            />
            <span className="text-muted-foreground">{s.label}</span>
            <span className="tabnum font-medium">{format(s.valeur)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type KpiExercice = {
  totalOperations: number;
  budgetProgramme: number;
  engage: number;
  paye: number;
  travauxEnCours: number;
  terminees: number;
  devisSans: number;
  devisAttente: number;
  devisRecus: number;
};

/** Budget, travaux et devis d'un exercice : même calcul et même forme partout. */
export function KpiOperations({ kpi }: { kpi: KpiExercice }) {
  const reste = kpi.budgetProgramme - kpi.engage;
  const autres = Math.max(0, kpi.totalOperations - kpi.travauxEnCours - kpi.terminees);
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <BarreEmpilee
        titre="Budget programmé"
        total={kpi.budgetProgramme > 0 ? money0(kpi.budgetProgramme) : "À définir"}
        format={money0}
        segments={[
          { label: "Payé", valeur: kpi.paye, couleur: "var(--success)" },
          {
            label: "Engagé non payé",
            valeur: Math.max(0, kpi.engage - kpi.paye),
            couleur: "var(--primary)",
          },
          {
            label: reste < 0 ? "Dépassement" : "Reste",
            valeur: Math.abs(reste),
            couleur: reste < 0 ? "var(--destructive)" : "var(--border)",
          },
        ]}
      />
      <BarreEmpilee
        titre="Travaux"
        total={`${kpi.totalOperations} opérations`}
        segments={[
          { label: "Terminés", valeur: kpi.terminees, couleur: "var(--success)" },
          { label: "En cours", valeur: kpi.travauxEnCours, couleur: "var(--primary)" },
          { label: "Pas commencés", valeur: autres, couleur: "var(--border)" },
        ]}
      />
      <BarreEmpilee
        titre="Devis des opérations sans commande"
        total={String(kpi.devisSans + kpi.devisAttente + kpi.devisRecus)}
        segments={[
          { label: "À demander", valeur: kpi.devisSans, couleur: "var(--destructive)" },
          { label: "Demandés", valeur: kpi.devisAttente, couleur: "var(--warning)" },
          { label: "Reçus", valeur: kpi.devisRecus, couleur: "var(--success)" },
        ]}
      />
    </div>
  );
}
