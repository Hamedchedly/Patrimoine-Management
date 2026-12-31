import { createFileRoute } from "@tanstack/react-router";

import OperationsPage, {
  VUES_OPERATIONS,
  type RechercheOperations,
} from "@/components/operations/OperationsPage";
import { GROUPES_KANBAN } from "@/lib/kanban/view";
import { PASTILLES } from "@/lib/pilotage/pastille";

const texte = (v: unknown): string | undefined =>
  (typeof v === "string" && v) || typeof v === "number" ? String(v) : undefined;

export const Route = createFileRoute("/operations")({
  validateSearch: (s: Record<string, unknown>): RechercheOperations => {
    const annee = Number(s["exercice"]);
    return {
      vue: VUES_OPERATIONS.find((v) => v === s["vue"]),
      exercice: annee >= 2000 && annee <= 2100 ? annee : undefined,
      etat: GROUPES_KANBAN.find((g) => g.code === s["etat"])?.code,
      q: texte(s["q"]),
      cc: texte(s["cc"]),
      ville: texte(s["ville"]),
      corps: texte(s["corps"]),
      entreprise: texte(s["entreprise"]),
      suivi: PASTILLES.find((p) => p.code === s["suivi"])?.code,
      op: texte(s["op"]),
      creer: s["creer"] === true || s["creer"] === "true" ? true : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Opérations · Patrimoine S11" },
      { name: "description", content: "Suivi des opérations, du devis à la fin des travaux." },
    ],
  }),
  component: Page,
});

function Page() {
  const recherche = Route.useSearch();
  const naviguer = Route.useNavigate();
  return (
    <OperationsPage
      recherche={recherche}
      surRecherche={(patch) =>
        void naviguer({ search: (s) => ({ ...s, ...patch }), replace: !("vue" in patch) })
      }
    />
  );
}
