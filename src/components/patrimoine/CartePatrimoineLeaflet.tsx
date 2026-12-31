import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CircleMarker, Tooltip } from "react-leaflet";

import LeafletMapShell from "@/components/map/LeafletMapShell";
import { cleAdresse, entreeDe, type LotItem } from "@/lib/adresses";
import { getAdressesGeo } from "@/lib/geo/functions";
import type { Lieu } from "@/lib/patrimoine.arbre";
import { adressesDeVille, agregerPatrimoineHome } from "@/lib/patrimoine.home";

type Repere = {
  cle: string;
  position: [number, number];
  titre: string;
  detail: string;
  rayon: number;
  /** Fait partie du lieu affiché ; les autres repères ne servent que de contexte. */
  dedans: boolean;
  cible: Lieu;
};

/** Villes du secteur, puis adresses de la ville ; un clic ouvre le lieu dans l'arborescence. */
export default function CartePatrimoineLeaflet({
  lots,
  lieu,
  surChoix,
}: {
  lots: LotItem[];
  lieu: Lieu;
  surChoix: (lieu: Lieu) => void;
}) {
  const lireGeo = useServerFn(getAdressesGeo);
  const geo = useQuery({
    queryKey: ["adresses-geo"],
    queryFn: () => lireGeo(),
    staleTime: 1000 * 60 * 30,
  });
  const carte = useMemo(() => agregerPatrimoineHome(lots, geo.data ?? []), [lots, geo.data]);
  const { ville, tranche, rue } = lieu;

  const reperes = useMemo((): Repere[] => {
    if (!ville) {
      const max = Math.max(1, ...carte.villes.map((v) => v.lots + v.garages));
      return carte.villes.map((v) => ({
        cle: v.ville,
        position: [v.lat / v.n, v.lng / v.n],
        titre: v.ville,
        detail: `${v.tranches} tranche${v.tranches > 1 ? "s" : ""}, ${v.lots + v.garages} lots`,
        rayon: 8 + 14 * Math.sqrt((v.lots + v.garages) / max),
        dedans: true,
        cible: { ville: v.ville },
      }));
    }
    const points = new Map((geo.data ?? []).map((g) => [g.cle, g]));
    const choisie = rue ? cleAdresse(entreeDe(rue), ville) : null;
    return adressesDeVille(carte.adresses, ville).map((a) => {
      const p = points.get(a.cle)!;
      const code = a.tranches.some((t) => t.code === tranche) ? tranche! : a.tranche;
      return {
        cle: a.cle,
        position: [p.lat!, p.lng!],
        titre: a.adresse,
        detail: `Tranche ${code}, ${a.lots + a.garages} lots`,
        rayon: a.cle === choisie ? 10 : 7,
        dedans: choisie
          ? a.cle === choisie
          : !tranche || a.tranches.some((t) => t.code === tranche),
        cible: { ville, tranche: code, rue: a.rue },
      };
    });
  }, [carte, geo.data, ville, tranche, rue]);

  const cadre = useMemo(() => reperes.filter((r) => r.dedans).map((r) => r.position), [reperes]);
  const message = geo.isLoading
    ? "Chargement des positions…"
    : geo.error
      ? "Les positions n'ont pas pu être lues."
      : cadre.length === 0
        ? "Ce lieu n'a pas encore de position connue."
        : null;

  return (
    <div className="h-72">
      <LeafletMapShell
        points={cadre}
        zoom={15}
        overlay={
          message ? (
            <p
              role="status"
              className="absolute inset-x-3 bottom-3 z-[1000] rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground"
            >
              {message}
            </p>
          ) : null
        }
      >
        {[...reperes]
          .sort((a, b) => Number(a.dedans) - Number(b.dedans))
          .map((r) => (
            <CircleMarker
              // Leaflet garde le style d'origine d'un repère : la clé change avec son rôle.
              key={`${r.cle}-${r.dedans}-${r.rayon}`}
              center={r.position}
              radius={r.dedans ? r.rayon : 5}
              pathOptions={
                r.dedans
                  ? { color: "#fff", weight: 2, fillColor: "#256f67", fillOpacity: 0.9 }
                  : { color: "#fff", weight: 1, fillColor: "#7b8798", fillOpacity: 0.75 }
              }
              eventHandlers={{ click: () => surChoix(r.cible) }}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                <span className="block font-semibold">{r.titre}</span>
                {r.detail}
              </Tooltip>
            </CircleMarker>
          ))}
      </LeafletMapShell>
    </div>
  );
}
