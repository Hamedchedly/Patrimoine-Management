import { Segments } from "@/components/commun/Segments";

/** Vues de la programmation. « reports » : anciennes lignes non commandées (lecture seule). */
export type ModeAffichage = "tranche" | "charge" | "detail" | "reports";

const MODES: { valeur: ModeAffichage; label: string }[] = [
  { valeur: "detail", label: "Toutes les lignes" },
  { valeur: "tranche", label: "Par tranche" },
  { valeur: "charge", label: "Par chargé de clientèle" },
  { valeur: "reports", label: "Reports des années passées" },
];

export default function PspGroupingSelector({
  mode,
  onChange,
}: {
  mode: ModeAffichage;
  onChange: (mode: ModeAffichage) => void;
}) {
  return <Segments label="Vue" valeur={mode} options={MODES} surChange={onChange} />;
}
