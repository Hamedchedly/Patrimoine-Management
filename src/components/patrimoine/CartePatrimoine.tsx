/** Carte du lieu affiché : chargée à part, Leaflet ne fonctionne que dans le navigateur. */
import { lazy, Suspense } from "react";
import { useHydrated } from "@tanstack/react-router";

import type { LotItem } from "@/lib/adresses";
import type { Lieu } from "@/lib/patrimoine.arbre";

const Leaflet = lazy(() => import("@/components/patrimoine/CartePatrimoineLeaflet"));

export default function CartePatrimoine(props: {
  lots: LotItem[];
  lieu: Lieu;
  surChoix: (lieu: Lieu) => void;
}) {
  const pret = useHydrated();
  const attente = (
    <div className="h-72 animate-pulse bg-muted" aria-label="Chargement de la carte" />
  );
  return pret ? (
    <Suspense fallback={attente}>
      <Leaflet {...props} />
    </Suspense>
  ) : (
    attente
  );
}
