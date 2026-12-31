import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search, Star } from "lucide-react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { toast } from "sonner";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { EnTeteTri, EnTeteTris, type Tri } from "@/components/commun/EnTeteTri";
import { PucesFiltres, type FiltreActif } from "@/components/commun/PucesFiltres";
import { Segments } from "@/components/commun/Segments";
import { cn } from "@/lib/utils";
import NiveauBadge from "@/components/NiveauBadge";
import AjouterFournisseurDialog from "@/components/fournisseurs/AjouterFournisseurDialog";
import CorpsEtatMultiSelect from "@/components/fournisseurs/CorpsEtatMultiSelect";
import FournisseursParLot from "@/components/fournisseurs/FournisseursParLot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  creerFournisseurDepuisRef,
  createFournisseur,
  getFournisseursList,
  type LigneFournisseurListe,
} from "@/lib/fournisseurs/functions";
import { useFavorisLocal } from "@/lib/fournisseurs/favoris.hooks";
import { libelleEntreprise } from "@/lib/fournisseurs";
import { fournisseursDesFactures, type FournisseurFactures } from "@/lib/factures";
import { getFactures, type FactureSuivie } from "@/lib/factures/functions";
import { ORDRE_NIVEAU, PROFIL_TON, trierLignes } from "@/lib/fournisseurs/analyse";
import { money0, pct } from "@/lib/formats";
import { formatDateCommandeFr } from "@/lib/psp/validation";
import { BandeauChiffres } from "@/components/commun/Indicateurs";
import EvoCell from "@/components/EvoCell";

const PROFILS: Record<string, string> = {
  principal: "Principal",
  secondaire: "Secondaire",
  occasionnel: "Occasionnel",
};
const TYPES: Record<string, string> = { entreprises: "Entreprises", syndics: "Syndics" };
const ACTIVITES: Record<string, string> = {
  annee: "Actif sur l'année",
  "3ans": "Actif sur 3 ans",
  "5ans": "Actif sur 5 ans",
};

const montantMoyen = (lignes: LigneFournisseurListe[]) => {
  const n = lignes.reduce((t, l) => t + l.commandes_annee, 0);
  return n ? money0(lignes.reduce((t, l) => t + l.montant_annee, 0) / n) : "—";
};

/** Search de la liste Fournisseurs (filtres + tri persistés dans l'URL, P0-2). */
export type ListeFournisseursSearch = {
  vue?: "lots" | undefined;
  /** Ouvre l'ajout de fournisseurs, puis disparaît de l'adresse. */
  ajouter?: boolean | undefined;
  type?: "entreprises" | "syndics" | undefined;
  q?: string | undefined;
  corps?: string[] | undefined;
  famille?: string | undefined;
  anneeDe?: number | undefined;
  anneeFin?: number | undefined;
  profil?: string | undefined;
  favoris?: boolean | undefined;
  sansCmd?: boolean | undefined;
  activite?: string | undefined;
  triC?: string | undefined;
  triD?: "asc" | "desc" | undefined;
  marcheM?: "tous" | "principaux" | undefined;
  marcheD?: "asc" | "desc" | undefined;
};

/** Search « vide » réutilisable par les liens vers /fournisseurs. */
export const LISTE_FOURNISSEURS_SEARCH_VIDE: ListeFournisseursSearch = {
  vue: undefined,
  ajouter: undefined,
  type: undefined,
  q: undefined,
  corps: undefined,
  famille: undefined,
  anneeDe: undefined,
  anneeFin: undefined,
  profil: undefined,
  favoris: undefined,
  sansCmd: undefined,
  activite: undefined,
  triC: undefined,
  triD: undefined,
  marcheM: undefined,
  marcheD: undefined,
};

/** Hydrate un search brut TanStack (valeurs JSON-encodées) vers le type de la liste. */
function validerListeSearch(s: Record<string, unknown>): ListeFournisseursSearch {
  const str = (v: unknown): string | undefined =>
    typeof v === "string" || typeof v === "number" ? String(v) : undefined;
  const dir = (v: unknown): "asc" | "desc" | undefined =>
    v === "asc" || v === "desc" ? v : undefined;
  return {
    vue: s["vue"] === "lots" ? "lots" : undefined,
    // `vue=factures` : adresse de l'ancien onglet.
    ajouter:
      s["ajouter"] === true || s["ajouter"] === "true" || s["vue"] === "factures"
        ? true
        : undefined,
    type: s["type"] === "entreprises" || s["type"] === "syndics" ? s["type"] : undefined,
    q: str(s["q"]),
    corps: Array.isArray(s["corps"])
      ? s["corps"].map(String)
      : str(s["corps"])
        ? [str(s["corps"]) as string]
        : undefined,
    famille: str(s["famille"]),
    anneeDe:
      typeof s["anneeDe"] === "number" || typeof s["anneeDe"] === "string"
        ? Number(s["anneeDe"])
        : undefined,
    anneeFin:
      typeof s["anneeFin"] === "number" || typeof s["anneeFin"] === "string"
        ? Number(s["anneeFin"])
        : undefined,
    profil: str(s["profil"]),
    favoris: s["favoris"] === true || s["favoris"] === "true" ? true : undefined,
    sansCmd: s["sansCmd"] === true || s["sansCmd"] === "true" ? true : undefined,
    activite: str(s["activite"]),
    triC: str(s["triC"]),
    triD: dir(s["triD"]),
    marcheM: s["marcheM"] === "principaux" || s["marcheM"] === "tous" ? s["marcheM"] : undefined,
    marcheD: dir(s["marcheD"]),
  };
}

export const Route = createFileRoute("/fournisseurs/")({
  validateSearch: validerListeSearch,
  head: () => ({
    meta: [
      { title: "Fournisseurs" },
      {
        name: "description",
        content:
          "Référentiel des entreprises — couche d'enrichissement manuel. Les données sources restent immuables.",
      },
    ],
  }),
  component: FournisseursPage,
});

/** Corps d'état à niveau effectif principal ; à défaut, l'activité la plus forte et son niveau. */
function ActivitesPrincipalesCell({ ligne }: { ligne: LigneFournisseurListe }) {
  const corps = ligne.corps_principaux_effectifs;
  if (corps.length) return <span className="line-clamp-2">{corps.slice(0, 5).join(", ")}</span>;
  if (!ligne.corps_etat_principal) return <span className="block">–</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {ligne.corps_etat_principal}
      {ligne.niveau_corps_principal && ligne.niveau_corps_principal !== "principal" ? (
        <NiveauBadge niveau={ligne.niveau_corps_principal} />
      ) : null}
    </span>
  );
}

/** Colonne « Famille » : classification métier CEA / CVC-P / TCE / AUTRE (jamais un corps). */
function FamilleCell({ famille }: { famille: string }) {
  return (
    <Badge variant={PROFIL_TON[famille] ?? "outline"}>
      {famille === "AUTRE" ? "Autre" : famille}
    </Badge>
  );
}

/** Tri local de la table : valeurs réelles (jamais le texte formaté), nulles en fin.
 *  Mécanique de tri mutualisée (trierLignes) — seules les clés de colonne restent locales. */
function trierListe(list: LigneFournisseurListe[], key: string, dir: "asc" | "desc") {
  const get = (l: LigneFournisseurListe): number | string | null => {
    if (key === "ref_isis") {
      const s = l.ref_isis;
      if (s && /^\d+$/.test(s)) return Number(s);
      return s ?? null;
    }
    if (key === "nom") {
      const n = libelleEntreprise(l.nom);
      const base =
        n === "Entreprise non renseignée" && l.ref_isis
          ? `Entreprise non renseignée ${l.ref_isis}`
          : n;
      return base.toLowerCase();
    }
    if (key === "activites") {
      return (l.corps_principaux_effectifs ?? []).join(" · ").toLowerCase();
    }
    if (key === "famille") {
      return l.famille;
    }
    const v = (l as unknown as Record<string, unknown>)[key];
    return typeof v === "number" ? v : v == null ? null : String(v);
  };
  return trierLignes(list, get, dir);
}

function FournisseursPage() {
  const routeSearch = Route.useSearch();
  const navigate = Route.useNavigate();
  // P0-2 : les filtres/tri sont hydratés depuis l'URL (deep-link + retour contextuel).
  const [query, setQuery] = useState(routeSearch.q ?? "");
  const [corpsEtats, setCorpsEtats] = useState<string[]>(routeSearch.corps ?? []);
  const [famille, setFamille] = useState(routeSearch.famille ?? "");
  // V8.16s — plage d'années du slider (null = toutes les années).
  const [anneeDe, setAnneeDe] = useState<number | null>(routeSearch.anneeDe ?? null);
  const [anneeFin, setAnneeFin] = useState<number | null>(routeSearch.anneeFin ?? null);
  const [profil, setProfil] = useState(routeSearch.profil ?? "");
  const [favorisOnly, setFavorisOnly] = useState(routeSearch.favoris === true);
  // V8.16s — entreprises sans commande sur la période : MASQUÉES par défaut.
  // Case cochée = les afficher (persisté dans l'URL via `sansCmd`).
  const [sansCmdVisible, setSansCmdVisible] = useState(routeSearch.sansCmd === true);
  const [activite, setActivite] = useState(routeSearch.activite ?? "");
  const [open, setOpen] = useState(routeSearch.ajouter === true);
  const [type, setType] = useState<string>(routeSearch.type ?? "");
  // V9 — vue « Par lot de travaux » : entreprises classées par corps d'état.
  const [vue, setVue] = useState<"liste" | "lots">(routeSearch.vue ?? "liste");
  // Tri : 1er clic = desc, 2e = asc, 3e = retour au tri par défaut (null).
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(
    routeSearch.triC && routeSearch.triD ? { key: routeSearch.triC, dir: routeSearch.triD } : null,
  );
  // Part de marché : clic sur l'en-tête = bascule principaux / tous (+ tri associé).
  const [marche, setMarche] = useState<{
    mode: "tous" | "principaux";
    sort: "desc" | "asc" | null;
  }>({
    mode: routeSearch.marcheM ?? "tous",
    sort: routeSearch.marcheD ?? null,
  });

  // P0-2 : synchronise filtres + tri dans l'URL (replace, sans polluer l'historique) et
  // dans sessionStorage (utilisé par le bouton « Retour » de la fiche fournisseur).
  useEffect(() => {
    const search: ListeFournisseursSearch = {
      vue: vue === "liste" ? undefined : vue,
      q: query || undefined,
      corps: corpsEtats.length ? corpsEtats : undefined,
      famille: famille || undefined,
      anneeDe: anneeDe ?? undefined,
      anneeFin: anneeFin ?? undefined,
      profil: profil || undefined,
      favoris: favorisOnly || undefined,
      type: (type || undefined) as ListeFournisseursSearch["type"],
      sansCmd: sansCmdVisible || undefined,
      activite: activite || undefined,
      triC: sort?.key ?? undefined,
      triD: sort?.dir ?? undefined,
      marcheM: marche.mode === "principaux" ? "principaux" : undefined,
      marcheD: marche.sort ?? undefined,
    };
    navigate({ replace: true, search });
    try {
      sessionStorage.setItem("pat-s11:fournisseurs:liste", JSON.stringify(search));
    } catch {
      // stockage indisponible : le retour contextuel perdra les filtres (non bloquant).
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    vue,
    query,
    corpsEtats,
    famille,
    anneeDe,
    anneeFin,
    profil,
    favorisOnly,
    type,
    sansCmdVisible,
    activite,
    sort,
    marche,
  ]);

  const fetchList = useServerFn(getFournisseursList);
  const create = useServerFn(createFournisseur);
  const creerDepuisRef = useServerFn(creerFournisseurDepuisRef);
  const queryClient = useQueryClient();
  // V8.16s — favoris locaux (localStorage, aucune authentification requise).
  const {
    estFavori,
    basculer: basculerFavori,
    disponibles: favorisDisponibles,
  } = useFavorisLocal();

  const [plusDeFiltres, setPlusDeFiltres] = useState(false);
  const filtresActifs = Boolean(
    query || corpsEtats.length || famille || anneeDe || anneeFin || profil || activite,
  );

  const { data, isPending, error, refetch } = useQuery({
    // Garde la liste affichée pendant la frappe ou un changement de filtre.
    placeholderData: keepPreviousData,
    queryKey: ["fournisseurs", query, corpsEtats, famille, anneeDe, anneeFin, profil, activite],
    queryFn: () =>
      fetchList({
        data: {
          query,
          corpsEtats,
          famille: (famille || undefined) as "CEA" | "CVC-P" | "TCE" | "AUTRE" | undefined,
          anneeDe: anneeDe ?? undefined,
          anneeFin: anneeFin ?? undefined,
          profil: (profil || undefined) as "principal" | "secondaire" | "occasionnel" | undefined,
          activite: (activite || undefined) as "annee" | "3ans" | "5ans" | undefined,
        },
      }),
  });

  const lignes = useMemo(() => (data?.fournisseurs ?? []) as LigneFournisseurListe[], [data]);
  const corpsDisponibles = (data?.corps_disponibles ?? []) as string[];
  // V8.16s — plage effective du slider (défaut : toutes les années réelles).
  const anneesMin = (data?.annee_min as number | null) ?? 2020;
  const anneesMax = (data?.annee_max as number | null) ?? 2026;
  const plageEffective = {
    de: anneeDe ?? anneesMin,
    fin: anneeFin ?? anneesMax,
  };
  // Qui a facturé, par numéro de fournisseur : repère syndic et nombre de factures.
  const lireFactures = useServerFn(getFactures);
  const factures = useQuery({
    queryKey: ["factures"],
    queryFn: () => lireFactures(),
    retry: false,
  });
  const facturation = useMemo(
    () => new Map(fournisseursDesFactures(factures.data ?? []).map((f) => [f.cle, f])),
    [factures.data],
  );
  const facturesDe = useCallback(
    (l: LigneFournisseurListe) => l.identifiants.map((n) => facturation.get(n)).find(Boolean),
    [facturation],
  );
  // Filtres CLIENT : favoris (localStorage) + entreprises sans commande masquées.
  const lignesFiltrees = useMemo(() => {
    let out = lignes;
    if (favorisOnly) out = out.filter((l) => estFavori(l.id));
    if (!sansCmdVisible) out = out.filter((l) => !l.sans_commande || facturesDe(l));
    if (type)
      out = out.filter((l) => (facturesDe(l)?.syndic === "syndic") === (type === "syndics"));
    return out;
  }, [lignes, favorisOnly, sansCmdVisible, estFavori, type, facturesDe]);

  const triees = useMemo(() => {
    if (sort) return trierListe(lignesFiltrees, sort.key, sort.dir);
    if (marche.sort) {
      // Tri de la colonne « Part de marché » selon le mode sélectionné.
      const cle =
        marche.mode === "principaux" ? "part_marche_annee_principaux" : "part_marche_annee";
      return trierListe(lignesFiltrees, cle, marche.sort);
    }
    if (corpsEtats.length) {
      // Classement recherche corps : principal > secondaire > occasionnel > absent.
      return [...lignesFiltrees].sort(
        (a, b) =>
          (ORDRE_NIVEAU[a.niveau_corps_recherche ?? "occasionnel"] ?? 3) -
          (ORDRE_NIVEAU[b.niveau_corps_recherche ?? "occasionnel"] ?? 3),
      );
    }
    // Tri par défaut : dernière commande DESC (entreprises sans commande en fin).
    return trierListe(lignesFiltrees, "derniere_commande_date", "desc");
  }, [lignesFiltrees, sort, marche, corpsEtats]);

  const mutation = useMutation({
    mutationFn: (variables: Record<string, unknown>) => create({ data: variables }),
    onSuccess: (res) => {
      const r = res as { ok: boolean; error?: string };
      if (r.ok) {
        toast.success("Fournisseur créé.");
        setOpen(false);
        queryClient.invalidateQueries({ queryKey: ["fournisseurs"] });
      } else {
        toast.error(r.error ?? "Création impossible.");
      }
    },
  });

  // V8.16s — favoris LOCAUX (localStorage) : plus d'appel serveur ni d'authentification.
  const onToggleFavori = (l: LigneFournisseurListe) => {
    if (!l.id) return;
    basculerFavori(l.id);
  };

  const sortClick = (key: string) => {
    setMarche((p) => ({ ...p, sort: null }));
    setSort((p) => {
      if (!p || p.key !== key) return { key, dir: "desc" };
      if (p.dir === "desc") return { key, dir: "asc" };
      return null; // retour au tri par défaut
    });
  };

  /** Bascule « Part de marché » : principaux ↓ → tous ↓ → tous ↑ → défaut. */
  const marcheClick = () => {
    setSort(null);
    setMarche((p) => {
      if (!p.sort) return { mode: "principaux", sort: "desc" };
      if (p.mode === "principaux") return { mode: "tous", sort: "desc" };
      if (p.sort === "desc") return { mode: "tous", sort: "asc" };
      return { mode: "tous", sort: null };
    });
  };

  const triAffiche: Tri = sort
    ? { key: sort.key, direction: sort.dir }
    : marche.sort
      ? { key: "part", direction: marche.sort }
      : null;

  // Création d'une fiche depuis une Ref ISIS (nom jamais inventé : « À renseigner »).
  const renseignerRef = async (ref: string) => {
    const res = (await creerDepuisRef({ data: { ref } })) as {
      ok: boolean;
      fournisseur_id?: string;
      error?: string;
    };
    if (res.ok && res.fournisseur_id) {
      queryClient.invalidateQueries({ queryKey: ["fournisseurs"] });
      toast.success("Fiche fournisseur créée — renseignez le nom réel.");
      navigate({
        to: "/fournisseurs/$fournisseurId",
        params: { fournisseurId: res.fournisseur_id },
        search: { cmd: undefined, annee: undefined },
      });
    } else {
      toast.error(res.error ?? "Création impossible.");
    }
  };

  const puces: FiltreActif[] = [
    ...(query ? [{ cle: "q", texte: `« ${query} »`, retirer: () => setQuery("") }] : []),
    ...corpsEtats.map((c) => ({
      cle: `corps-${c}`,
      texte: c,
      retirer: () => setCorpsEtats(corpsEtats.filter((x) => x !== c)),
    })),
    ...(type ? [{ cle: "type", texte: TYPES[type] ?? type, retirer: () => setType("") }] : []),
    ...(famille
      ? [
          {
            cle: "famille",
            texte: `Famille ${famille === "AUTRE" ? "Autre" : famille}`,
            retirer: () => setFamille(""),
          },
        ]
      : []),
    ...(profil
      ? [{ cle: "profil", texte: PROFILS[profil] ?? profil, retirer: () => setProfil("") }]
      : []),
    ...(activite
      ? [
          {
            cle: "activite",
            texte: ACTIVITES[activite] ?? activite,
            retirer: () => setActivite(""),
          },
        ]
      : []),
    ...(anneeDe || anneeFin
      ? [
          {
            cle: "annees",
            texte: `De ${plageEffective.de} à ${plageEffective.fin}`,
            retirer: () => {
              setAnneeDe(null);
              setAnneeFin(null);
            },
          },
        ]
      : []),
    ...(favorisOnly
      ? [{ cle: "favoris", texte: "Favoris", retirer: () => setFavorisOnly(false) }]
      : []),
  ];
  const partMax = Math.max(0, ...triees.map((l) => partDe(l, marche.mode) ?? 0));

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        largeur="large"
        title="Fournisseurs"
        subtitle="Qui travaille pour vous, dans quels corps d'état et pour quel montant commandé."
        onglets={
          <Segments
            label="Affichage"
            variante="onglets"
            valeur={vue}
            surChange={setVue}
            options={[
              { valeur: "liste", label: "Liste" },
              { valeur: "lots", label: "Par lot de travaux" },
            ]}
          />
        }
        bas={
          vue !== "liste" ? undefined : (
            <div className="space-y-2">
              <div
                className={cn(
                  "flex flex-wrap items-center gap-2",
                  !plusDeFiltres && "max-sm:[&>*:nth-child(n+3)]:hidden",
                )}
              >
                <div className="relative w-full sm:w-60">
                  <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    aria-label="Nom d'entreprise ou identifiant"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Entreprise ou identifiant"
                    className="pl-9"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="sm:hidden"
                  aria-expanded={plusDeFiltres}
                  onClick={() => setPlusDeFiltres((v) => !v)}
                >
                  {plusDeFiltres ? "Moins de filtres" : "Plus de filtres"}
                </Button>
                <CorpsEtatMultiSelect
                  options={corpsDisponibles}
                  selected={corpsEtats}
                  onChange={setCorpsEtats}
                />
                <Choix
                  label="Type"
                  tous="Tous les types"
                  valeur={type}
                  surChange={setType}
                  options={TYPES}
                />
                <Choix
                  label="Famille"
                  tous="Toutes les familles"
                  valeur={famille}
                  surChange={setFamille}
                  options={{ CEA: "CEA", "CVC-P": "CVC-P", TCE: "TCE", AUTRE: "Autre" }}
                />
                <Choix
                  label="Profil d'activité"
                  tous="Tous les profils"
                  valeur={profil}
                  surChange={setProfil}
                  options={PROFILS}
                />
                <Choix
                  label="Activité"
                  tous="Toutes périodes"
                  valeur={activite}
                  surChange={setActivite}
                  options={ACTIVITES}
                />
                <div className="flex h-9 w-60 items-center gap-2 text-xs text-muted-foreground">
                  <span className="tabnum shrink-0">{plageEffective.de}</span>
                  <SliderPrimitive.Root
                    className="relative flex w-full touch-none select-none items-center"
                    min={anneesMin}
                    max={anneesMax}
                    step={1}
                    value={[plageEffective.de, plageEffective.fin]}
                    onValueChange={(v) => {
                      setAnneeDe(v[0] ?? null);
                      setAnneeFin(v[1] ?? null);
                    }}
                  >
                    <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-secondary">
                      <SliderPrimitive.Range className="absolute h-full bg-primary" />
                    </SliderPrimitive.Track>
                    {["Première année", "Dernière année"].map((l) => (
                      <SliderPrimitive.Thumb
                        key={l}
                        aria-label={l}
                        className="block size-4 rounded-full border-2 border-primary bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    ))}
                  </SliderPrimitive.Root>
                  <span className="tabnum shrink-0">{plageEffective.fin}</span>
                </div>
                <Button
                  variant={favorisOnly ? "default" : "outline"}
                  size="sm"
                  aria-pressed={favorisOnly}
                  onClick={() => setFavorisOnly((v) => !v)}
                  disabled={!favorisDisponibles}
                >
                  <Star className={`size-4 ${favorisOnly ? "fill-current" : ""}`} /> Favoris
                </Button>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={sansCmdVisible}
                    onCheckedChange={(v) => setSansCmdVisible(v === true)}
                  />
                  Afficher les entreprises sans commande
                </label>
              </div>
              <PucesFiltres filtres={puces} surEffacer={() => puces.forEach((p) => p.retirer())} />
            </div>
          )
        }
      >
        <Button onClick={() => setOpen(true)}>
          <Plus className="size-4" /> Ajouter des fournisseurs
        </Button>
      </PageHeader>

      <main className={cn(LARGEUR_PAGE.large, "space-y-4 py-4")}>
        {vue === "lots" ? (
          <FournisseursParLot />
        ) : error ? (
          <EtatErreur erreur={error} surReessayer={() => void refetch()} />
        ) : isPending ? (
          <EtatChargement libelle="Chargement des fournisseurs…" />
        ) : lignes.length === 0 && !filtresActifs ? (
          <EtatVide
            titre="Aucun fournisseur pour l'instant"
            texte="Importez le suivi budgétaire pour les créer automatiquement, ou ajoutez une entreprise à la main."
            action={
              <Button asChild variant="outline">
                <Link to="/import-travaux">Importer le suivi budgétaire</Link>
              </Button>
            }
          />
        ) : (
          <>
            <BandeauChiffres
              className="overflow-hidden rounded-lg border"
              chiffres={[
                { label: "Entreprises", valeur: triees.length },
                {
                  label: "Commandes",
                  valeur: triees.reduce((n, l) => n + l.commandes_annee, 0),
                  note: `De ${plageEffective.de} à ${plageEffective.fin}`,
                },
                {
                  label: "Montant commandé",
                  valeur: money0(triees.reduce((n, l) => n + l.montant_annee, 0)),
                },
                { label: "Montant moyen par commande", valeur: montantMoyen(triees) },
              ]}
            />
            <section aria-label="Entreprises" className="overflow-hidden rounded-lg border bg-card">
              <div className="tableau-cadre">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th className="w-10">
                        <span className="sr-only">Favori</span>
                      </th>
                      <EnTeteTris
                        tri={triAffiche}
                        surTri={sortClick}
                        tris={[
                          { cle: "nom", label: "Entreprise" },
                          { cle: "ref_isis", label: "Ref ISIS" },
                        ]}
                      />
                      <EnTeteTris
                        tri={triAffiche}
                        surTri={sortClick}
                        tris={[
                          { cle: "activites", label: "Activités principales" },
                          { cle: "famille", label: "Famille" },
                          { cle: "nb_corps_etat", label: "Nb corps d'état" },
                        ]}
                      />
                      <EnTeteTri cle="derniere_commande_date" tri={triAffiche} surTri={sortClick}>
                        Dernière commande
                      </EnTeteTri>
                      <EnTeteTri cle="commandes_annee" tri={triAffiche} surTri={sortClick} droite>
                        Commandes
                      </EnTeteTri>
                      <EnTeteTri cle="montant_annee" tri={triAffiche} surTri={sortClick} droite>
                        Montant
                      </EnTeteTri>
                      <EnTeteTri cle="evolution_montant" tri={triAffiche} surTri={sortClick} droite>
                        Évolution
                      </EnTeteTri>
                      <EnTeteTri cle="part" tri={triAffiche} surTri={marcheClick} droite>
                        {marche.sort ? `Part de marché, ${marche.mode}` : "Part de marché"}
                      </EnTeteTri>
                    </tr>
                  </thead>
                  <tbody>
                    {triees.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8! text-center text-muted-foreground">
                          Aucun fournisseur ne correspond aux critères.
                        </td>
                      </tr>
                    ) : null}
                    {triees.map((l) => (
                      <LigneEntreprise
                        key={l.id ?? `ref:${l.ref_isis ?? l.identifiants[0] ?? "?"}`}
                        l={l}
                        facturation={facturesDe(l)}
                        favori={favorisDisponibles && l.id ? estFavori(l.id) : null}
                        surFavori={() => onToggleFavori(l)}
                        surCreer={renseignerRef}
                        part={partDe(l, marche.mode)}
                        partMax={partMax}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <AjouterFournisseurDialog
        open={open}
        onClose={() => setOpen(false)}
        onSave={(payload) => mutation.mutate(payload)}
        pending={mutation.isPending}
      />
    </div>
  );
}

const partDe = (l: LigneFournisseurListe, mode: "tous" | "principaux") =>
  mode === "principaux" ? l.part_marche_annee_principaux : l.part_marche_annee;

function Choix({
  label,
  tous,
  valeur,
  surChange,
  options,
}: {
  label: string;
  tous: string;
  valeur: string;
  surChange: (v: string) => void;
  options: Record<string, string>;
}) {
  return (
    <Select value={valeur || "tous"} onValueChange={(v) => surChange(v === "tous" ? "" : v)}>
      <SelectTrigger aria-label={label} className="w-44">
        <SelectValue>{options[valeur] ?? tous}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="tous">{tous}</SelectItem>
        {Object.entries(options).map(([v, texte]) => (
          <SelectItem key={v} value={v}>
            {texte}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function LigneEntreprise({
  l,
  facturation,
  favori,
  surFavori,
  surCreer,
  part,
  partMax,
}: {
  l: LigneFournisseurListe;
  facturation: FournisseurFactures<FactureSuivie> | undefined;
  /** `null` : favoris indisponibles pour cette ligne. */
  favori: boolean | null;
  surFavori: () => void;
  surCreer: (ref: string) => void;
  part: number | null | undefined;
  partMax: number;
}) {
  const identifiants = (l.identifiants ?? []).join(", ") || "Aucun identifiant";
  return (
    <tr>
      <td>
        <button
          type="button"
          disabled={favori === null}
          onClick={surFavori}
          title={favori ? "Retirer des favoris" : "Ajouter aux favoris"}
          aria-label={favori ? "Retirer des favoris" : "Ajouter aux favoris"}
          className="flex cursor-pointer text-warning disabled:cursor-default disabled:text-muted-foreground/50"
        >
          <Star className={cn("size-4", favori && "fill-current")} />
        </button>
      </td>
      <td className="min-w-52">
        {l.id ? (
          <>
            <Link
              to="/fournisseurs/$fournisseurId"
              params={{ fournisseurId: l.id }}
              search={{ cmd: undefined, annee: undefined }}
              className="font-medium text-primary hover:underline"
            >
              {libelleEntreprise(l.nom)}
            </Link>
            <span className="block text-xs text-muted-foreground">
              {identifiants}
              {facturation
                ? ` · ${facturation.factures.length} facture${facturation.factures.length > 1 ? "s" : ""}`
                : null}
              {facturation?.syndic === "syndic" ? (
                <Badge variant="info" className="ml-2">
                  Syndic
                </Badge>
              ) : null}
              {l.a_completer ? (
                <span
                  className="ml-2 font-medium text-warning-text"
                  title="Fiche à compléter : email fournisseur manquant"
                >
                  E-mail à compléter
                </span>
              ) : null}
            </span>
          </>
        ) : (
          <>
            <span className="text-muted-foreground">Entreprise non renseignée</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {identifiants}
              {l.ref_isis ? (
                <button
                  type="button"
                  onClick={() => surCreer(l.ref_isis!)}
                  title="Créer la fiche fournisseur depuis cette Ref ISIS"
                  className="cursor-pointer font-medium text-primary hover:underline"
                >
                  Créer la fiche
                </button>
              ) : null}
            </span>
          </>
        )}
      </td>
      <td className="min-w-48">
        <ActivitesPrincipalesCell ligne={l} />
        <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
          <FamilleCell famille={l.famille} />
          {l.nb_corps_etat} corps d'état
        </span>
      </td>
      <td className="whitespace-nowrap">
        {l.derniere_commande_date ? formatDateCommandeFr(l.derniere_commande_date) : "–"}
        {l.derniere_commande_date && l.derniere_commande_numero ? (
          <Link
            to="/dashboard-travaux"
            search={{ commande: l.derniere_commande_numero, de: undefined, a: undefined }}
            className="block text-xs font-medium text-primary hover:underline"
          >
            N° {l.derniere_commande_numero}
          </Link>
        ) : null}
      </td>
      <td className="tabnum text-right">{l.commandes_annee}</td>
      <td className="tabnum whitespace-nowrap text-right font-medium">{money0(l.montant_annee)}</td>
      <td className="tabnum whitespace-nowrap text-right">
        <EvoCell v={l.evolution_montant} />
      </td>
      <td className="tabnum whitespace-nowrap text-right">
        {pct(part)}
        <span className="mt-1 flex h-1 justify-end" aria-hidden>
          <span
            className="block rounded-full bg-primary/60"
            style={{ width: `${partMax > 0 ? ((part ?? 0) / partMax) * 100 : 0}%` }}
          />
        </span>
      </td>
    </tr>
  );
}
