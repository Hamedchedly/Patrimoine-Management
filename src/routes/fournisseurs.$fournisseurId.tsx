import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import FicheFournisseur, {
  VUES_FOURNISSEUR,
  type RechercheFicheFournisseur,
} from "@/components/fournisseurs/FicheFournisseur";
import { Button } from "@/components/ui/button";
import {
  LISTE_FOURNISSEURS_SEARCH_VIDE,
  type ListeFournisseursSearch,
} from "@/routes/fournisseurs.index";

type RechercheFiche = RechercheFicheFournisseur & {
  cmd: string | undefined;
  annee: number | undefined;
};

export const Route = createFileRoute("/fournisseurs/$fournisseurId")({
  // Param `?cmd=<commandeId>` (fiche commande en overlay) et `?annee=` (KPI).
  // `?vue=` : onglet de la fiche (commandes par défaut).
  validateSearch: (s: Record<string, unknown>): RechercheFiche => {
    const vue = VUES_FOURNISSEUR.find((v) => v === s["vue"]);
    return {
      ...(vue ? { vue } : {}),
      cmd: typeof s["cmd"] === "string" ? s["cmd"] : undefined,
      annee:
        typeof s["annee"] === "number" || typeof s["annee"] === "string"
          ? Number(s["annee"])
          : undefined,
    };
  },
  head: () => ({
    meta: [{ title: "Fiche fournisseur" }],
  }),
  component: Page,
});

function Page() {
  const { fournisseurId } = Route.useParams();
  const recherche = Route.useSearch();
  const navigate = Route.useNavigate();
  // P0-2 : filtres/tri de la liste persistés par /fournisseurs (retour contextuel).
  const retourListeSearch = useMemo<ListeFournisseursSearch>(() => {
    try {
      const raw = sessionStorage.getItem("pat-s11:fournisseurs:liste");
      if (raw) return { ...LISTE_FOURNISSEURS_SEARCH_VIDE, ...(JSON.parse(raw) as object) };
    } catch {
      // stockage indisponible / corrompu : liste vierge.
    }
    return LISTE_FOURNISSEURS_SEARCH_VIDE;
  }, []);
  return (
    <FicheFournisseur
      fournisseurId={fournisseurId}
      recherche={recherche}
      surRecherche={(patch, replace = false) =>
        void navigate({ search: (prev) => ({ ...prev, ...patch }), replace })
      }
      retour={
        <Button asChild variant="outline">
          <Link to="/fournisseurs" search={retourListeSearch}>
            Tous les fournisseurs
          </Link>
        </Button>
      }
    />
  );
}
