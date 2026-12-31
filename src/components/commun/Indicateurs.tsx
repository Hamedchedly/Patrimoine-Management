/** Indicateurs communs : carte chiffre, barre empilée, bloc Engagé / Payé / Reste. */
import type { CSSProperties, ReactNode } from "react";

import type { KpiExercice } from "@/lib/kanban/lignes";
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
    <div className="rounded-lg border bg-card px-4 py-3">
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

export type Chiffre = {
  label: string;
  valeur: ReactNode;
  note?: ReactNode;
  danger?: boolean;
};

/** Chiffres d'une page réunis en un seul bandeau : cinq au plus, une ligne sur ordinateur. */
export function BandeauChiffres({
  chiffres,
  className,
}: {
  chiffres: Chiffre[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-px bg-border sm:grid-cols-[repeat(var(--n),minmax(0,1fr))]",
        chiffres.length % 2 === 1 && "[&>:last-child]:max-sm:col-span-2",
        className,
      )}
      style={{ "--n": chiffres.length } as CSSProperties}
    >
      {chiffres.map((c) => (
        <div key={c.label} className="bg-card px-4 py-2.5">
          <dt className="text-xs text-muted-foreground">{c.label}</dt>
          <dd>
            <span
              className={cn("tabnum block text-base font-semibold", c.danger && "text-destructive")}
            >
              {c.valeur}
            </span>
            {c.note ? <span className="block text-xs text-muted-foreground">{c.note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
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
    <div className="px-4 py-3">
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

/** Budget, travaux et devis d'un exercice : même calcul et même forme partout. */
export function KpiOperations({ kpi }: { kpi: KpiExercice }) {
  const reste = kpi.budget - kpi.engage;
  const autres = Math.max(0, kpi.totalOperations - kpi.enCours - kpi.terminees);
  return (
    <div className="grid divide-y overflow-hidden rounded-lg border bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
      <BarreEmpilee
        titre="Budget programmé"
        total={kpi.budget > 0 ? money0(kpi.budget) : "À définir"}
        format={money0}
        segments={[
          { label: "Facturé", valeur: kpi.facture, couleur: "var(--success)" },
          {
            label: "Reste à facturer",
            valeur: kpi.reste,
            couleur: "var(--primary)",
          },
          {
            label: reste < 0 ? "Dépassement" : "Reste à engager",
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
          { label: "Commandés ou en cours", valeur: kpi.enCours, couleur: "var(--primary)" },
          { label: "Pas commencés", valeur: autres, couleur: "var(--border)" },
        ]}
      />
      <BarreEmpilee
        titre="Devis des opérations à commander"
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
