/**
 * Tableau de bord du budget : recherche et filtres, évolution par exercice, répartition et
 * statuts. Chaque chiffre ouvre la liste des lignes qu'il additionne.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

import DetailLignes, { type Detail } from "@/components/pilotage/DetailLignes";
import { EtatChargement, EtatErreur } from "@/components/commun/Etats";
import { ChampRecherche } from "@/components/commun/ChampRecherche";
import { Segments } from "@/components/commun/Segments";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { Button } from "@/components/ui/button";
import { exerciceCourant } from "@/lib/dates";
import { money0 } from "@/lib/formats";
import { getVillesGeo, type VilleGeo } from "@/lib/geo/functions";
import { groupeDeLigne, type LigneOperation } from "@/lib/kanban/lignes";
import { GROUPES_KANBAN } from "@/lib/kanban/view";
import {
  avancement,
  correspond,
  filtrerLignes,
  lignesAnalyse,
  parAnnee,
  parExercice,
  type AnneeAnalyse,
  type Exercice,
  type LigneAnalyse,
  type Avancement,
  type Mesure,
} from "@/lib/pilotage/analyse";
import { CATEGORIES, nomCorpsEtat, prevuReelPar, type Categorie } from "@/lib/pilotage/ensemble";
import { suggestions } from "@/lib/pilotage/suggestions";
import type { LigneRegistreAnnuel } from "@/lib/psp/suivi.view";
import {
  CATEGORIES_A_PART,
  categorieAPart,
  cleBudget,
  type CategorieAPart,
} from "@/lib/travaux/suivi.stats";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";
import { cn } from "@/lib/utils";

// Trois teintes vérifiées pour le daltonisme (ordre fixe).
const COULEURS = { GE: "#3979c7", GT: "#c98a1e", CP: "#8a5cc2" } as const;
const MESURES: Array<{ valeur: Mesure | "tout"; label: string }> = [
  { valeur: "tout", label: "Comparer" },
  { valeur: "budget", label: "Prévu" },
  { valeur: "engage", label: "Engagé" },
  { valeur: "paye", label: "Payé" },
];
/** Prévu, engagé, payé : mêmes teintes que la jauge du bandeau financier. */
const SERIES = [
  {
    cle: "budget",
    label: "Prévu",
    couleur: "color-mix(in srgb, var(--muted-foreground) 35%, var(--card))",
  },
  {
    cle: "engage",
    label: "Engagé",
    couleur: "color-mix(in srgb, var(--primary) 45%, var(--card))",
  },
  { cle: "paye", label: "Payé", couleur: "var(--primary)" },
] as const;
const AXES = [
  { valeur: "ville", label: "Ville", de: (l: LigneAnalyse) => l.ville ?? "Ville inconnue" },
  { valeur: "nature", label: "Nature", de: (l: LigneAnalyse) => l.categorie ?? "Sans nature" },
  { valeur: "tranche", label: "Tranche", de: (l: LigneAnalyse) => l.tranche ?? "Sans tranche" },
  { valeur: "corps", label: "Corps d'état", de: (l: LigneAnalyse) => nomCorpsEtat(l.corps_etat) },
] as const;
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
  const [categorie, setCategorie] = useState<Categorie | CategorieAPart | null>(null);
  const [ville, setVille] = useState<string | null>(null);
  const [mesure, setMesure] = useState<Mesure | "tout">("tout");
  const [axe, setAxe] = useState<(typeof AXES)[number]["valeur"]>("ville");
  const [detail, setDetail] = useState<Detail | null>(null);

  const lignes = useMemo(
    () => lignesAnalyse(budget.data, villesGeo.data),
    [budget.data, villesGeo.data],
  );
  const filtrees = useMemo(
    () => filtrerLignes(lignes, { texte, categorie, ville }),
    [lignes, texte, categorie, ville],
  );
  const annees = useMemo(
    () => parAnnee(filtrees, mesure === "tout" ? "budget" : mesure),
    [filtrees, mesure],
  );
  const exercices = useMemo(() => parExercice(filtrees), [filtrees]);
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
  const annee = choix ?? exerciceCourant();
  const duExercice = useMemo(() => filtrees.filter((l) => l.annee === annee), [filtrees, annee]);

  const statuts = useMemo(() => {
    const commandes = new Map(
      (lignesRegistre as LigneRegistreAnnuel[]).map((l) => [l.id, l.commande?.nature_analytique]),
    );
    const nature = (l: LigneOperation) =>
      parId.get(l.key)?.identite.categorie ?? commandes.get(l.key.replace(/^cmd:/, ""));
    const retenue = (l: LigneOperation) =>
      (!categorie ||
        (categorieAPart({
          descriptif: l.kind === "cmd" ? l.nature : null,
          nature_analytique: nature(l) ?? null,
        }) ?? nature(l)) === categorie) &&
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
  if (!budget.data || !registre.data)
    return <EtatChargement libelle="Chargement de la vue d'ensemble…" lignes={4} />;

  const cleDe = AXES.find((a) => a.valeur === axe)!.de;
  const prevuReel = prevuReelPar(
    duExercice.filter((l) => !l.apart),
    cleDe,
    12,
  );
  const horsProg = duExercice.filter((l) => !l.apart && !cleBudget(l));
  const engageHors = horsProg.reduce((s, l) => s + (l.engage ?? 0), 0);
  const maxStatut = Math.max(1, ...statuts.map((s) => s.nombre));
  const maxCorps = Math.max(1, ...prevuReel.map((l) => Math.max(l.prevu, l.engage)));
  const filtre = texte !== "" || categorie !== null || ville !== null;
  const voir = (titre: string, liste = duExercice) => setDetail({ titre, lignes: liste });

  return (
    <section aria-label="Vue d'ensemble" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <ChampRecherche
          className="min-w-56 flex-1"
          label="Rechercher des travaux"
          placeholder="Rechercher un travail, une entreprise, une tranche, une adresse…"
          valeur={texte}
          surChange={setTexte}
          propositions={propositions}
        />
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
          onChange={(e) =>
            setCategorie((e.target.value || null) as Categorie | CategorieAPart | null)
          }
        >
          <option value="">Toutes catégories</option>
          {[...CATEGORIES, ...CATEGORIES_A_PART].map((c) => (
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

      <div className="flex flex-wrap gap-2 empty:hidden">
        {CATEGORIES_A_PART.map((c) => {
          const liste = duExercice.filter((l) => l.apart === c);
          if (liste.length === 0) return null;
          const engage = liste.reduce((s, l) => s + (l.engage ?? 0), 0);
          const paye = liste.reduce((s, l) => s + (l.paye ?? 0), 0);
          return (
            <button
              key={c}
              type="button"
              onClick={() => voir(`${c} ${annee}`, liste)}
              className="rounded-lg border border-dashed bg-card px-4 py-2 text-left text-sm hover:border-primary"
            >
              <span className="font-semibold">{c === "HO" ? "HO, à part" : "PMR, à part"}</span>
              <span className="tabnum ml-3 text-muted-foreground">
                {money0(engage)} commandés, {money0(paye)} payés
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[3fr_2fr]">
        <Bloc
          titre="Évolution par exercice"
          aside={
            <Segments
              label="Montant affiché"
              valeur={mesure}
              surChange={(v) => setMesure(v as Mesure | "tout")}
              options={MESURES}
            />
          }
        >
          <Colonnes
            annees={annees}
            exercices={mesure === "tout" ? exercices : null}
            choisie={annee}
            surAnnee={setChoix}
            surExercice={(a) =>
              voir(
                `Tout le budget ${a}`,
                filtrees.filter((l) => l.annee === a && !l.apart),
              )
            }
            surSegment={(a, c) =>
              voir(
                `${c} ${a}`,
                filtrees.filter((l) => l.annee === a && l.categorie === c),
              )
            }
          />
        </Bloc>
        <TableauExercices exercices={exercices} choisie={annee} surAnnee={setChoix} />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[3fr_2fr]">
        <Bloc
          titre={`Répartition ${annee}`}
          aside={
            <Segments
              label="Répartir par"
              valeur={axe}
              surChange={(v) => setAxe(v as typeof axe)}
              options={AXES.map(({ valeur, label }) => ({ valeur, label }))}
            />
          }
        >
          <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex gap-3 text-xs text-muted-foreground">
              <Legende couleur="var(--border)" texte="Prévu" />
              <Legende couleur="var(--primary)" texte="Engagé" />
              <Legende couleur="var(--destructive)" texte="Au-delà" />
            </span>
            {horsProg.length ? (
              <button
                type="button"
                className="ml-auto cursor-pointer hover:text-foreground hover:underline"
                onClick={() => voir(`Hors programme ${annee}`, horsProg)}
              >
                Hors programme, non compté ici : {money0(engageHors)} engagés
              </button>
            ) : null}
          </p>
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
                          duExercice.filter(
                            (x) => !x.apart && !!cleBudget(x) && cleDe(x) === l.libelle,
                          ),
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
      </div>
      <DetailLignes detail={detail} onFermer={() => setDetail(null)} />
    </section>
  );
}

/** Les années passées et l'année en cours ; les projections arrivent en glissant. */
function Colonnes({
  annees,
  exercices,
  choisie,
  surAnnee,
  surExercice,
  surSegment,
}: {
  annees: AnneeAnalyse[];
  /** Renseigné : prévu, engagé et payé côte à côte. Sinon une colonne par nature de budget. */
  exercices: Exercice[] | null;
  choisie: number;
  surAnnee: (annee: number) => void;
  surExercice: (annee: number) => void;
  surSegment: (annee: number, categorie: Categorie) => void;
}) {
  const [survol, setSurvol] = useState<string | null>(null);
  const [projections, setProjections] = useState(false);
  const courant = exerciceCourant();
  const max = Math.max(
    1,
    ...(exercices
      ? exercices.flatMap((e) => [e.budget, e.engage, e.paye])
      : annees.map((a) => a.total)),
  );
  if (annees.length === 0)
    return <p className="text-sm text-muted-foreground">Aucune ligne ne correspond.</p>;
  const passees = annees.filter((a) => a.annee <= courant).length;
  const futures = annees.length - passees;
  // Autant de places que la plus longue des deux séries, pour garder des colonnes régulières.
  const places = Math.max(passees, futures, 4);
  const debut = projections ? passees : 0;
  const fin = projections ? annees.length : passees;
  return (
    <>
      <p className="mb-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        {exercices
          ? SERIES.map((x) => <Legende key={x.cle} couleur={x.couleur} texte={x.label} />)
          : CATEGORIES.map((c) => <Legende key={c} couleur={COULEURS[c]} texte={c} />)}
        <span className="tabnum ml-auto" aria-live="polite">
          {survol ?? "Cliquez une colonne pour voir les lignes."}
        </span>
      </p>
      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-700 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${(debut * 100) / places}%)` }}
        >
          {annees.map((a, i) => (
            <div
              key={a.annee}
              inert={i < debut || i >= fin}
              className={cn(
                "flex shrink-0 flex-col px-1 transition-opacity duration-700 sm:px-2",
                (i < debut || i >= fin) && "opacity-0",
              )}
              style={{ width: `${100 / places}%` }}
            >
              {exercices ? (
                <Groupe
                  e={exercices.find((x) => x.annee === a.annee)}
                  max={max}
                  attenue={a.annee !== choisie}
                  surSurvol={setSurvol}
                  surClic={() => surExercice(a.annee)}
                />
              ) : (
                <div className="flex h-64 flex-col items-center justify-end border-b">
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
              )}
              <button
                type="button"
                aria-pressed={a.annee === choisie}
                onClick={() => surAnnee(a.annee)}
                className={cn(
                  "mt-1 rounded-md py-1 text-xs hover:bg-muted",
                  a.annee === choisie
                    ? "bg-muted font-semibold text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {a.annee}
                {a.annee > courant ? " (prévu)" : ""}
              </button>
            </div>
          ))}
        </div>
      </div>
      {futures > 0 ? (
        <div className="mt-2 flex justify-end">
          <Button
            variant="outline"
            size="sm"
            aria-pressed={projections}
            onClick={() => setProjections((p) => !p)}
          >
            {projections ? <ArrowLeft className="size-4" /> : null}
            {projections ? "Revenir aux années passées" : `Voir les projections (${futures})`}
            {projections ? null : <ArrowRight className="size-4" />}
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** Un exercice : prévu, engagé et payé sur la même échelle. */
function Groupe({
  e,
  max,
  attenue,
  surSurvol,
  surClic,
}: {
  e: Exercice | undefined;
  max: number;
  attenue: boolean;
  surSurvol: (texte: string | null) => void;
  surClic: () => void;
}) {
  if (!e) return <div className="h-64 border-b" />;
  const texte = `${e.annee} : prévu ${money0(e.budget)}, engagé ${money0(e.engage)}, payé ${money0(e.paye)}`;
  return (
    <button
      type="button"
      aria-label={texte}
      onClick={surClic}
      onMouseEnter={() => surSurvol(texte)}
      onFocus={() => surSurvol(texte)}
      onMouseLeave={() => surSurvol(null)}
      onBlur={() => surSurvol(null)}
      className={cn(
        "flex h-64 w-full cursor-pointer items-end justify-center gap-0.5 rounded-t border-b hover:bg-muted/60",
        attenue && "opacity-70 hover:opacity-100",
      )}
    >
      {SERIES.map((x) => (
        <span key={x.cle} className="flex h-full w-full max-w-9 flex-col items-center justify-end">
          {x.cle === "engage" && e.engage > 0 ? (
            <span className="tabnum mb-1 whitespace-nowrap text-xs font-medium">
              {enMilliers(e.engage)}
            </span>
          ) : null}
          <span
            className="block w-full rounded-t"
            style={{ height: `${(e[x.cle] / max) * 88}%`, backgroundColor: x.couleur }}
          />
        </span>
      ))}
    </button>
  );
}

/** Les mêmes chiffres en tableau ; une ligne choisit l'exercice. */
function TableauExercices({
  exercices,
  choisie,
  surAnnee,
}: {
  exercices: Exercice[];
  choisie: number;
  surAnnee: (annee: number) => void;
}) {
  return (
    <section aria-label="Exercices" className="overflow-hidden rounded-lg border bg-card">
      <h3 className="px-4 pb-3 pt-4 text-sm font-semibold">Prévu, engagé, payé</h3>
      <div className="overflow-x-auto border-t">
        <table className="tableau [&_:is(td,th)]:px-1.5 [&_:is(td,th):first-child]:pl-4 [&_:is(td,th):last-child]:pr-4">
          <thead>
            <tr>
              <th>Exercice</th>
              <th className="text-right">Prévu</th>
              <th className="text-right">Engagé</th>
              <th className="text-right">Écart</th>
              <th className="text-right">Payé</th>
            </tr>
          </thead>
          <tbody>
            {[...exercices].reverse().map((e) => {
              const ecart = e.budget - e.engage;
              const sansBudget = e.budget <= 0;
              return (
                <tr key={e.annee} aria-selected={e.annee === choisie}>
                  <td>
                    <button
                      type="button"
                      onClick={() => surAnnee(e.annee)}
                      className="tabnum cursor-pointer font-medium hover:underline"
                    >
                      {e.annee}
                    </button>
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">
                    {sansBudget ? "À définir" : money0(e.budget)}
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">{money0(e.engage)}</td>
                  <td
                    className={cn(
                      "tabnum whitespace-nowrap text-right",
                      !sansBudget && ecart < 0 && "font-medium text-destructive",
                    )}
                  >
                    {sansBudget ? "–" : ecart < 0 ? `− ${money0(-ecart)}` : money0(ecart)}
                  </td>
                  <td className="tabnum whitespace-nowrap text-right">{money0(e.paye)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Écart : ce qu'il reste à engager, ou le dépassement en rouge.
      </p>
    </section>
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
    <article className="rounded-lg border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titre}</h3>
        {aside}
      </header>
      {children}
    </article>
  );
}
