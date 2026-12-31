import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FilterX,
  Info,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Star,
} from "lucide-react";
import { toast } from "sonner";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { EnTeteTri, EnTeteTris, type Tri } from "@/components/commun/EnTeteTri";
import { BandeauChiffres } from "@/components/commun/Indicateurs";
import { Segments } from "@/components/commun/Segments";
import ModifierFournisseurDialog from "@/components/fournisseurs/ModifierFournisseurDialog";
import ReinitialiserActivitesDialog from "@/components/fournisseurs/ReinitialiserActivitesDialog";
import Panneau from "@/components/pilotage/Panneau";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getFournisseurDetail,
  saveActivitesManuelles,
  updateFournisseur,
} from "@/lib/fournisseurs/functions";
import { useFavorisLocal } from "@/lib/fournisseurs/favoris.hooks";
import {
  ORDRE_NIVEAU,
  PROFIL_TON,
  extraireAdressePhysique,
  timestampDateCommande,
  trancheDeCommande,
  trierHistoriqueAnnuelDesc,
  trierLignes,
  type ActiviteEffective,
  type ActiviteManuelle,
  type ProfilActivite,
  type ProfilNiveau,
  type VilleFournisseur,
} from "@/lib/fournisseurs/analyse";
import { money0, pct } from "@/lib/formats";
import EvoCell from "@/components/EvoCell";
import NiveauBadge from "@/components/NiveauBadge";
import {
  estValeurEtatPlausible,
  libelleEntreprise,
  refIsisDepuisAliases,
  type CommandeFournisseur,
  type Fournisseur,
  type FournisseurAlias,
  type FournisseurContact,
} from "@/lib/fournisseurs";
import CommandeFicheDialog from "@/components/CommandeFicheDialog";
import { construireSearchAdresses } from "@/lib/adresses";
import {
  LISTE_FOURNISSEURS_SEARCH_VIDE,
  type ListeFournisseursSearch,
} from "@/routes/fournisseurs.index";
import type { CommandeTravauxEnrichie } from "@/lib/travaux/dashboard.functions";
import { formatDateCommandeFr } from "@/lib/psp/validation";

const VUES = ["activites", "annees", "patrimoine"] as const;
type VueFiche = "commandes" | (typeof VUES)[number];
type RechercheFiche = {
  cmd: string | undefined;
  annee: number | undefined;
  vue?: VueFiche | undefined;
};

export const Route = createFileRoute("/fournisseurs/$fournisseurId")({
  // Param `?cmd=<commandeId>` (fiche commande en overlay) et `?annee=` (KPI).
  // `?vue=` : onglet de la fiche (commandes par défaut).
  validateSearch: (s: Record<string, unknown>): RechercheFiche => ({
    ...(VUES.some((v) => v === s["vue"]) ? { vue: s["vue"] as VueFiche } : {}),
    cmd: typeof s["cmd"] === "string" ? s["cmd"] : undefined,
    annee:
      typeof s["annee"] === "number" || typeof s["annee"] === "string"
        ? Number(s["annee"])
        : undefined,
  }),
  head: () => ({
    meta: [{ title: "Fiche fournisseur" }],
  }),
  component: FournisseurFiche,
});

const FournisseurVillesMap = lazy(() => import("@/components/map/FournisseurVillesMap"));

/** Carte des villes — chargée uniquement côté client (react-leaflet), comme le Dashboard. */
function CarteVillesClient({ villes }: { villes: VilleFournisseur[] }) {
  const [isClient, setIsClient] = useState(false);
  useEffect(() => {
    setIsClient(true);
  }, []);
  if (!isClient)
    return (
      <div className="flex h-full w-full items-center justify-center bg-muted/40 text-xs font-semibold text-muted-foreground">
        Chargement carte...
      </div>
    );
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center bg-muted/40 text-xs font-semibold text-muted-foreground">
          Chargement carte...
        </div>
      }
    >
      <FournisseurVillesMap villes={villes} />
    </Suspense>
  );
}

function FournisseurFiche() {
  const { fournisseurId } = Route.useParams();
  const routeSearch = Route.useSearch();
  const navigate = Route.useNavigate();
  const cmdParam = routeSearch.cmd;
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
  const [editOpen, setEditOpen] = useState(false);
  // Année KPI persistée dans l'URL (`?annee=`) : partageable, conservée par le retour
  // navigateur et les overlays (Phase 6B).
  const annee = routeSearch.annee ?? null;
  const changerAnnee = (a: number | null) =>
    navigate({ search: (prev) => ({ ...prev, annee: a ?? undefined }) });
  const fetchDetail = useServerFn(getFournisseurDetail);
  const update = useServerFn(updateFournisseur);
  const queryClient = useQueryClient();
  // V8.16s — favoris locaux (localStorage, aucune authentification requise).
  const { estFavori, basculer: basculerFavori } = useFavorisLocal();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["fournisseur", fournisseurId, annee],
    queryFn: () => fetchDetail({ data: { id: fournisseurId, annee: annee ?? undefined } }),
  });

  const onToggleFavori = () => {
    if (data?.fournisseur?.id) basculerFavori(data.fournisseur.id);
  };

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => update({ data: payload }),
    onSuccess: (res) => {
      const r = res as { ok: boolean; error?: string };
      if (r.ok) {
        toast.success("Fiche fournisseur enregistrée.");
        setEditOpen(false);
        queryClient.invalidateQueries({ queryKey: ["fournisseur", fournisseurId] });
      } else {
        toast.error(r.error ?? "Enregistrement impossible.");
      }
    },
  });

  // ———— Activités manuelles / validées ——————————————————————————————————————————————————————————————————————————————————
  const [editActivites, setEditActivites] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [addNiveau, setAddNiveau] = useState<ProfilNiveau>("principal");
  // Tri des tables (1er clic desc, 2e asc, 3e retour défaut).
  const [triAct, setTriAct] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [triCmd, setTriCmd] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  // Fiche commande en superposition (aucune navigation) + filtre État.
  const [commandeOuverte, setCommandeOuverte] = useState<CommandeFournisseur | null>(null);
  const [filtresEtat, setFiltresEtat] = useState<string[]>([]);
  const saveAct = useServerFn(saveActivitesManuelles);

  const saveActMutation = useMutation({
    mutationFn: (payload: { fournisseurId: string; activites: unknown[] }) =>
      saveAct({ data: payload }),
    onSuccess: (res) => {
      const r = res as { ok: boolean; error?: string };
      if (r.ok) {
        toast.success("Activités enregistrées.");
        setResetOpen(false);
        queryClient.invalidateQueries({ queryKey: ["fournisseur", fournisseurId] });
      } else {
        toast.error(r.error ?? "Enregistrement impossible.");
      }
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible.");
    },
  });

  /** Construit la liste souhaitée des décisions manuelles (aucune écriture directe). */
  const buildListeManuelle = (
    modifs: Array<{
      corps_etat_code: string;
      corps_etat_libelle: string;
      niveau: ProfilNiveau;
    } | null>,
  ) => {
    const carte = new Map<
      string,
      { corps_etat_code: string; corps_etat_libelle: string; niveau: ProfilNiveau }
    >();
    for (const a of activitesManuel) {
      carte.set(a.corps_etat_code, {
        corps_etat_code: a.corps_etat_code,
        corps_etat_libelle: a.corps_etat_libelle,
        niveau: a.niveau,
      });
    }
    for (const m of modifs) {
      if (!m) continue;
      carte.set(m.corps_etat_code, m);
    }
    return [...carte.values()];
  };

  /**
   * Choix EXPLICITE du niveau via sélecteur (Principal / Secondaire / Occasionnel).
   * Enregistre uniquement dans fournisseur_activites (source 'manuel').
   * Pas d'override inutile : sélection égale au niveau automatique et sans décision
   * manuelle existante → aucune écriture.
   */
  const changerNiveauSelect = (row: ActiviteEffective, niveau: ProfilNiveau) => {
    if (row.niveau_manuel === niveau) return;
    if (row.niveau_manuel == null && row.niveau_auto === niveau) return;
    saveActMutation.mutate({
      fournisseurId,
      activites: buildListeManuelle([
        { corps_etat_code: row.code, corps_etat_libelle: row.corps_etat, niveau },
      ]),
    });
  };

  const ajouterActivite = (code: string, libelle: string, niveau: ProfilNiveau) => {
    saveActMutation.mutate({
      fournisseurId,
      activites: buildListeManuelle([
        { corps_etat_code: code, corps_etat_libelle: libelle, niveau },
      ]),
    });
    setAddSearch("");
  };

  const reinitialiserActivites = () => {
    saveActMutation.mutate({ fournisseurId, activites: [] });
  };

  const triClickAct = (key: string) =>
    setTriAct((p) => {
      if (!p || p.key !== key) return { key, dir: "desc" };
      if (p.dir === "desc") return { key, dir: "asc" };
      return null;
    });
  const triClickCmd = (key: string) =>
    setTriCmd((p) => {
      if (!p || p.key !== key) return { key, dir: "desc" };
      if (p.dir === "desc") return { key, dir: "asc" };
      return null;
    });
  const triAfficheAct: Tri = triAct && { key: triAct.key, direction: triAct.dir };
  const triAfficheCmd: Tri = triCmd && { key: triCmd.key, direction: triCmd.dir };

  const fournisseur = data?.fournisseur ?? null;
  const contacts = (data?.contacts ?? []) as FournisseurContact[];
  const aliases = (data?.aliases ?? []) as FournisseurAlias[];
  const refIsis = refIsisDepuisAliases(aliases);
  const franNum = aliases.find((a) => a.source === "psp_import_rows")?.identifiant_source ?? null;
  const autresAlias = aliases.filter(
    (a) => a.source !== "travaux_commandes" && a.source !== "psp_import_rows",
  );
  const commandes = useMemo(
    () => (data?.commandes ?? []) as CommandeFournisseur[],
    [data?.commandes],
  );

  // Fiche commande pilotée par l'URL (`?cmd=<commandeId>`, back-aware) :
  //  - le param présent ouvre l'overlay dès que les commandes du fournisseur sont chargées ;
  //  - retirer le param (bouton retour navigateur) ferme l'overlay.
  useEffect(() => {
    if (!cmdParam) {
      setCommandeOuverte(null);
      return;
    }
    if (commandes.length === 0) return;
    const found = commandes.find((c) => c.id === cmdParam);
    if (found) setCommandeOuverte(found);
  }, [cmdParam, commandes]);
  const profil = (data?.profil ?? null) as ProfilActivite | null;
  const historique = (data?.historique_annuel ?? []) as {
    annee: number;
    commandes: number;
    montant: number;
    part_marche: number | null;
  }[];
  const activitesEffectives = useMemo(
    () => (data?.activites_effectives ?? []) as ActiviteEffective[],
    [data?.activites_effectives],
  );
  const activitesManuel = (data?.activites_manuel ?? []) as ActiviteManuelle[];
  const activitesDisponibles = data?.activites_disponibles === true;
  const corpsDisponibles = (data?.corps_disponibles ?? []) as {
    corps_etat: string;
    code: string;
    libelle: string;
  }[];

  // ———— Données dérivées pour l'affichage / le tri ——————————————————————————————————————————————————————————
  const principales = activitesEffectives.filter((a) => a.niveau === "principal");
  const famille = profil?.est_tce ? "TCE" : (profil?.famille_principale ?? "AUTRE");
  const vue = routeSearch.vue ?? "commandes";
  const dejaCodes = new Set(activitesEffectives.map((a) => a.code));
  const corpsDisponiblesFiltres = corpsDisponibles.filter(
    (c) => !dejaCodes.has(c.code) && c.corps_etat.toLowerCase().includes(addSearch.toLowerCase()),
  );
  const effectivesTriees = useMemo(() => {
    if (!triAct) return activitesEffectives;
    const get = (a: ActiviteEffective): number | string | null => {
      switch (triAct.key) {
        case "corps_etat":
          return a.corps_etat.toLowerCase();
        case "commandes":
          return a.commandes;
        case "partCommandes":
          return a.partCommandes;
        case "montant":
          return a.montant;
        case "niveau":
          return ORDRE_NIVEAU[a.niveau ?? "occasionnel"] ?? 3;
        default:
          return null;
      }
    };
    return trierLignes(activitesEffectives, get, triAct.dir);
  }, [activitesEffectives, triAct]);
  // États réellement présents dans les commandes de ce fournisseur (bruit numérique exclu).
  const etatsDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const c of commandes) {
      const e = (c.etat ?? "").trim();
      if (e && estValeurEtatPlausible(e)) set.add(e);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [commandes]);

  const commandesTriees = useMemo(() => {
    let base = commandes;
    if (filtresEtat.length > 0) {
      base = base.filter((c) => !!c.etat && filtresEtat.includes(c.etat));
    }
    // Sans tri choisi, les plus récentes d'abord.
    if (!triCmd)
      return trierLignes(
        base,
        (c) => timestampDateCommande(c.date_commande, c.date_demarrage),
        "desc",
      );
    const get = (c: CommandeFournisseur): number | string | null => {
      switch (triCmd.key) {
        case "date":
          // Vraie valeur temporelle (jamais la chaîne affichée), null → fin de tri.
          return timestampDateCommande(c.date_commande, c.date_demarrage);
        case "commande":
          return c.numero_commande;
        case "description":
          return c.descriptif;
        case "categorie":
          return c.categorie;
        case "corps_etat":
          return c.corps_etat;
        case "montant":
          return c.montant;
        case "tranche":
          return trancheDeCommande(c);
        case "patrimoine":
          return c.patrimoine;
        case "adresse":
          return extraireAdressePhysique(c.adresse);
        case "etat":
          return c.etat;
        default:
          return null;
      }
    };
    return trierLignes(base, get, triCmd.dir);
  }, [commandes, triCmd, filtresEtat]);
  const patrimoine = (data?.patrimoine ?? null) as {
    tranches: string[];
    batiments: string[];
    entrees: string[];
    lots: string[];
    villes: string[];
  } | null;
  const kpisAnnee = (data?.kpis_annee ?? null) as {
    annee: number | null;
    commandes: number;
    montant: number;
    evolution_commandes: number | null;
    evolution_montant: number | null;
    part_marche: number | null;
    part_marche_moyenne: number | null;
  } | null;
  const favori = estFavori(data?.fournisseur?.id);
  const anneeMax = (data?.annee_max as number | null) ?? null;
  const anneeSelect = annee ?? anneeMax;
  // Années disponibles pour le stepper KPI (historique déjà trié décroissant côté serveur).
  const anneesListe = historique.map((h) => h.annee);
  const idxAnnees = anneeSelect != null ? anneesListe.indexOf(anneeSelect) : -1;
  const anneePrecedente = idxAnnees >= 0 ? (anneesListe[idxAnnees + 1] ?? null) : null;
  const anneeSuivante = idxAnnees > 0 ? (anneesListe[idxAnnees - 1] ?? null) : null;
  const villesCarte = (data?.villes_carte ?? []) as VilleFournisseur[];
  const villesNonLocalisees = (data?.villes_non_localisees ?? []) as string[];
  const commandesSansVille = (data?.commandes_sans_ville as number | undefined) ?? 0;

  /**
   * Paramètres de recherche /adresses pour ouvrir LE patrimoine précis d'une commande
   * (même mécanisme que la navigation interne d'/adresses) :
   *  - ville + tranche + rue : le terme « rue » est le segment de l'adresse AVANT la
   *    première virgule / « - » (formats réels de la table lots : « 2  RUE DU PRESSOIR »),
   *    dérivé des données, jamais inventé ;
   *  - sinon recherche par identifiant patrimoine (code ER).
   */
  const recherchePatrimoineCommande = (c: CommandeFournisseur) => {
    const adressePhysique = extraireAdressePhysique(c.adresse);
    if (adressePhysique) {
      const segment = adressePhysique.split(",")[0]?.split(" - ")[0]?.trim();
      const rue = segment && segment.length >= 4 ? segment : adressePhysique;
      return construireSearchAdresses({
        ville: c.ville,
        tranche: c.tranche_code,
        rue,
        retour: fournisseurId,
      });
    }
    if (c.patrimoine) return construireSearchAdresses({ q: c.patrimoine, retour: fournisseurId });
    return construireSearchAdresses({
      ville: c.ville,
      tranche: c.tranche_code,
      retour: fournisseurId,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        largeur="large"
        title={fournisseur ? libelleEntreprise(fournisseur.nom) : "Fournisseur"}
        subtitle={
          (data?.aliases as { identifiant_source?: string }[] | undefined)?.length
            ? `Numéro ${(data?.aliases as { identifiant_source?: string }[])
                .map((a) => a.identifiant_source)
                .join(", ")}`
            : "Aucun numéro de fournisseur connu"
        }
      >
        {fournisseur ? (
          <Button onClick={() => setEditOpen(true)}>
            <Pencil className="size-4" /> Modifier
          </Button>
        ) : null}
        {fournisseur ? (
          <Button variant={favori ? "default" : "outline"} onClick={onToggleFavori}>
            <Star className={`size-4 ${favori ? "fill-current" : ""}`} />{" "}
            {favori ? "Favori" : "Favoris"}
          </Button>
        ) : null}
        <Button asChild variant="outline">
          {/* Retour contextuel (P0-2) : restaure les filtres/tri de la liste s'ils ont
                été persistés (sessionStorage) par /fournisseurs — sinon liste vierge. */}
          <Link to="/fournisseurs" search={retourListeSearch}>
            Tous les fournisseurs
          </Link>
        </Button>
      </PageHeader>

      <main className={cn(LARGEUR_PAGE.large, "space-y-4 py-4")}>
        {isLoading ? (
          <EtatChargement />
        ) : error ? (
          <EtatErreur erreur={error} surReessayer={() => void refetch()} />
        ) : !fournisseur ? (
          <EtatVide
            titre="Fournisseur introuvable"
            texte="Cette fiche n'existe pas ou a été supprimée."
            action={
              <Button asChild variant="outline">
                <Link to="/fournisseurs" search={retourListeSearch}>
                  Voir tous les fournisseurs
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            <section
              aria-label={`Chiffres ${anneeSelect ?? ""}`}
              className="overflow-hidden rounded-lg border bg-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant={PROFIL_TON[famille] ?? "outline"}>
                    {famille === "AUTRE" ? "Autre famille" : `Famille ${famille}`}
                  </Badge>
                  {principales.length ? (
                    <span className="font-medium">
                      {principales.map((a) => a.corps_etat).join(", ")}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Aucune activité principale</span>
                  )}
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="outline"
                    className="size-8"
                    disabled={anneePrecedente == null}
                    onClick={() => anneePrecedente != null && changerAnnee(anneePrecedente)}
                    title={
                      anneePrecedente != null
                        ? `Année précédente (${anneePrecedente})`
                        : "Aucune année précédente"
                    }
                    aria-label="Année précédente"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <div className="w-40">
                    <Select
                      value={anneeSelect != null ? String(anneeSelect) : "all"}
                      onValueChange={(v) => changerAnnee(v === "all" ? null : Number(v))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Année" />
                      </SelectTrigger>
                      <SelectContent>
                        {historique.length > 0 ? (
                          historique.map((h) => (
                            <SelectItem key={h.annee} value={String(h.annee)}>
                              {h.annee}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="all">Aucune année</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    size="icon"
                    variant="outline"
                    className="size-8"
                    disabled={anneeSuivante == null}
                    onClick={() => anneeSuivante != null && changerAnnee(anneeSuivante)}
                    title={
                      anneeSuivante != null ? `Année suivante (${anneeSuivante})` : "Dernière année"
                    }
                    aria-label="Année suivante"
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
              <BandeauChiffres
                chiffres={[
                  {
                    label: "Commandes",
                    valeur: kpisAnnee?.commandes ?? 0,
                    note: <Evolution v={kpisAnnee?.evolution_commandes} />,
                  },
                  {
                    label: "Montant engagé",
                    valeur: money0(kpisAnnee?.montant ?? 0),
                    note: <Evolution v={kpisAnnee?.evolution_montant} />,
                  },
                  {
                    label: "Montant moyen",
                    valeur: kpisAnnee?.commandes
                      ? money0(kpisAnnee.montant / kpisAnnee.commandes)
                      : "–",
                    note: "par commande",
                  },
                  {
                    label: "Part de marché",
                    valeur: pct(kpisAnnee?.part_marche),
                    note: `${pct(kpisAnnee?.part_marche_moyenne)} en moyenne`,
                  },
                ]}
              />
            </section>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section
                aria-label="Détail du fournisseur"
                className="min-w-0 overflow-hidden rounded-lg border bg-card"
              >
                <div className="border-b px-4">
                  <Segments
                    label="Détail du fournisseur"
                    variante="onglets"
                    valeur={vue}
                    surChange={(v) =>
                      navigate({
                        search: (prev) => ({ ...prev, vue: v === "commandes" ? undefined : v }),
                        replace: true,
                      })
                    }
                    options={[
                      { valeur: "commandes", label: "Commandes", compte: commandes.length },
                      {
                        valeur: "activites",
                        label: "Activités",
                        compte: activitesEffectives.length,
                      },
                      { valeur: "annees", label: "Année par année" },
                      { valeur: "patrimoine", label: "Patrimoine" },
                    ]}
                  />
                </div>

                {vue === "commandes" ? (
                  <div className="tableau-cadre">
                    <table className="tableau">
                      <thead>
                        <tr>
                          <EnTeteTris
                            tri={triAfficheCmd}
                            surTri={triClickCmd}
                            tris={[
                              { cle: "date", label: "Date" },
                              { cle: "commande", label: "N°" },
                            ]}
                          />
                          <EnTeteTris
                            tri={triAfficheCmd}
                            surTri={triClickCmd}
                            tris={[
                              { cle: "description", label: "Travaux" },
                              { cle: "categorie", label: "Catégorie" },
                              { cle: "corps_etat", label: "Corps d'état" },
                            ]}
                          />
                          <EnTeteTris
                            tri={triAfficheCmd}
                            surTri={triClickCmd}
                            tris={[
                              { cle: "adresse", label: "Adresse" },
                              { cle: "tranche", label: "Tranche" },
                              { cle: "patrimoine", label: "Lot" },
                            ]}
                          />
                          <EnTeteTri cle="montant" tri={triAfficheCmd} surTri={triClickCmd} droite>
                            Engagé
                          </EnTeteTri>
                          <th>
                            <Popover>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  className="flex items-center gap-1 font-semibold hover:text-primary"
                                  title="Filtrer par état"
                                >
                                  État
                                  {filtresEtat.length > 0 ? (
                                    <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                                      {filtresEtat.length}
                                    </span>
                                  ) : (
                                    <FilterX className="size-3" />
                                  )}
                                </button>
                              </PopoverTrigger>
                              <PopoverContent className="w-64 p-3" align="start">
                                <div className="space-y-2">
                                  <p className="text-xs font-semibold text-muted-foreground">
                                    Filtrer par état ({filtresEtat.length})
                                  </p>
                                  {etatsDisponibles.length === 0 ? (
                                    <p className="text-xs text-muted-foreground">
                                      Aucun état disponible.
                                    </p>
                                  ) : (
                                    <div className="max-h-48 space-y-0.5 overflow-y-auto">
                                      {etatsDisponibles.map((e) => (
                                        <label
                                          key={e}
                                          className="flex cursor-pointer items-center gap-2 rounded p-1 hover:bg-muted/50"
                                        >
                                          <Checkbox
                                            checked={filtresEtat.includes(e)}
                                            onCheckedChange={() =>
                                              setFiltresEtat((p) =>
                                                p.includes(e)
                                                  ? p.filter((x) => x !== e)
                                                  : [...p, e],
                                              )
                                            }
                                          />
                                          <span className="text-xs font-medium">{e}</span>
                                        </label>
                                      ))}
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between gap-2 border-t pt-2">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setFiltresEtat([])}
                                      disabled={filtresEtat.length === 0}
                                    >
                                      Effacer le filtre
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => triClickCmd("etat")}
                                      title="Trier par état (croissant/décroissant)"
                                    >
                                      Tri{" "}
                                      {triCmd?.key === "etat" && triCmd.dir === "desc" ? "↓" : "↑"}
                                    </Button>
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {commandesTriees.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8! text-center text-muted-foreground">
                              {commandes.length
                                ? "Aucune commande dans cet état."
                                : "Aucune commande rattachée."}
                            </td>
                          </tr>
                        ) : null}
                        {commandesTriees.map((c) => (
                          <tr key={c.numero_commande}>
                            <td className="whitespace-nowrap">
                              {formatDateCommandeFr(c.date_commande) ??
                                formatDateCommandeFr(c.date_demarrage) ??
                                c.date_demarrage ??
                                "–"}
                              <button
                                type="button"
                                onClick={() => {
                                  setCommandeOuverte(c);
                                  // L'URL porte la fiche ouverte : le retour du navigateur la ferme.
                                  if (c.id)
                                    navigate({
                                      search: (prev) => ({ ...prev, cmd: c.id ?? undefined }),
                                    });
                                }}
                                className="block cursor-pointer text-xs font-medium text-primary hover:underline"
                                title="Ouvrir la fiche commande"
                              >
                                N° {c.numero_commande}
                              </button>
                            </td>
                            <td className="min-w-56">
                              <span className="line-clamp-2 font-medium">
                                {c.descriptif ?? "–"}
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {[c.categorie, c.corps_etat].filter(Boolean).join(" · ")}
                              </span>
                            </td>
                            <td className="min-w-44">
                              {extraireAdressePhysique(c.adresse) ?? "–"}
                              <span className="block text-xs text-muted-foreground">
                                {trancheDeCommande(c) ? `Tranche ${trancheDeCommande(c)}` : null}
                                {c.patrimoine || c.tranche_code ? (
                                  <Link
                                    to="/adresses"
                                    search={recherchePatrimoineCommande(c)}
                                    className="ml-2 font-medium text-primary hover:underline"
                                    title="Ouvrir ce lieu dans Patrimoine"
                                  >
                                    {c.patrimoine ?? "Voir la fiche"}
                                  </Link>
                                ) : null}
                                {c.patrimoine_ambigu ? (
                                  <span
                                    className="ml-2 font-medium text-warning-text"
                                    title="Rattachement patrimoine ambigu"
                                  >
                                    à vérifier
                                  </span>
                                ) : null}
                              </span>
                            </td>
                            <td className="tabnum whitespace-nowrap text-right font-medium">
                              {money0(c.montant)}
                            </td>
                            <td>{c.etat ?? "–"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : vue === "activites" ? (
                  <>
                    <div className="flex justify-end border-b px-4 py-2">
                      {activitesDisponibles ? (
                        editActivites ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive"
                              onClick={() => setResetOpen(true)}
                              disabled={activitesManuel.length === 0}
                            >
                              <RotateCcw className="size-3.5" /> Réinitialiser les niveaux
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditActivites(false)}
                            >
                              Terminer
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditActivites(true)}
                          >
                            <Pencil className="size-3.5" /> Modifier les activités
                          </Button>
                        )
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          La modification des activités n'est pas encore activée.
                        </span>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="tableau">
                        <thead>
                          <tr>
                            <EnTeteTri cle="corps_etat" tri={triAfficheAct} surTri={triClickAct}>
                              Lot de travaux
                            </EnTeteTri>
                            <EnTeteTri
                              cle="commandes"
                              tri={triAfficheAct}
                              surTri={triClickAct}
                              droite
                            >
                              Commandes
                            </EnTeteTri>
                            <EnTeteTri
                              cle="partCommandes"
                              tri={triAfficheAct}
                              surTri={triClickAct}
                              droite
                            >
                              Part d'activité
                            </EnTeteTri>
                            <EnTeteTri
                              cle="montant"
                              tri={triAfficheAct}
                              surTri={triClickAct}
                              droite
                            >
                              Montant
                            </EnTeteTri>
                            <EnTeteTri cle="niveau" tri={triAfficheAct} surTri={triClickAct}>
                              Niveau
                            </EnTeteTri>
                          </tr>
                        </thead>
                        <tbody>
                          {effectivesTriees.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8! text-center text-muted-foreground">
                                Aucune activité.{" "}
                                {activitesDisponibles ? "Ajoutez un corps d'état." : ""}
                              </td>
                            </tr>
                          ) : null}
                          {effectivesTriees.map((a) => (
                            <tr key={a.code}>
                              <td>{a.corps_etat}</td>
                              <td className="tabnum text-right">{a.commandes}</td>
                              <td className="tabnum text-right">
                                {a.commandes > 0 ? pct(a.partCommandes) : "–"}
                              </td>
                              <td className="tabnum whitespace-nowrap text-right font-medium">
                                {money0(a.montant)}
                              </td>
                              <td>
                                <span className="flex items-center gap-2">
                                  {editActivites && activitesDisponibles ? (
                                    <Select
                                      value={a.niveau_manuel ?? a.niveau_auto ?? "occasionnel"}
                                      onValueChange={(v) =>
                                        changerNiveauSelect(a, v as ProfilNiveau)
                                      }
                                    >
                                      <SelectTrigger className="h-7 w-44 text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="principal">Principal</SelectItem>
                                        <SelectItem value="secondaire">Secondaire</SelectItem>
                                        <SelectItem value="occasionnel">Occasionnel</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  ) : (
                                    <NiveauBadge niveau={a.niveau} />
                                  )}
                                  {a.niveau_manuel ? (
                                    <TooltipProvider>
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <span className="inline-flex cursor-help" tabIndex={0}>
                                            <Info className="size-3.5 text-warning" />
                                          </span>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          {a.niveau_auto == null || a.commandes === 0
                                            ? "Ajout manuel — corps d'état ajouté par l'utilisateur"
                                            : "Modification manuelle — niveau défini par l'utilisateur"}
                                        </TooltipContent>
                                      </Tooltip>
                                    </TooltipProvider>
                                  ) : null}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {editActivites && activitesDisponibles ? (
                      <div className="border-t p-3">
                        <p className="mb-2 text-xs font-semibold text-muted-foreground">
                          Ajouter un lot de travaux
                        </p>
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="relative min-w-[240px] flex-1">
                            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                            <Input
                              value={addSearch}
                              onChange={(e) => setAddSearch(e.target.value)}
                              placeholder="Rechercher un corps d'état…"
                              className="pl-8"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Niveau initial</Label>
                            <Select
                              value={addNiveau}
                              onValueChange={(v) => setAddNiveau(v as ProfilNiveau)}
                            >
                              <SelectTrigger className="h-8 w-44 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="principal">Principal</SelectItem>
                                <SelectItem value="secondaire">Secondaire</SelectItem>
                                <SelectItem value="occasionnel">Occasionnel</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button
                            size="sm"
                            onClick={() => {
                              const c = corpsDisponiblesFiltres[0];
                              if (c) ajouterActivite(c.code, c.corps_etat, addNiveau);
                            }}
                            disabled={
                              corpsDisponiblesFiltres.length === 0 || saveActMutation.isPending
                            }
                          >
                            Ajouter
                          </Button>
                        </div>
                        <div className="mt-2 max-h-44 space-y-0.5 overflow-y-auto">
                          {corpsDisponiblesFiltres.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              Aucun corps d'état disponible (les corps réels du suivi sont déjà
                              présents ou la recherche ne correspond à rien).
                            </p>
                          ) : (
                            corpsDisponiblesFiltres.map((c) => (
                              <button
                                key={c.code}
                                type="button"
                                onClick={() => ajouterActivite(c.code, c.corps_etat, addNiveau)}
                                className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-muted"
                              >
                                <span>{c.corps_etat}</span>
                                <Plus className="size-3.5 text-success" />
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : vue === "annees" ? (
                  <AnneeParAnnee
                    historique={trierHistoriqueAnnuelDesc(historique)}
                    choisie={anneeSelect}
                    surAnnee={changerAnnee}
                  />
                ) : (
                  <div className="space-y-4 p-4 text-sm">
                    {villesCarte.length > 0 ? (
                      <table className="tableau rounded-md border">
                        <thead>
                          <tr>
                            <th>Ville</th>
                            <th className="text-right">Commandes</th>
                            <th className="text-right">Engagé</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...villesCarte]
                            .sort((a, b) => b.commandes - a.commandes)
                            .map((v) => (
                              <tr key={v.ville}>
                                <td>
                                  <Link
                                    to="/adresses"
                                    search={construireSearchAdresses({
                                      ville: v.ville,
                                      retour: fournisseurId,
                                    })}
                                    className="font-medium text-primary hover:underline"
                                  >
                                    {v.ville}
                                  </Link>
                                </td>
                                <td className="tabnum text-right">{v.commandes}</td>
                                <td className="tabnum text-right">{money0(v.montant)}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    ) : null}
                    <dl className="space-y-3">
                      {(
                        [
                          ["Villes", patrimoine?.villes],
                          ["Tranches", patrimoine?.tranches],
                          ["Bâtiments", patrimoine?.batiments],
                          ["Entrées", patrimoine?.entrees],
                          ["Lots", patrimoine?.lots],
                        ] as const
                      ).map(([label, valeurs]) => (
                        <div key={label} className="grid gap-1 sm:grid-cols-[8rem_1fr]">
                          <dt className="text-muted-foreground">
                            {label} ({valeurs?.length ?? 0})
                          </dt>
                          <dd>{valeurs?.join(", ") || "–"}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </section>

              <div className="space-y-4">
                <Panneau titre="Contacts" compte={contacts.length}>
                  {contacts.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-muted-foreground">
                      Aucun contact renseigné.{" "}
                      <button
                        type="button"
                        onClick={() => setEditOpen(true)}
                        className="cursor-pointer font-medium text-primary hover:underline"
                      >
                        Ajouter un contact
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y text-sm">
                      {contacts.map((c) => (
                        <li key={c.id} className="space-y-0.5 px-4 py-3">
                          <p className="font-medium">{c.nom}</p>
                          {c.fonction ? (
                            <p className="text-xs text-muted-foreground">{c.fonction}</p>
                          ) : null}
                          {c.email ? (
                            <a
                              href={`mailto:${c.email}`}
                              className="flex items-center gap-1.5 break-all text-primary hover:underline"
                            >
                              <Mail className="size-3.5 shrink-0" /> {c.email}
                            </a>
                          ) : null}
                          {c.telephone ? (
                            <a
                              href={`tel:${c.telephone.replace(/[^+\d]/g, "")}`}
                              className="flex items-center gap-1.5 text-primary hover:underline"
                            >
                              <Phone className="size-3.5 shrink-0" /> {c.telephone}
                            </a>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </Panneau>
                <Panneau titre="Où il intervient">
                  <div className="h-60 bg-muted/40">
                    {villesCarte.length > 0 ? (
                      <CarteVillesClient villes={villesCarte} />
                    ) : (
                      <p className="flex h-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
                        Aucune ville géolocalisable pour ce fournisseur.
                      </p>
                    )}
                  </div>
                  {villesCarte.length > 0 ? (
                    <p className="border-t px-4 py-2 text-xs text-muted-foreground">
                      Plus le cercle est grand, plus il y a de commandes.
                    </p>
                  ) : null}
                  {villesNonLocalisees.length > 0 || commandesSansVille > 0 ? (
                    <div className="border-t bg-warning/10 px-4 py-2.5">
                      <p className="text-xs font-semibold text-warning-text">
                        Villes absentes de la carte
                      </p>
                      <p className="mt-0.5 text-xs text-warning-text">
                        {villesNonLocalisees.length > 0 ? villesNonLocalisees.join(", ") : ""}
                        {commandesSansVille > 0
                          ? `${villesNonLocalisees.length > 0 ? " · " : ""}${commandesSansVille} commande(s) sans ville déterminée`
                          : ""}
                      </p>
                    </div>
                  ) : null}
                </Panneau>
                <Panneau titre="Identité">
                  <dl className="space-y-2 px-4 py-3 text-sm">
                    <Ligne label="Référence ISIS" value={refIsis} />
                    <Ligne label="Numéro interne" value={franNum} />
                    {autresAlias.map((a) => (
                      <Ligne key={a.id} label={a.source} value={a.identifiant_source} />
                    ))}
                    <Ligne
                      label="Adresse"
                      value={[fournisseur.adresse, fournisseur.complement_adresse]
                        .filter(Boolean)
                        .join(", ")}
                    />
                    <Ligne
                      label="Ville"
                      value={[fournisseur.code_postal, fournisseur.ville].filter(Boolean).join(" ")}
                    />
                    <Ligne label="Pays" value={fournisseur.pays} />
                    <Ligne label="Site web" value={fournisseur.site_web} />
                    <Ligne label="Notes" value={fournisseur.notes} />
                  </dl>
                  <p className="border-t px-4 py-2 text-xs text-muted-foreground">
                    Le numéro interne (FRAN_NUM) se rattache à la main, jamais automatiquement.
                  </p>
                </Panneau>
              </div>
            </div>
          </>
        )}
      </main>

      <ModifierFournisseurDialog
        key={fournisseurId}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        fournisseur={fournisseur}
        contacts={contacts}
        onSave={(payload) => updateMutation.mutate(payload)}
        pending={updateMutation.isPending}
      />

      <ReinitialiserActivitesDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        activites={activitesEffectives}
        onConfirmer={reinitialiserActivites}
        pending={saveActMutation.isPending}
      />

      <CommandeFicheDialog
        commande={
          commandeOuverte
            ? ({
                // Fallback d'affichage pour les lignes Historique CMD sans commande suivi
                // (id null → aucun enrichissement possible) : toutes les données disponibles
                // de la CommandeFournisseur sont transmises. Dès qu'un `commandeId` existe,
                // le composant charge la fiche COMPLÈTE (même modèle que le Dashboard) et
                // ce fallback n'est jamais utilisé pour le rendu.
                id: commandeOuverte.id ?? undefined,
                numero_commande: commandeOuverte.numero_commande,
                descriptif: commandeOuverte.descriptif ?? undefined,
                corps_etat: commandeOuverte.corps_etat ?? undefined,
                tranche_code: commandeOuverte.tranche_code ?? undefined,
                lot_code: commandeOuverte.lot_code ?? undefined,
                batiment: commandeOuverte.batiment ?? undefined,
                adresse: commandeOuverte.adresse ?? undefined,
                annee_exercice: commandeOuverte.annee ?? undefined,
                etat_commande: commandeOuverte.etat ?? undefined,
                etat_travaux: commandeOuverte.etat ?? undefined,
                engage: commandeOuverte.montant,
                date_demarrage: commandeOuverte.date_demarrage ?? undefined,
                psp_date_commande: commandeOuverte.date_commande ?? undefined,
                psp_corps_etat_libelle: commandeOuverte.nature_travaux ?? undefined,
                psp_patrimoine: commandeOuverte.patrimoine ?? undefined,
                psp_fournisseur: commandeOuverte.fournisseur_source_code ?? undefined,
                psp_numero_commande_interne: commandeOuverte.numero_commande,
              } as unknown as CommandeTravauxEnrichie)
            : null
        }
        commandeId={commandeOuverte?.id ?? null}
        open={!!commandeOuverte}
        onClose={() => {
          setCommandeOuverte(null);
          // Fermeture back-aware : retire `?cmd=` en conservant les autres paramètres (annee).
          if (cmdParam) navigate({ search: (prev) => ({ ...prev, cmd: undefined }) });
        }}
        readOnly
      />
    </div>
  );
}

function Ligne({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "min-w-0 whitespace-pre-line break-words text-right",
          value ? "font-medium" : "text-muted-foreground",
        )}
      >
        {value || "Non renseigné"}
      </dd>
    </div>
  );
}

/** Évolution par rapport à l'année précédente, sous un chiffre. */
function Evolution({ v }: { v: number | null | undefined }) {
  return v == null ? (
    <>Pas d'année à comparer</>
  ) : (
    <>
      <EvoCell v={v} /> sur un an
    </>
  );
}

/** Une ligne par année ; la barre compare les montants engagés, un clic choisit l'année. */
function AnneeParAnnee({
  historique,
  choisie,
  surAnnee,
}: {
  historique: { annee: number; commandes: number; montant: number; part_marche: number | null }[];
  choisie: number | null;
  surAnnee: (annee: number) => void;
}) {
  if (historique.length === 0)
    return <EtatVide className="border-0" titre="Aucune commande enregistrée" />;
  const max = Math.max(1, ...historique.map((h) => h.montant));
  return (
    <div className="overflow-x-auto">
      <table className="tableau">
        <thead>
          <tr>
            <th>Année</th>
            <th className="text-right">Commandes</th>
            <th className="w-full">
              <span className="sr-only">Comparaison des montants</span>
            </th>
            <th className="text-right">Engagé</th>
            <th className="text-right">Part de marché</th>
          </tr>
        </thead>
        <tbody>
          {historique.map((h) => (
            <tr key={h.annee} aria-selected={h.annee === choisie}>
              <td>
                <button
                  type="button"
                  onClick={() => surAnnee(h.annee)}
                  className="tabnum cursor-pointer font-medium text-primary hover:underline"
                >
                  {h.annee}
                </button>
              </td>
              <td className="tabnum text-right">{h.commandes}</td>
              <td aria-hidden>
                <span
                  className="block h-2.5 min-w-px rounded-r-sm bg-primary/60"
                  style={{ width: `${(Math.max(0, h.montant) / max) * 100}%` }}
                />
              </td>
              <td className="tabnum whitespace-nowrap text-right font-medium">
                {money0(h.montant)}
              </td>
              <td className="tabnum text-right">{pct(h.part_marche)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
