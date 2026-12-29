import { CalendarClock, History } from "lucide-react";

import type { Repere } from "@/lib/travaux/indicateurs";

/** Pictogrammes « travaux récents » et « travaux prévus » ; pâlis quand ils viennent de la tranche. */
export function RepereTravaux({
  repere,
  exercice,
}: {
  repere?: Repere | undefined;
  exercice: number;
}) {
  if (!repere) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 align-middle">
      {repere.passe !== null ? (
        <Picto
          libelle={`Travaux récents (dernier : ${repere.passe})${repere.passeViaTranche ? ", sur la tranche" : ""}`}
          className={`bg-info/10 text-info ${repere.passeViaTranche ? "opacity-50" : ""}`}
        >
          <History className="size-3.5" aria-hidden />
        </Picto>
      ) : null}
      {repere.prevu ? (
        <Picto
          libelle={`Travaux prévus en ${exercice}${repere.prevuViaTranche ? ", sur la tranche" : ""}`}
          className={`bg-warning/15 text-warning-text ${repere.prevuViaTranche ? "opacity-50" : ""}`}
        >
          <CalendarClock className="size-3.5" aria-hidden />
        </Picto>
      ) : null}
    </span>
  );
}

export function LegendeReperes({ exercice }: { exercice: number }) {
  const exemple = {
    passe: exercice - 1,
    prevu: true,
    passeViaTranche: false,
    prevuViaTranche: false,
  };
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <RepereTravaux repere={{ ...exemple, prevu: false }} exercice={exercice} />
        Travaux ces 5 dernières années
      </span>
      <span className="flex items-center gap-1.5">
        <RepereTravaux repere={{ ...exemple, passe: null }} exercice={exercice} />
        Travaux prévus en {exercice}
      </span>
      <span>Pictogramme pâle : travaux portant sur toute la tranche.</span>
    </p>
  );
}

function Picto({
  libelle,
  className,
  children,
}: {
  libelle: string;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={libelle}
      className={`inline-flex size-5.5 items-center justify-center rounded ${className}`}
    >
      {children}
      <span className="sr-only">{libelle}</span>
    </span>
  );
}
