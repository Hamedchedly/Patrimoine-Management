/**
 * Vue d'ensemble de l'accueil : recherche et filtres, chiffres de l'exercice, budget par année,
 * statuts et corps d'état. Chaque chiffre ouvre la liste des lignes qu'il additionne.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Search, X } from "lucide-react";

import DetailLignes, { type Detail } from "@/components/pilotage/DetailLignes";
import { EtatChargement, EtatErreur } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money0 } from "@/lib/formats";
import { getVillesGeo, type VilleGeo } from "@/lib/geo/functions";
import { groupeDeLigne, type LigneOperation } from "@/lib/kanban/lignes";
import { GROUPES_KANBAN } from "@/lib/kanban/view";
import {
  correspond,
  filtrerLignes,
  lignesAnalyse,
  parAnnee,
  type AnneeAnalyse,
  type Mesure,
} from "@/lib/pilotage/analyse";
import {
  CATEGORIES,
  nomCorpsEtat,
  prevuReelParCorpsEtat,
  type Categorie,
} from "@/lib/pilotage/ensemble";
import type { LigneRegistreAnnuel } from "@/lib/psp/suivi.view";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";
import { totaliser } from "@/lib/travaux/suivi.stats";
import { cn } from "@/lib/utils";

// Trois teintes vérifiées pour le daltonisme (ordre fixe).
const COULEURS = { GE: "#3979c7", GT: "#c98a1e", CP: "#8a5cc2" } as const;
const MESURES: Array<{ valeur: Mesure; label: string }> = [
  { valeur: "budget", label: "Prévu" },
  { valeur: "engage", label: "Engagé" },
  { valeur: "paye", label: "Payé" },
];
const CHAMP = "h-9 rounded-md border bg-card px-2 text-sm";

const enMilliers = (v: number) => `${Math.round(v / 1000).toLocaleString("fr-FR")} k€`;

export default function VueDEnsemble({
  choix,
  setChoix,
}: {
  choix: number | undefined;
  setChoix: (annee: number) => void;
}) {
  const { exercice, registre, parId, toutes, lignesRegistre } = useLignesOperations(choix);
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
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const [ville, setVille] = useState<string | null>(null);
  const [mesure, setMesure] = useState<Mesure>("budget");
  const [detail, setDetail] = useState<Detail | null>(null);

  const lignes = useMemo(
    () => lignesAnalyse(budget.data, villesGeo.data),
    [budget.data, villesGeo.data],
  );
  const filtrees = useMemo(
    () => filtrerLignes(lignes, { texte, categorie, ville }),
    [lignes, texte, categorie, ville],
  );
  const annees = useMemo(() => parAnnee(filtrees, mesure), [filtrees, mesure]);
  const toutesAnnees = useMemo(
    () => [...new Set(lignes.map((l) => l.annee))].sort((a, b) => a - b),
    [lignes],
  );
  const villes = useMemo(
    () =>
      [...new Set(lignes.flatMap((l) => (l.ville ? [l.ville] : [])))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [lignes],
  );
  const annee = choix ?? exercice ?? undefined;
  const duExercice = useMemo(() => filtrees.filter((l) => l.annee === annee), [filtrees, annee]);

  const statuts = useMemo(() => {
    const commandes = new Map(
      (lignesRegistre as LigneRegistreAnnuel[]).map((l) => [l.id, l.commande?.nature_analytique]),
    );
    const retenue = (l: LigneOperation) =>
      (!categorie ||
        (parId.get(l.key)?.identite.categorie ?? commandes.get(l.key.replace(/^cmd:/, ""))) ===
          categorie) &&
      (!ville || correspond(ville, [l.ville])) &&
      correspond(texte, [l.nature, l.corps_etat, l.entreprise, l.tranche, l.adresse, l.ville]);
    const retenues = toutes.filter(retenue);
    return GROUPES_KANBAN.map((g) => {
      const duGroupe = retenues.filter((l) => groupeDeLigne(l) === g.code);
      return {
        ...g,
        nombre: duGroupe.length,
        montant: duGroupe.reduce((s, l) => s + (l.montant ?? 0), 0),
      };
    });
  }, [toutes, lignesRegistre, parId, categorie, ville, texte]);

  if (budget.error)
    return (
      <EtatErreur
        titre="Impossible de charger le budget"
        erreur={budget.error}
        surReessayer={() => void budget.refetch()}
      />
    );
  if (!budget.data || !registre.data || !annee)
    return <EtatChargement libelle="Chargement de la vue d'ensemble…" lignes={4} />;

  const total = totaliser(duExercice);
  const prevuReel = prevuReelParCorpsEtat(duExercice as unknown as LigneRegistreAnnuel[], 12);
  const maxStatut = Math.max(1, ...statuts.map((s) => s.nombre));
  const maxCorps = Math.max(1, ...prevuReel.map((l) => Math.max(l.prevu, l.engage)));
  const filtre = texte !== "" || categorie !== null || ville !== null;
  const voir = (titre: string, liste = duExercice) => setDetail({ titre, lignes: liste });

  return (
    <section aria-label="Vue d'ensemble" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Rechercher des travaux</span>
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            placeholder="Rechercher un travail, une entreprise, une tranche, une adresse…"
            className="h-9 pl-8"
          />
        </label>
        <select
          aria-label="Année"
          className={CHAMP}
          value={annee}
          onChange={(e) => setChoix(Number(e.target.value))}
        >
          {[...new Set([...toutesAnnees, annee])].sort().map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          aria-label="Catégorie"
          className={CHAMP}
          value={categorie ?? ""}
          onChange={(e) => setCategorie((e.target.value || null) as Categorie | null)}
        >
          <option value="">Toutes catégories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Ville"
          className={CHAMP}
          value={ville ?? ""}
          onChange={(e) => setVille(e.target.value || null)}
        >
          <option value="">Toutes les villes</option>
          {villes.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        {filtre ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTexte("");
              setCategorie(null);
              setVille(null);
            }}
          >
            <X className="size-4" /> Effacer
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            voir(filtre ? "Résultats, toutes années" : "Toutes les lignes, toutes années", filtrees)
          }
        >
          Voir {filtrees.length} ligne{filtrees.length > 1 ? "s" : ""}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            ["Prévu", total.budget, duExercice],
            ["Engagé", total.engage, duExercice.filter((l) => (l.engage ?? 0) !== 0)],
            ["Payé", total.facture, duExercice.filter((l) => (l.paye ?? 0) !== 0)],
            [
              "Reste à facturer",
              total.reste,
              duExercice.filter((l) => (l.engage ?? 0) - (l.paye ?? 0) > 0),
            ],
          ] as const
        ).map(([libelle, valeur, liste]) => (
          <button
            key={libelle}
            type="button"
            onClick={() => voir(`${libelle} ${annee}`, [...liste])}
            className="rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary"
          >
            <span className="block text-xs text-muted-foreground">
              {libelle} {annee}
            </span>
            <span className="tabnum block text-2xl font-semibold">{money0(valeur)}</span>
          </button>
        ))}
      </div>

      <Bloc
        titre="Budget par année"
        aside={
          <Segments
            label="Montant affiché"
            valeur={mesure}
            surChange={(v) => setMesure(v as Mesure)}
            options={MESURES}
          />
        }
      >
        <Colonnes
          annees={annees}
          choisie={annee}
          surAnnee={setChoix}
          surSegment={(a, c) =>
            voir(
              `${c} ${a}`,
              filtrees.filter((l) => l.annee === a && l.categorie === c),
            )
          }
        />
      </Bloc>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[2fr_3fr]">
        <Bloc titre={`Opérations ${exercice} par statut`}>
          <ul className="space-y-1">
            {statuts.map((s) => (
              <li key={s.code}>
                <Link
                  to="/operations"
                  search={{ exercice: exercice ?? undefined, etat: s.code }}
                  className="block rounded-md px-1 py-1.5 hover:bg-muted"
                >
                  <span className="flex justify-between gap-2 text-sm">
                    <span>{s.label}</span>
                    <span className="tabnum text-muted-foreground">
                      <span className="font-semibold text-foreground">{s.nombre}</span> ·{" "}
                      {money0(s.montant)}
                    </span>
                  </span>
                  <span className="mt-1 block h-2 rounded-r bg-muted" aria-hidden>
                    <span
                      className="block h-2 rounded-r bg-primary"
                      style={{ width: `${(s.nombre / maxStatut) * 100}%` }}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bloc>
        <Bloc
          titre={`Prévu et engagé ${annee} par corps d'état`}
          aside={
            <span className="flex gap-3 text-xs text-muted-foreground">
              <Legende couleur="var(--border)" texte="Prévu" />
              <Legende couleur="var(--primary)" texte="Engagé" />
              <Legende couleur="var(--destructive)" texte="Au-delà" />
            </span>
          }
        >
          {prevuReel.length === 0 ? (
            <p className="text-sm text-muted-foreground">Rien de prévu ni d'engagé.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-x-8 gap-y-1 md:grid-cols-2">
              {prevuReel.map((l) => {
                const dans = Math.min(l.engage, l.prevu);
                const audela = Math.max(0, l.engage - l.prevu);
                const autres = l.libelle.startsWith("Autres (");
                return (
                  <li key={l.libelle}>
                    <button
                      type="button"
                      disabled={autres}
                      onClick={() =>
                        voir(
                          `${l.libelle} ${annee}`,
                          duExercice.filter((x) => nomCorpsEtat(x.corps_etat) === l.libelle),
                        )
                      }
                      className="block w-full rounded-md px-1 py-1 text-left enabled:hover:bg-muted"
                    >
                      <span className="flex justify-between gap-2 text-sm">
                        <span className="truncate">{l.libelle}</span>
                        <span className="tabnum shrink-0 text-xs text-muted-foreground">
                          {money0(l.engage)} sur {money0(l.prevu)}
                        </span>
                      </span>
                      <span className="relative mt-1 block h-2.5" aria-hidden>
                        <span
                          className="absolute inset-y-0 left-0 rounded-r bg-border"
                          style={{ width: `${(l.prevu / maxCorps) * 100}%` }}
                        />
                        <span
                          className="absolute inset-y-0.5 left-0 bg-primary"
                          style={{ width: `${(dans / maxCorps) * 100}%` }}
                        />
                        {audela > 0 ? (
                          <span
                            className="absolute inset-y-0.5 rounded-r bg-destructive"
                            style={{
                              left: `${(l.prevu / maxCorps) * 100}%`,
                              width: `${(audela / maxCorps) * 100}%`,
                            }}
                          />
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Bloc>
      </div>
      <DetailLignes detail={detail} onFermer={() => setDetail(null)} />
    </section>
  );
}

function Colonnes({
  annees,
  choisie,
  surAnnee,
  surSegment,
}: {
  annees: AnneeAnalyse[];
  choisie: number;
  surAnnee: (annee: number) => void;
  surSegment: (annee: number, categorie: Categorie) => void;
}) {
  const [survol, setSurvol] = useState<string | null>(null);
  const max = Math.max(1, ...annees.map((a) => a.total));
  if (annees.length === 0)
    return <p className="text-sm text-muted-foreground">Aucune ligne ne correspond.</p>;
  return (
    <>
      <p className="mb-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        {CATEGORIES.map((c) => (
          <Legende key={c} couleur={COULEURS[c]} texte={c} />
        ))}
        <span className="ml-auto" aria-live="polite">
          {survol ?? "Cliquez une couleur pour voir les lignes."}
        </span>
      </p>
      <div className="flex h-64 items-end gap-2 border-b sm:gap-4">
        {annees.map((a) => (
          <div key={a.annee} className="flex h-full flex-1 flex-col items-center justify-end">
            <span className="tabnum mb-1 text-xs font-medium">{enMilliers(a.total)}</span>
            <div
              className={cn(
                "flex w-full max-w-20 flex-col-reverse gap-0.5",
                a.annee !== choisie && "opacity-60 hover:opacity-100",
              )}
              style={{ height: `${(a.total / max) * 88}%` }}
            >
              {CATEGORIES.map((c) =>
                a[c] > 0 ? (
                  <button
                    key={c}
                    type="button"
                    aria-label={`${a.annee}, ${c} : ${money0(a[c])}`}
                    onMouseEnter={() => setSurvol(`${a.annee}, ${c} : ${money0(a[c])}`)}
                    onFocus={() => setSurvol(`${a.annee}, ${c} : ${money0(a[c])}`)}
                    onMouseLeave={() => setSurvol(null)}
                    onClick={() => surSegment(a.annee, c)}
                    className="min-h-1 cursor-pointer last:rounded-t hover:brightness-110"
                    style={{ flexGrow: a[c], flexBasis: 0, backgroundColor: COULEURS[c] }}
                  />
                ) : null,
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2 text-center text-xs sm:gap-4">
        {annees.map((a) => (
          <button
            key={a.annee}
            type="button"
            aria-pressed={a.annee === choisie}
            onClick={() => surAnnee(a.annee)}
            className={cn(
              "flex-1 rounded-md py-1 hover:bg-muted",
              a.annee === choisie
                ? "bg-muted font-semibold text-foreground"
                : "text-muted-foreground",
            )}
          >
            {a.annee}
          </button>
        ))}
      </div>
    </>
  );
}

function Legende({ couleur, texte }: { couleur: string; texte: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ backgroundColor: couleur }} aria-hidden />
      {texte}
    </span>
  );
}

function Bloc({
  titre,
  aside,
  children,
}: {
  titre: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="rounded-xl border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titre}</h3>
        {aside}
      </header>
      {children}
    </article>
  );
}
