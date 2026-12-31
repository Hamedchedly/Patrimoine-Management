import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, ListTree, MapPin } from "lucide-react";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatErreur } from "@/components/commun/Etats";
import { CarteChiffre } from "@/components/commun/Indicateurs";
import ASemaine from "@/components/pilotage/ASemaine";
import ChiffresDuJour from "@/components/pilotage/ChiffresDuJour";
import IndicesExercice from "@/components/pilotage/Indices";
import Notes from "@/components/pilotage/Notes";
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
    const adresses = new Set(lots.map((l) => `${rueDe(l.adresse)}|${l.ville ?? ""}`));
    const villes = new Set(lots.map((l) => l.ville).filter(Boolean));
    return {
      adresses: adresses.size,
      villes: villes.size,
      lots: lots.length,
      logements: lots.filter((l) => isLogement(l.type_lot)).length,
    };
  }, [lots]);
  const chiffre = (v: number) => (data ? nombre(v) : "…");

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Vue d'ensemble"
        subtitle="Votre budget en bref, ce qui vous attend cette semaine, le planning."
      >
        <Button asChild variant="outline">
          <Link to="/adresses">
            <ListTree className="size-4" /> Voir toutes les adresses
          </Link>
        </Button>
      </PageHeader>

      <main className={cn(LARGEUR_PAGE.normale, "space-y-4 py-4")}>
        <IndicesExercice annee={exercice} versBudget />
        <ChiffresDuJour annee={exercice} />
        <div id="a-faire">
          <ASemaine choix={exercice} />
        </div>
        <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
          <PlanningPeriode annee={exercice} />
          <Notes />
        </div>
        <section className="grid gap-3 xl:grid-cols-[2fr_1fr]">
          {error ? (
            <EtatErreur
              titre="Impossible de charger le patrimoine"
              erreur={error}
              surReessayer={() => void refetch()}
            />
          ) : isPending ? (
            <div
              role="status"
              className="flex h-[420px] animate-pulse items-center justify-center rounded-lg border bg-card text-sm text-muted-foreground"
            >
              Chargement de la carte…
            </div>
          ) : (
            <PatrimoineHomeMap lots={lots} />
          )}

          <div className="space-y-3 self-start">
            <Link to="/adresses" className="grid grid-cols-2 gap-3">
              <CarteChiffre label="Villes" valeur={chiffre(totaux.villes)} />
              <CarteChiffre label="Adresses" valeur={chiffre(totaux.adresses)} />
              <CarteChiffre label="Lots" valeur={chiffre(totaux.lots)} />
              <CarteChiffre label="Logements" valeur={chiffre(totaux.logements)} />
            </Link>
            <div className="rounded-lg border bg-card">
              <h2 className="border-b px-4 py-3 text-sm font-semibold">Dernières adresses vues</h2>
              {recents.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  Les adresses que vous ouvrez apparaîtront ici.
                </p>
              ) : (
                <ul className="divide-y">
                  {recents.map((r) => (
                    <li key={`${r.rue}|${r.ville}`}>
                      <Link
                        to="/adresses"
                        search={{ q: r.rue, ville: r.ville }}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
                      >
                        <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{r.rue}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {r.ville} · {r.lots} lots
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
