import type { PspCategorie } from "@/lib/psp/prep";
import { cn } from "@/lib/utils";

/**
 * Badge de la catégorie budgétaire « C » (GE / GT / CP) — mêmes couleurs que le
 * Dashboard travaux existant : GT bleu, GE teal, CP orange.
 */
export default function PspSecteurBadge({
  categorie,
  className,
}: {
  categorie: PspCategorie;
  className?: string;
}) {
  const styles: Record<PspCategorie, string> = {
    GE: "bg-success/10 text-success border-success/30",
    GT: "bg-primary/10 text-primary border-primary/40",
    CP: "bg-warning/15 text-warning-text border-warning/40",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-xs font-semibold leading-none",
        styles[categorie],
        className,
      )}
    >
      {categorie}
    </span>
  );
}
