/** Où en sont les opérations : en cours, devis attendus, à relancer, reçus. */
import { Link } from "@tanstack/react-router";

import { useSemaine } from "@/components/pilotage/useSemaine";
import { groupeDeLigne } from "@/lib/kanban/lignes";

export default function ChiffresDuJour({ annee }: { annee: number | undefined }) {
  const { exercice, toutes, preparation, nbRelances } = useSemaine(annee);
  const nb = (f: (l: (typeof toutes)[number]) => boolean) => toutes.filter(f).length;
  const chiffres = [
    {
      label: "Opérations en cours",
      valeur: nb((l) => groupeDeLigne(l) === "commande_travaux"),
      search: { etat: "commande_travaux" as const },
    },
    {
      label: "Devis attendus",
      valeur: nb((l) => l.colonne === "demande_devis"),
      search: { vue: "campagne" as const },
    },
    { label: "Devis à relancer", valeur: nbRelances, search: null },
    {
      label: "Devis reçus à enregistrer",
      valeur: preparation.data?.devisRecus.length ?? 0,
      search: { vue: "devis-recus" as const },
    },
  ];
  const classe = "rounded-lg border bg-card p-3 text-left";
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {chiffres.map((c) => {
        const contenu = (
          <>
            <span className="block text-xs text-muted-foreground">{c.label}</span>
            <span className="tabnum block text-2xl font-semibold">{c.valeur}</span>
          </>
        );
        return c.search ? (
          <Link
            key={c.label}
            to="/operations"
            search={{ exercice: exercice ?? undefined, ...c.search }}
            className={`${classe} hover:border-primary`}
          >
            {contenu}
          </Link>
        ) : (
          // Les relances se préparent dans « À faire cette semaine », juste en dessous.
          <a key={c.label} href="#a-faire" className={`${classe} hover:border-primary`}>
            {contenu}
          </a>
        );
      })}
    </div>
  );
}
