import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ListTree, MapPin } from "lucide-react";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatErreur } from "@/components/commun/Etats";
import ActionsPrioritaires from "@/components/pilotage/ActionsPrioritaires";
import BandeauFinancier from "@/components/pilotage/BandeauFinancier";
import DernieresOperations from "@/components/pilotage/DernieresOperations";
import EtatOperations from "@/components/pilotage/EtatOperations";
import { ActiviteRecente, Echeances } from "@/components/pilotage/ListeReperes";
import Notes from "@/components/pilotage/Notes";
import Panneau, { LIEN_PANNEAU } from "@/components/pilotage/Panneau";
import PlanningPeriode from "@/components/pilotage/PlanningPeriode";
import { PatrimoineHomeMap } from "@/components/map/PatrimoineHomeMap";
import { Button } from "@/components/ui/button";
import { loadRecents, rueDe, type LotItem, type RecentAdresse } from "@/lib/adresses";
import { isLogement } from "@/lib/isis";
import { getPatrimoine } from "@/lib/isis/functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { exercice?: number | undefined } => {
    const annee = Number(s["exercice"]);
    return annee >= 2000 && annee <= 2100 ? { exercice: annee } : {};
  },
  head: () => ({
    meta: [
      { title: "Vue d'ensemble · Patrimoine S11" },
      {
        name: "description",
        content: "Carte des bâtiments gérés et dernières adresses consultées.",
      },
      { property: "og:title", content: "Vue d'ensemble · Patrimoine S11" },
      {
        property: "og:description",
        content: "Carte des bâtiments gérés et dernières adresses consultées.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const nombre = (v: number) => v.toLocaleString("fr-FR");

function Index() {
  const fetchPatrimoine = useServerFn(getPatrimoine);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["patrimoine"],
    queryFn: () => fetchPatrimoine(),
  });

  const { exercice } = Route.useSearch();
  const [recents, setRecents] = useState<RecentAdresse[]>([]);
  useEffect(() => setRecents(loadRecents()), []);

  const lots = useMemo(() => (data?.lots ?? []) as LotItem[], [data?.lots]);

  const totaux = useMemo(() => {
    const rues = new Set(lots.map((l) => `${rueDe(l.adresse)}|${l.ville ?? ""}`));
    const villes = new Set(lots.map((l) => l.ville).filter(Boolean));
    return {
      rues: rues.size,
      villes: villes.size,
      lots: lots.length,
      logements: lots.filter((l) => isLogement(l.type_lot)).length,
    };
  }, [lots]);
  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Vue d'ensemble"
        subtitle="Ce qui reste à engager, ce qui attend une décision, ce qui arrive."
      >
        <Button asChild variant="outline">
          <Link to="/adresses">
            <ListTree className="size-4" /> Voir toutes les adresses
          </Link>
        </Button>
      </PageHeader>

      <main className={cn(LARGEUR_PAGE.normale, "space-y-4 py-4")}>
        <BandeauFinancier annee={exercice} />
        <EtatOperations annee={exercice} />
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <ActionsPrioritaires annee={exercice} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1">
            <Echeances annee={exercice} />
            <Notes />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <PlanningPeriode annee={exercice} />
          <Panneau
            titre="Patrimoine"
            action={
              <Link to="/adresses" className={LIEN_PANNEAU}>
                {data
                  ? `${nombre(totaux.villes)} villes, ${nombre(totaux.rues)} rues, ${nombre(totaux.lots)} lots dont ${nombre(totaux.logements)} logements`
                  : "Voir les adresses"}
              </Link>
            }
          >
            {error ? (
              <EtatErreur
                titre="Impossible de charger le patrimoine"
                erreur={error}
                surReessayer={() => void refetch()}
                className="m-4"
              />
            ) : isPending ? (
              <div
                role="status"
                className="flex h-[420px] animate-pulse items-center justify-center text-sm text-muted-foreground"
              >
                Chargement de la carte…
              </div>
            ) : (
              // La carte garde son propre cadre ailleurs ; ici le panneau en tient lieu.
              <div className="[&>div]:rounded-none [&>div]:border-0">
                <PatrimoineHomeMap lots={lots} />
              </div>
            )}
            {recents.length ? (
              <nav
                aria-label="Dernières adresses vues"
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 text-sm"
              >
                <span className="text-xs text-muted-foreground">Vues récemment</span>
                {recents.map((r) => (
                  <Link
                    key={`${r.rue}|${r.ville}`}
                    to="/adresses"
                    search={{ q: r.rue, ville: r.ville }}
                    title={`${r.ville}, ${r.lots} lots`}
                    className="inline-flex max-w-56 items-center gap-1 hover:underline"
                  >
                    <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">{r.rue}</span>
                  </Link>
                ))}
              </nav>
            ) : null}
          </Panneau>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <DernieresOperations annee={exercice} />
          <ActiviteRecente annee={exercice} />
        </div>
      </main>
    </div>
  );
}
