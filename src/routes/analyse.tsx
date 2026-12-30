/** Analyse du patrimoine : où part le budget (villes, tranches, adresses, métiers, entreprises). */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatChargement, EtatErreur } from "@/components/commun/Etats";
import DetailLignes, { type Detail } from "@/components/pilotage/DetailLignes";
import { Button } from "@/components/ui/button";
import { ChampRecherche } from "@/components/commun/ChampRecherche";
import { money0 } from "@/lib/formats";
import { getVillesGeo, type VilleGeo } from "@/lib/geo/functions";
import {
  filtrerLignes,
  lignesAnalyse,
  regrouper,
  totalAnalyse,
  type Groupe,
} from "@/lib/pilotage/analyse";
import { CATEGORIES, nomCorpsEtat, type Categorie } from "@/lib/pilotage/ensemble";
import { suggestions } from "@/lib/pilotage/suggestions";
import { CATEGORIES_A_PART, type CategorieAPart } from "@/lib/travaux/suivi.stats";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";

export const Route = createFileRoute("/analyse")({
  head: () => ({ meta: [{ title: "Analyse · Patrimoine S11" }] }),
  component: AnalysePage,
});

const CHAMP = "h-9 rounded-md border bg-card px-2 text-sm";
type Choix = { ville?: string; tranche?: string; corps?: string; entreprise?: string };

function AnalysePage() {
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
  });
  const fetchVilles = useServerFn(getVillesGeo);
  const villesGeo = useQuery<VilleGeo[]>({
    queryKey: ["villes-geo"],
    queryFn: () => fetchVilles(),
    staleTime: 1000 * 60 * 30,
  });

  const [texte, setTexte] = useState("");
  const [annee, setAnnee] = useState<number | null>(null);
  const [categorie, setCategorie] = useState<Categorie | CategorieAPart | null>(null);
  const [choix, setChoix] = useState<Choix>({});
  const [detail, setDetail] = useState<Detail | null>(null);

  const lignes = useMemo(
    () => lignesAnalyse(budget.data, villesGeo.data),
    [budget.data, villesGeo.data],
  );
  const annees = useMemo(
    () => [...new Set(lignes.map((l) => l.annee))].sort((a, b) => a - b),
    [lignes],
  );
  const propositions = useMemo(
    () =>
      suggestions([
        ...lignes.map((l): [string, string | null] => ["Ville", l.ville]),
        ...lignes.map((l): [string, string | null] => ["Tranche", l.tranche]),
        ...lignes.map((l): [string, string | null] => ["Entreprise", l.entreprise]),
        ...lignes.map((l): [string, string | null] => ["Corps d'état", l.corps_etat]),
        ...lignes.map((l): [string, string | null] => ["Adresse", l.adresse]),
        ...lignes.map((l): [string, string | null] => ["Travaux", l.libelle]),
        ...lignes.map((l): [string, string | null] => ["Commande", l.numero_commande]),
      ]),
    [lignes],
  );
  const filtrees = useMemo(
    () =>
      filtrerLignes(lignes, { texte, categorie }).filter(
        (l) =>
          (!annee || l.annee === annee) &&
          (!choix.ville || l.ville === choix.ville) &&
          (!choix.tranche || l.tranche === choix.tranche) &&
          (!choix.corps || nomCorpsEtat(l.corps_etat) === choix.corps) &&
          (!choix.entreprise || l.entreprise === choix.entreprise),
      ),
    [lignes, texte, categorie, annee, choix],
  );
  const vues = useMemo(() => {
    const logements = new Map(
      (budget.data?.tranchesDetails ?? []).map((t) => [t.code, t.nb_logements ?? 0]),
    );
    return {
      total: totalAnalyse(filtrees),
      villes: regrouper(filtrees, (l) => l.ville),
      tranches: regrouper(filtrees, (l) => l.tranche),
      corps: regrouper(filtrees, (l) => nomCorpsEtat(l.corps_etat)),
      entreprises: regrouper(
        filtrees.filter((l) => l.entreprise),
        (l) => l.entreprise,
      ),
      adresses: regrouper(filtrees, (l) =>
        l.adresse ? `${l.adresse}${l.ville ? `, ${l.ville}` : ""}` : null,
      ),
      logements,
    };
  }, [filtrees, budget.data]);

  const nbLogements = vues.tranches.reduce((s, t) => s + (vues.logements.get(t.cle) ?? 0), 0);
  const anneesVues = useMemo(
    () => [...new Set(filtrees.map((l) => l.annee))].sort((a, b) => a - b),
    [filtrees],
  );
  const poser = (patch: Choix) => setChoix((c) => ({ ...c, ...patch }));
  const actifs = Object.entries(choix).filter(([, v]) => v) as Array<[keyof Choix, string]>;
  const filtre = actifs.length > 0 || texte !== "" || annee !== null || categorie !== null;

  return (
    <div className="pb-12">
      <PageHeader
        largeur="large"
        title="Analyse"
        subtitle="Cliquez une ville, une tranche ou un métier pour filtrer toute la page."
      />
      <main className={`${LARGEUR_PAGE.large} space-y-4 pt-4`}>
        {budget.error ? (
          <EtatErreur
            titre="Impossible de charger l'analyse"
            erreur={budget.error}
            surReessayer={() => void budget.refetch()}
          />
        ) : !budget.data ? (
          <EtatChargement libelle="Chargement de l'analyse…" lignes={5} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
              <ChampRecherche
                className="min-w-56 flex-1"
                label="Rechercher"
                placeholder="Rechercher un travail, une entreprise, une tranche, une adresse…"
                valeur={texte}
                surChange={setTexte}
                propositions={propositions}
              />
              <select
                aria-label="Année"
                className={CHAMP}
                value={annee ?? ""}
                onChange={(e) => setAnnee(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Toutes les années</option>
                {annees.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <select
                aria-label="Catégorie"
                className={CHAMP}
                value={categorie ?? ""}
                onChange={(e) =>
                  setCategorie((e.target.value || null) as Categorie | CategorieAPart | null)
                }
              >
                <option value="">Toutes catégories</option>
                {[...CATEGORIES, ...CATEGORIES_A_PART].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {actifs.map(([cle, valeur]) => (
                <Button
                  key={cle}
                  variant="secondary"
                  size="sm"
                  onClick={() => poser({ [cle]: undefined })}
                  aria-label={`Retirer le filtre ${valeur}`}
                >
                  {valeur} <X className="size-3.5" />
                </Button>
              ))}
              {filtre ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTexte("");
                    setAnnee(null);
                    setCategorie(null);
                    setChoix({});
                  }}
                >
                  Effacer
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDetail({ titre: "Lignes filtrées", lignes: filtrees })}
              >
                Voir {filtrees.length} lignes
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Chiffre libelle="Engagé" valeur={money0(vues.total.engage)} />
              <Chiffre libelle="Prévu" valeur={money0(vues.total.budget)} />
              <Chiffre libelle="Travaux" valeur={String(filtrees.length)} />
              <Chiffre
                libelle="Adresses concernées"
                valeur={String(vues.adresses.filter((a) => a.cle !== "Non renseigné").length)}
              />
              <Chiffre
                libelle="Engagé par logement"
                valeur={nbLogements ? money0(vues.total.engage / nbLogements) : "—"}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-4">
              <Barres
                titre="Par ville"
                groupes={vues.villes}
                surClic={(v) => poser({ ville: v })}
              />
              <Barres
                titre="Par tranche"
                groupes={vues.tranches}
                surClic={(v) => poser({ tranche: v })}
                detail={(g) => {
                  const n = vues.logements.get(g.cle);
                  return n ? `${money0(g.engage / n)} par logement` : undefined;
                }}
              />
              <Barres
                titre="Par corps d'état"
                groupes={vues.corps}
                surClic={(v) => poser({ corps: v })}
              />
              <Barres
                titre="Par entreprise"
                groupes={vues.entreprises}
                surClic={(v) => poser({ entreprise: v })}
              />
            </div>

            <Adresses
              groupes={vues.adresses}
              annees={anneesVues}
              surClic={(g) => setDetail({ titre: g.cle, lignes: g.lignes })}
            />
          </>
        )}
        <DetailLignes detail={detail} onFermer={() => setDetail(null)} />
      </main>
    </div>
  );
}

function Chiffre({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{libelle}</p>
      <p className="tabnum text-2xl font-semibold">{valeur}</p>
    </div>
  );
}

const APERCU = 8;

/** Barres horizontales de l'engagé ; le prévu reste lisible au survol. */
function Barres({
  titre,
  groupes,
  surClic,
  detail,
}: {
  titre: string;
  groupes: Groupe[];
  surClic: (cle: string) => void;
  detail?: (g: Groupe) => string | undefined;
}) {
  const [tout, setTout] = useState(false);
  const max = Math.max(1, ...groupes.map((g) => g.engage));
  return (
    <section aria-label={titre} className="rounded-xl border bg-card p-4">
      <h2 className="mb-2 text-sm font-semibold">{titre}</h2>
      {groupes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune ligne.</p>
      ) : (
        <ul className="space-y-1">
          {groupes.slice(0, tout ? groupes.length : APERCU).map((g) => (
            <li key={g.cle}>
              <button
                type="button"
                disabled={g.cle === "Non renseigné"}
                onClick={() => surClic(g.cle)}
                title={`${g.lignes.length} lignes, prévu ${money0(g.budget)}, engagé ${money0(g.engage)}`}
                className="block w-full rounded-md px-1 py-1 text-left enabled:cursor-pointer enabled:hover:bg-muted"
              >
                <span className="flex justify-between gap-2 text-sm">
                  <span className="truncate">{g.cle}</span>
                  <span className="tabnum shrink-0 font-medium">{money0(g.engage)}</span>
                </span>
                {detail?.(g) ? (
                  <span className="tabnum block text-xs text-muted-foreground">{detail(g)}</span>
                ) : null}
                <span className="mt-1 block h-2 rounded-r bg-muted" aria-hidden>
                  <span
                    className="block h-2 rounded-r bg-primary"
                    style={{ width: `${(Math.max(0, g.engage) / max) * 100}%` }}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {groupes.length > APERCU ? (
        <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => setTout(!tout)}>
          {tout ? "Réduire" : `Voir les ${groupes.length}`}
        </Button>
      ) : null}
    </section>
  );
}

/** Adresses et année par année : plus la case est foncée, plus on y a engagé. */
function Adresses({
  groupes,
  annees,
  surClic,
}: {
  groupes: Groupe[];
  annees: number[];
  surClic: (g: Groupe) => void;
}) {
  const [limite, setLimite] = useState(20);
  const liste = groupes.filter((g) => g.cle !== "Non renseigné");
  const max = Math.max(1, ...liste.flatMap((g) => [...g.annees.values()]));
  return (
    <section aria-label="Par adresse" className="overflow-x-auto rounded-xl border bg-card">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">
        Par adresse, engagé année par année
      </h2>
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="px-4 py-2 text-left font-medium">Adresse</th>
            {annees.map((a) => (
              <th key={a} className="px-2 py-2 text-right font-medium">
                {a}
              </th>
            ))}
            <th className="px-2 py-2 text-right font-medium">Travaux</th>
            <th className="px-4 py-2 text-right font-medium">Engagé</th>
          </tr>
        </thead>
        <tbody>
          {liste.slice(0, limite).map((g) => (
            <tr key={g.cle} className="border-b last:border-b-0 hover:bg-muted/50">
              <td className="px-4 py-1.5">
                <button
                  type="button"
                  className="cursor-pointer text-left hover:underline"
                  onClick={() => surClic(g)}
                >
                  {g.cle}
                </button>
              </td>
              {annees.map((a) => {
                const v = g.annees.get(a);
                const force = v && v > 0 ? 8 + (v / max) * 42 : 0;
                return (
                  <td
                    key={a}
                    className="tabnum px-2 py-1.5 text-right text-xs"
                    style={
                      force
                        ? {
                            backgroundColor: `color-mix(in srgb, var(--primary) ${force}%, transparent)`,
                          }
                        : undefined
                    }
                  >
                    {v === undefined ? "" : money0(v)}
                  </td>
                );
              })}
              <td className="tabnum px-2 py-1.5 text-right">{g.lignes.length}</td>
              <td className="tabnum px-4 py-1.5 text-right font-medium">{money0(g.engage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {liste.length > limite ? (
        <Button variant="ghost" className="w-full" onClick={() => setLimite((n) => n + 40)}>
          Afficher la suite ({liste.length - limite})
        </Button>
      ) : null}
    </section>
  );
}
