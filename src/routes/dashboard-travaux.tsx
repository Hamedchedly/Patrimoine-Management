import { useMemo, useState, useEffect, useCallback, lazy, Suspense, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, createFileRoute } from "@tanstack/react-router";
import * as SliderPrimitive from "@radix-ui/react-slider";
import {
  ETATS_METIER,
  buildDataVilles,
  etatMetier,
  exerciceCourant,
  formatDateImportFr,
  getAlertesCommande,
  getDernierImportExercice,
  matchesAnnee,
  secteurDe,
  sliderYearDomain,
  villeDeCommande,
  visibleParPerimetre,
  yearRangeInitial,
} from "@/lib/travaux";
import {
  AlertTriangle,
  FilterX,
  Search,
  Upload,
  History,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Loader2,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { CarteChiffre } from "@/components/commun/Indicateurs";
import { Segments } from "@/components/commun/Segments";
import PspSecteurBadge from "@/components/preparation-psp/PspSecteurBadge";
import { messageErreur } from "@/lib/erreurs";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import {
  getTravauxDashboard,
  getCommandeHistorique,
  updateCommandeTravaux,
  resolveHistoriqueTravaux,
  checkTravauxLatestImport,
  type CommandeTravaux,
  type CommandeTravauxEnrichie,
  type HistoriqueTravaux,
  type TravauxDashboardData,
} from "@/lib/travaux/dashboard.functions";
import { getVillesGeo, type VilleGeo } from "@/lib/geo/functions";
import { calculerStatsSuiviAnnuel, detecterLBIncoherentes } from "@/lib/travaux/suivi.stats";
import { normaliserVille } from "@/lib/geo";
import {
  construireCleMetierCommande,
  extraireChargePsp,
  type TypeDecisionPsp,
} from "@/lib/psp/validation";
import { getPspDecision, savePspDecision } from "@/lib/psp/validation.functions";
import { getFournisseursPourCommandes } from "@/lib/fournisseurs/functions";
import { money0 } from "@/lib/formats";
import { construireSearchAdresses } from "@/lib/adresses";
import CommandeFicheDialog, {
  type DecideState,
  type FicheFournisseurInfo,
} from "@/components/CommandeFicheDialog";
import { EtiquetteTranche } from "@/components/tranches/EtiquetteTranche";
import { useEtiquettesTranches } from "@/lib/tranches/etiquettes.hooks";

export const Route = createFileRoute("/dashboard-travaux")({
  // `?commande=` porte un NUMÉRO de commande (TanStack JSON-parse → number) ;
  // `?de=`/`?a=` persistent la plage d'années (exercice) du slider (Phase 6B).
  validateSearch: (s: Record<string, unknown>) => {
    const nombre = (v: unknown): number | undefined =>
      typeof v === "number" || typeof v === "string" ? Number(v) : undefined;
    return {
      commande:
        typeof s["commande"] === "string" || typeof s["commande"] === "number"
          ? String(s["commande"])
          : undefined,
      de: nombre(s["de"]),
      a: nombre(s["a"]),
    };
  },
  head: () => ({
    meta: [
      { title: "Budget · Patrimoine S11" },
      {
        name: "description",
        content: "Budget programmé, engagé et payé des travaux, par catégorie, ville et commande.",
      },
    ],
  }),
  component: DashboardTravauxPage,
});

type Commande = CommandeTravauxEnrichie;

type ClassementRow = {
  label: string;
  value: number;
  ville?: string;
  adresse?: string;
  tranche?: string;
};
const SECTEURS = ["GT", "GE", "CP"] as const;
const PAGE_SIZE = 20;
// Valeurs vides stables : évitent de recalculer tout l'écran pendant le chargement.
const VIDE: Pick<
  TravauxDashboardData,
  "commandes" | "historique" | "imports" | "tranchesDetails" | "adresseRuesParTranche"
> = { commandes: [], historique: [], imports: [], tranchesDetails: [], adresseRuesParTranche: {} };

const text = (value: unknown) => (value == null ? "" : String(value));

/** Slider d'années (double curseur Radix) : remplace les <input type="range"> natifs. */
function YearRangeSlider({
  min,
  max,
  value,
  onChange,
}: {
  min: number;
  max: number;
  value: [number, number];
  onChange: (value: [number, number]) => void;
}) {
  return (
    <SliderPrimitive.Root
      min={min}
      max={max}
      step={1}
      value={value}
      onValueChange={(v) => onChange([v[0] as number, v[1] as number])}
      className="relative flex w-full touch-none select-none items-center"
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-secondary">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border-2 border-primary/40 bg-card shadow transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
      <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border-2 border-primary/40 bg-card shadow transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
    </SliderPrimitive.Root>
  );
}

/** Normalisation et matching de villes + secteur dérivé : helpers importés de "@/lib/travaux"
 * (secteurDe, villeDeCommande, buildDataVilles). */

const yearOf = (row: Commande) => {
  if (row.annee_exercice) return String(row.annee_exercice);
  const date = row.date_demarrage || row.date_fin_travaux || row.date_communication;
  return date ? date.slice(0, 4) : "Sans année";
};

function MultiSelect({
  label,
  compte,
  options,
  selected,
  onChange,
}: {
  /** Texte sans sélection, par exemple « Toutes les villes ». */
  label: string;
  /** Nom compté avec une sélection, par exemple « villes ». */
  compte: string;
  options: { label: string; value: string; sub?: string }[];
  selected: string[];
  onChange: (vals: string[]) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 w-full justify-between font-normal">
          <span className="truncate">
            {selected.length === 0
              ? label
              : selected.length === 1
                ? (options.find((o) => o.value === selected[0])?.label ?? selected[0])
                : `${selected.length} ${compte}`}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="max-h-72 overflow-y-auto p-1">
          {options.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Aucun choix disponible.</p>
          ) : null}
          {options.map((opt) => (
            <label
              key={opt.value}
              className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Checkbox
                checked={selected.includes(opt.value)}
                onCheckedChange={(v) =>
                  onChange(v ? [...selected, opt.value] : selected.filter((x) => x !== opt.value))
                }
                className="mt-0.5"
              />
              <span>
                {opt.label}
                {opt.sub ? (
                  <span className="block text-xs text-muted-foreground">{opt.sub}</span>
                ) : null}
              </span>
            </label>
          ))}
        </div>
        {selected.length > 0 ? (
          <div className="border-t p-1">
            <Button variant="ghost" size="sm" className="w-full" onClick={() => onChange([])}>
              Tout décocher
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

const DashboardMap = lazy(() => import("@/components/map/DashboardMap"));

function ClientOnlyMap({
  dataVilles,
  missing,
}: {
  dataVilles: {
    ville: string;
    lat: number;
    lng: number;
    value: number;
    count: number;
    paye: number;
  }[];
  missing: number;
}) {
  const [isClient, setIsClient] = useState(false);
  useEffect(() => {
    setIsClient(true);
  }, []);
  if (!isClient)
    return (
      <div className="h-full w-full bg-muted/40 flex items-center justify-center text-xs font-semibold text-muted-foreground">
        Chargement de la carte…
      </div>
    );

  return (
    <Suspense
      fallback={
        <div className="h-full w-full bg-muted/40 flex items-center justify-center text-xs font-semibold text-muted-foreground">
          Chargement de la carte…
        </div>
      }
    >
      <DashboardMap dataVilles={dataVilles} missing={missing} />
    </Suspense>
  );
}

function DashboardTravauxPage() {
  const queryClient = useQueryClient();
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const updateCommande = useServerFn(updateCommandeTravaux);
  const resolveHistory = useServerFn(resolveHistoriqueTravaux);
  const fetchCheckImport = useServerFn(checkTravauxLatestImport);
  const fetchGetDecision = useServerFn(getPspDecision);
  const saveDecision = useServerFn(savePspDecision);

  const { data, isLoading, isError, error, refetch } = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
  });

  const fetchVillesGeo = useServerFn(getVillesGeo);
  const { data: villesGeo } = useQuery<VilleGeo[]>({
    queryKey: ["villes-geo"],
    queryFn: () => fetchVillesGeo(),
    staleTime: 1000 * 60 * 30,
  });

  const allCommandes = data?.commandes ?? VIDE.commandes;
  const routeSearch = Route.useSearch();
  const navigate = Route.useNavigate();
  const commandeParam = routeSearch.commande;
  const historique = data?.historique ?? VIDE.historique;
  const recentImports = data?.imports ?? VIDE.imports;
  const tranchesDetails = data?.tranchesDetails ?? VIDE.tranchesDetails;
  // V8.18 — étiquettes des tranches (VEFA, RACHAT…) affichées sous le TR du journal.
  const etiquettes = useEtiquettesTranches();
  const etiquettesParTranche = etiquettes.etiquettesParTranche;
  // V8.16x — rue réelle par tranche (mode des lots) pour un journal lisible.
  const adresseRuesParTranche = data?.adresseRuesParTranche ?? VIDE.adresseRuesParTranche;

  // V8.12 — LIGNES ANNUELLES SANS COMMANDE (matérialisées origine='suivi') : exposées dans
  // le tableau du Dashboard + KPI/barres. Forme « commande-like » (sans n° de commande).
  const lignesSuiviRows = useMemo<CommandeTravauxEnrichie[]>(() => {
    const lignesSuivi = data?.lignesSuivi ?? [];
    return lignesSuivi.map((l: Record<string, unknown>): CommandeTravauxEnrichie => {
      const trancheCode = l["tranche_code"] ? String(l["tranche_code"]) : null;
      const detail = tranchesDetails.find((td) => td.code === trancheCode);
      const programme = (l["programme"] as Record<string, number> | undefined) ?? {};
      // V8.16 — année d'exercice : colonne dédiée si présente (migration V8.16), sinon
      // dérivée des clés de `programme` (une ligne suivi matérialisée = une seule année).
      const anneeExercice =
        typeof l["annee_exercice"] === "number" && Number.isFinite(Number(l["annee_exercice"]))
          ? Number(l["annee_exercice"])
          : (() => {
              const annees = Object.keys(programme)
                .map(Number)
                .filter((a) => Number.isFinite(a) && (programme[String(a)] ?? 0) > 0);
              return annees.length ? Math.max(...annees) : null;
            })();
      return {
        id: String(l["id"]),
        sans_commande: true,
        numero_commande: "",
        secteur: null,
        tranche_code: trancheCode,
        lot_code: null,
        batiment: null,
        charge_clientele: null,
        adresse:
          adresseRuesParTranche[trancheCode ?? ""] ??
          (detail ? [detail.libelle, detail.localite].filter(Boolean).join(" – ") : null),
        nature_analytique: l["categorie"] ? String(l["categorie"]) : null,
        corps_etat: l["corps_etat"] ? String(l["corps_etat"]) : null,
        charge_operation: null,
        ligne_budget: l["ligne_budget"] ? String(l["ligne_budget"]) : null,
        descriptif: l["nature_travaux"] ? String(l["nature_travaux"]) : null,
        budget:
          anneeExercice != null ? Number(programme[String(anneeExercice)] ?? 0) || null : null,
        numero_fournisseur: null,
        fournisseur: null,
        etat_commande: null,
        // V8.16 — engagé/payé réels des lignes sans commande (colonnes migration V8.16).
        engage: Number(l["montant_engage"]) || 0,
        ecart: null,
        paye: Number(l["montant_paye"]) || 0,
        solde: null,
        etat_travaux: null,
        date_demarrage: null,
        date_fin_travaux: null,
        observations: null,
        support_communication: null,
        date_communication: null,
        annee_exercice: anneeExercice,
        classification_programmation: null,
        classification_secteur: null,
        actif: true,
        created_at: "",
        updated_at: "",
      };
    });
  }, [data?.lignesSuivi, tranchesDetails, adresseRuesParTranche]);

  // Conflits/doublons non résolus par commande (indicateur « ACT. ») — défini avant le
  // filtre `filteredJournal` afin qu'il puisse les prendre en compte.
  const historyMap = useMemo(() => {
    const map = new Map<string, HistoriqueTravaux>();
    historique.forEach((h) => {
      if (!h.resolu && !map.has(h.commande_id)) map.set(h.commande_id, h);
    });
    return map;
  }, [historique]);

  // Exercice courant (jamais codé en dur) — utilisé pour l'état dérivé « Pas réalisé ».
  const exercice = exerciceCourant();

  // Dernier import de l'EXERCICE COURANT (en-tête) — indépendant du slider d'années.
  // Un import 2025 effectué après un import 2026 ne modifie pas cette date.
  const dernierImportExercice = useMemo(
    () => getDernierImportExercice(recentImports, exercice),
    [recentImports, exercice],
  );

  // Vérification manuelle d'un éventuel nouvel import (bouton « ACTUALISER ») : voir la
  // définition de `handleCheckImport` plus bas, après les états de modales (il réévalue
  // aussi l'alerte « Analyse des Erreurs d'Import » à partir des données réellement rechargées).

  // États Filtres
  // Sélection initiale : exercice courant uniquement ([exercice, exercice]), SAUF si
  // l'URL porte une plage persistée (`?de=&a=`, Phase 6B). Le domaine accessible
  // (sliderYearDomain) reste toutes les années — les deux sont distincts.
  const [yearRange, setYearRange] = useState<[number, number]>([
    routeSearch.de ?? exercice,
    routeSearch.a ?? exercice,
  ]);

  // Phase 6B : persiste la plage d'années (exercice) dans l'URL → partageable et
  // conservée lors du retour navigateur (ex. depuis /adresses) et de l'ouverture de fiche.
  useEffect(() => {
    navigate({
      replace: true,
      search: (prev) => ({ ...prev, de: yearRange[0], a: yearRange[1] }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearRange[0], yearRange[1]]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [progFilter, setProgFilter] = useState({ prog: true, hors: true });
  const [selectedSectors, setSelectedSectors] = useState<string[]>([...SECTEURS]);
  const [selectedTranches, setSelectedTranches] = useState<string[]>([]);
  const [selectedVilles, setSelectedVilles] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedEtats, setSelectedEtats] = useState<string[]>([]);
  const [selectedCharges, setSelectedCharges] = useState<string[]>([]);
  const [actFilter, setActFilter] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [mapMode, setMapMode] = useState<"map" | "classement">("classement");
  const [rankingMode, setRankingMode] = useState<"ville" | "tranche" | "adresse">("ville");

  // États Filtres En-tête Tableau
  const [tableFilters, setTableFilters] = useState<
    Record<string, { min?: number; max?: number; selected?: string[]; search?: string }>
  >({});
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>({
    key: "engage",
    direction: "desc",
  });

  // États Modales
  const [drilldownSector, setDrilldownSector] = useState<string | null>(null);
  const [selectedModif, setSelectedModif] = useState<HistoriqueTravaux | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<Commande | null>(null);
  const [historyFor, setHistoryFor] = useState<Commande | null>(null);
  const [anomaliesOuvertes, setAnomaliesOuvertes] = useState(false);
  // Fournisseur référencé pour la fiche affichée (nom enrichi — source jamais modifiée).
  const [fournisseurFiche, setFournisseurFiche] = useState<FicheFournisseurInfo | null>(null);
  const [versionChoice, setVersionChoice] = useState<"A" | "B">("B");

  // Décision humaine Historique CMD (nature / corps d'état) — couche psp_decisions.
  const [decide, setDecide] = useState<DecideState | null>(null);
  const [appliedNature, setAppliedNature] = useState<string | null>(null);
  const [appliedCorps, setAppliedCorps] = useState<string | null>(null);

  // Bouton « ACTUALISER » : rechargement réel depuis Supabase PUIS réévaluation de l'alerte.
  // L'identité d'un import repose sur son `id` ; la détection d'un nouvel import se fait par
  // comparaison d'id ET d'horodatage (jamais par comparaison de fichiers Excel).
  const [checkingImport, setCheckingImport] = useState(false);
  const handleCheckImport = async () => {
    if (checkingImport) return;
    setCheckingImport(true);
    try {
      // 1. Lecture serveur directe : import le plus récent réellement présent dans Supabase.
      const res = await fetchCheckImport();
      const latest = res.latestImport ?? null;
      const prevLast = recentImports[0] ?? null;

      // 2. Recharger les données du dashboard et ATTENDRE la fin du refetch.
      await queryClient.invalidateQueries({ queryKey: ["travaux-dashboard"] });

      // 3. Message de retour.
      if (prevLast && latest && latest.id === prevLast.id) {
        toast("Vos données sont à jour.");
      } else if (!prevLast && !latest) {
        toast("Aucun import pour l'instant.");
      } else if (
        latest &&
        (!prevLast ||
          new Date(latest.demarre_at).getTime() > new Date(prevLast.demarre_at).getTime())
      ) {
        toast.success("Nouvel import chargé.", {
          description: "Le budget a été actualisé.",
        });
      } else {
        // L'import affiché n'existe plus dans Supabase (supprimé) — l'alerte a été réévaluée.
        toast("Le dernier import a été supprimé. Les données ont été actualisées.");
      }
    } catch {
      toast.error("Actualisation impossible. Réessayez dans un instant.");
    } finally {
      setCheckingImport(false);
    }
  };

  // État Édition
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<Commande>>({});

  const mutation = useMutation({
    mutationFn: (variables: { id: string; data: Partial<Commande> }) =>
      updateCommande({ data: variables }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["travaux-dashboard"] });
      setIsEditing(false);
      setSelectedDetail((prev) => (prev ? ({ ...prev, ...editForm } as Commande) : null));
    },
  });

  const saveDecisionMutation = useMutation({
    mutationFn: (variables: {
      cleMetier: string;
      typeDecision: TypeDecisionPsp;
      decisionUtilisateur: string;
      statut: "valide" | "proposition" | "rejete";
    }) => saveDecision({ data: variables }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["travaux-dashboard"] });
    },
  });

  // Décisions existantes (réutilisées automatiquement aux prochains imports) pour la
  // commande affichée : nature + corps d'état. Une décision « valide » évite une nouvelle
  // demande ; « proposition » et « rejete » ne sont jamais appliquées comme valeur retenue.
  useEffect(() => {
    const num = selectedDetail?.numero_commande;
    if (!num) return;
    let cancelled = false;
    (async () => {
      try {
        const [rn, rc] = await Promise.all([
          fetchGetDecision({
            data: { cleMetier: construireCleMetierCommande(num, "nature"), typeDecision: "nature" },
          }),
          fetchGetDecision({
            data: {
              cleMetier: construireCleMetierCommande(num, "corps_etat"),
              typeDecision: "corps_etat",
            },
          }),
        ]);
        if (cancelled) return;
        setAppliedNature(
          (rn as { decision_utilisateur?: string } | null)?.decision_utilisateur ?? null,
        );
        setAppliedCorps(
          (rc as { decision_utilisateur?: string } | null)?.decision_utilisateur ?? null,
        );
      } catch {
        if (!cancelled) {
          setAppliedNature(null);
          setAppliedCorps(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDetail?.numero_commande]);

  const handleSaveDecision = async (value: string) => {
    if (!decide) return;
    try {
      await saveDecisionMutation.mutateAsync({
        cleMetier: decide.cleMetier,
        typeDecision: decide.type,
        decisionUtilisateur: value,
        statut: "valide",
      });
      if (decide.type === "nature") setAppliedNature(value);
      else setAppliedCorps(value);
      setDecide(null);
      toast.success("Décision enregistrée — réutilisée aux prochains imports.");
    } catch (err) {
      toast.error(`Décision non enregistrée. ${messageErreur(err).texte}`);
    }
  };
  // Navigation depuis un numéro de commande (param ?commande=) — ouvre la fiche.
  // La fiche est pilotée par l'URL : retirer le param (bouton retour navigateur)
  // ferme l'overlay → le retour navigateur est « back-aware ».
  useEffect(() => {
    if (!commandeParam) {
      setSelectedDetail(null);
      return;
    }
    if (allCommandes.length === 0) return;
    const found = allCommandes.find((c) => c.numero_commande === commandeParam);
    if (found) setSelectedDetail(found);
  }, [commandeParam, allCommandes]);

  // Fournisseur référencé pour la commande affichée (référentiel, lecture seule).
  useEffect(() => {
    if (!selectedDetail?.id) {
      setFournisseurFiche(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await getFournisseursPourCommandes({
          data: { commandeIds: [selectedDetail.id] },
        });
        if (cancelled) return;
        const map = res as Record<string, { id: string; nom: string; identifiants: string[] }>;
        setFournisseurFiche(map[selectedDetail.id] ?? null);
      } catch {
        if (!cancelled) setFournisseurFiche(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedDetail?.id]);

  const closeFiche = () => {
    setSelectedDetail(null);
    setIsEditing(false);
    // Retire ?commande= en conservant les autres paramètres (de/a).
    if (commandeParam) navigate({ search: (prev) => ({ ...prev, commande: undefined }) });
  };

  const resolveMutation = useMutation({
    mutationFn: (variables: {
      id: string;
      keepVersion: "A" | "B";
      commandeId: string;
      data: Record<string, unknown> | null;
    }) => resolveHistory({ data: variables }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["travaux-dashboard"] });
      setSelectedModif(null);
    },
  });

  const options = useMemo(() => {
    const years = [...new Set(allCommandes.map(yearOf))]
      .filter((y) => y !== "Sans année")
      .map(Number)
      .sort((a, b) => a - b);
    const villes = [
      ...new Set(
        allCommandes
          .map((c) => villeDeCommande(c, tranchesDetails, villesGeo ?? []))
          .filter((v): v is string => !!v),
      ),
    ]
      .sort()
      .map((v) => ({ label: v, value: v }));
    const tranchesMap = new Map<string, { label: string; value: string; sub: string }>();
    allCommandes.forEach((c) => {
      if (!c.tranche_code) return;
      if (!tranchesMap.has(c.tranche_code)) {
        const detail = tranchesDetails.find((td) => td.code === c.tranche_code);
        tranchesMap.set(c.tranche_code, {
          label: c.tranche_code,
          value: c.tranche_code,
          sub: `${detail?.localite || villeDeCommande(c, tranchesDetails, villesGeo ?? []) || ""}`,
        });
      }
    });
    const tranches = [...tranchesMap.values()].sort((a, b) => a.value.localeCompare(b.value));
    return { years, tranches, villes };
  }, [allCommandes, tranchesDetails, villesGeo]);

  // Options pour les filtres du Journal des Commandes (Paramètres)
  const typeOptions = useMemo(() => {
    const map = new Map<string, { label: string; value: string }>();
    allCommandes.forEach((c) => {
      if (!c.corps_etat) return;
      if (!map.has(c.corps_etat))
        map.set(c.corps_etat, { label: c.corps_etat, value: c.corps_etat });
    });
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [allCommandes]);

  const etatOptions = useMemo(() => {
    // États métier réels (whitelist ETATS_METIER) présents dans les données, y compris
    // l'état dérivé « Pas réalisé ». Les valeurs parasites (dates, montants) sont exclues.
    const found = new Set<string>();
    allCommandes.forEach((c) => {
      found.add(etatMetier(c, exercice));
    });
    return ETATS_METIER.filter((s) => found.has(s)).map((s) => ({ label: s, value: s }));
  }, [allCommandes, exercice]);

  // Chargés d'opération Historique CMD (UTIC_CODE normalisé) — Règle N°10 : filtrables,
  // les commandes restent dans l'historique source, jamais supprimées.
  const chargeOptions = useMemo(() => {
    const map = new Map<string, { label: string; value: string }>();
    allCommandes.forEach((c) => {
      const charge = extraireChargePsp(c.psp_donnees_brutes) ?? c.psp_charge_operation ?? "";
      if (!charge) return;
      if (!map.has(charge)) map.set(charge, { label: charge, value: charge });
    });
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [allCommandes]);

  // Périmètre visible : règles d'archivage existantes (visibleArchivage) + année du slider.
  // Le filtre d'année prime sur l'exclusion d'archivage : les commandes archivées d'une année
  // sélectionnée entrent dans le dataset (ex. [2025,2026] → 28 archivées 2025 + 49 actives 2026),
  // tandis que les commandes hors intervalle restent exclues. « Inclure archivées » reste actif.
  const visibleCommandes = useMemo(
    () =>
      allCommandes.filter((row) =>
        visibleParPerimetre(row, { includeArchived, selectedEtats, yearRange, exercice }),
      ),
    [allCommandes, includeArchived, selectedEtats, yearRange, exercice],
  );

  // Domaine du slider : années d'exercice disponibles (y compris archivées), élargies,
  // jamais réduites à une seule année — le slider reste utilisable avec une seule année.
  const yearDomain = useMemo<[number, number]>(
    () => sliderYearDomain(options.years),
    [options.years],
  );

  useEffect(() => {
    if (options.years.length > 0) {
      const lo = options.years[0] as number;
      const hi = options.years[options.years.length - 1] as number;
      // On conserve la sélection utilisateur tant qu'elle reste dans le domaine.
      setYearRange(([a, b]) => (a < lo || b > hi || a > b ? [lo, hi] : [a, b]));
    }
  }, [options.years]);

  /** V8.16x — PRÉDICAT COMMUN des filtres d'en-tête du journal (commandes ET
   * lignes suivi). Appliqué aux deux → les lignes suivi sont filtrées comme les
   * commandes (elles n'apparaissent plus « en trop » après une sélection). */
  const filtreJournalBase = useCallback(
    (row: CommandeTravauxEnrichie): boolean => {
      const isProg = !!row.ligne_budget;
      const sect = secteurDe(row);
      const ville = villeDeCommande(row, tranchesDetails, villesGeo ?? []) ?? "";
      const matchesYear = matchesAnnee(row, yearRange);
      const matchesProg = (isProg && progFilter.prog) || (!isProg && progFilter.hors);
      const matchesSect = selectedSectors.includes(sect);
      const matchesTranche =
        selectedTranches.length === 0 ||
        (!!row.tranche_code && selectedTranches.includes(row.tranche_code));
      const matchesVille = selectedVilles.length === 0 || selectedVilles.includes(ville);
      const matchesType =
        selectedTypes.length === 0 || (!!row.corps_etat && selectedTypes.includes(row.corps_etat));
      const matchesEtat =
        selectedEtats.length === 0 || selectedEtats.includes(etatMetier(row, exercice));
      const matchesSearch =
        !search ||
        [
          row.numero_commande,
          row.adresse,
          row.descriptif,
          row.fournisseur,
          row.numero_fournisseur,
        ].some((v) => text(v).toLowerCase().includes(search.toLowerCase()));
      const chargeRow = extraireChargePsp(row.psp_donnees_brutes) ?? row.psp_charge_operation ?? "";
      const matchesCharge =
        selectedCharges.length === 0 || (chargeRow !== "" && selectedCharges.includes(chargeRow));
      return (
        matchesYear &&
        matchesProg &&
        matchesSect &&
        matchesTranche &&
        matchesVille &&
        matchesType &&
        matchesEtat &&
        matchesCharge &&
        matchesSearch
      );
    },
    [
      yearRange,
      progFilter,
      selectedSectors,
      selectedTranches,
      selectedVilles,
      selectedTypes,
      selectedEtats,
      selectedCharges,
      search,
      tranchesDetails,
      villesGeo,
      exercice,
    ],
  );

  const filtered = useMemo(() => {
    let result = visibleCommandes.filter(filtreJournalBase);

    Object.entries(tableFilters).forEach(([key, filter]) => {
      if (filter?.min !== undefined)
        result = result.filter(
          (r) => (Number((r as unknown as Record<string, unknown>)[key]) || 0) >= (filter.min ?? 0),
        );
      if (filter?.max !== undefined)
        result = result.filter(
          (r) => (Number((r as unknown as Record<string, unknown>)[key]) || 0) <= (filter.max ?? 0),
        );
      if (filter?.selected && filter.selected.length > 0)
        result = result.filter((r) =>
          filter.selected!.includes(String((r as unknown as Record<string, unknown>)[key])),
        );
      if (filter?.search !== undefined && filter.search !== "")
        result = result.filter((r) =>
          text((r as unknown as Record<string, unknown>)[key])
            .toLowerCase()
            .includes(filter.search!.toLowerCase()),
        );
    });

    if (sortConfig) {
      result.sort((a, b) => {
        if (sortConfig.key === "city") {
          const va = villeDeCommande(a, tranchesDetails, villesGeo ?? []) ?? "";
          const vb = villeDeCommande(b, tranchesDetails, villesGeo ?? []) ?? "";
          return sortConfig.direction === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
        }
        const va = (a as unknown as Record<string, unknown>)[sortConfig.key];
        const vb = (b as unknown as Record<string, unknown>)[sortConfig.key];
        if (typeof va === "number" && typeof vb === "number")
          return sortConfig.direction === "asc" ? va - vb : vb - va;
        return sortConfig.direction === "asc"
          ? text(va).localeCompare(text(vb))
          : text(vb).localeCompare(text(va));
      });
    }
    return result;
  }, [visibleCommandes, filtreJournalBase, tableFilters, sortConfig, tranchesDetails, villesGeo]);

  // Journal : filtre « ACT. » (anomalies de données OU conflit/doublon) — en surcouche des
  // filtres existants (année, état, secteur, ville, archivage…). Les statistiques globales
  // (KPI, donut, carte) restent sur `filtered`, seules les lignes du journal sont filtrées.
  const filteredJournal = useMemo(() => {
    const base = actFilter
      ? filtered.filter((row) => getAlertesCommande(row).length > 0 || historyMap.has(row.id))
      : filtered;
    // V8.12/V8.16 — lignes annuelles SANS commande ajoutées au tableau. V8.16x :
    // elles sont soumises aux MÊMES filtres d'en-tête que les commandes.
    const suivi = lignesSuiviRows.filter(
      (l) => l.annee_exercice != null && matchesAnnee(l, yearRange) && filtreJournalBase(l),
    );
    return [...base, ...suivi];
  }, [filtered, actFilter, historyMap, lignesSuiviRows, yearRange, filtreJournalBase]);

  // V8.16 — lignes suivi de l'exercice (les lignes sans année sont exclues des vues
  // annuelles), passées à la fonction pure de stats (testable).
  const suiviAnnee = useMemo(
    () => lignesSuiviRows.filter((l) => l.annee_exercice != null && matchesAnnee(l, yearRange)),
    [lignesSuiviRows, yearRange],
  );

  // V8.16 — alerte lignes budgétaires incohérentes (même LB, budgets différents) sur
  // l'EXERCICE (commandes de l'année + lignes suivi de l'année ; indépendant des filtres
  // secteur/état/archivage). Une LB peut légitimement changer de montant entre exercices :
  // la détection est donc limitée à l'année affichée. Correction au prochain import.
  const alertesLB = useMemo(
    () =>
      detecterLBIncoherentes([
        ...allCommandes.filter((c) => matchesAnnee(c, yearRange)),
        ...suiviAnnee,
      ]),
    [allCommandes, suiviAnnee, yearRange],
  );

  // V8.12/V8.16 — KPI du suivi annuel ANM (engagé, payé, % engagé/budget, % payé/engagé,
  // % hors budget) + barres d'avancement par catégorie (GT/GE/CP). Calcul PUR dans
  // `calculerStatsSuiviAnnuel` : lignes suivi incluses dans compteurs et totaux.
  const statsAnm = useMemo(
    () => calculerStatsSuiviAnnuel(filtered, suiviAnnee),
    [filtered, suiviAnnee],
  );

  /** Ville canonique d'une commande (source de vérité : villeDeCommande). */
  const villeDe = useCallback(
    (r: Commande) => villeDeCommande(r, tranchesDetails, villesGeo ?? []) ?? "Inconnue",
    [tranchesDetails, villesGeo],
  );

  /**
   * Adresse sans la ville en suffixe (format d'import « ADRESSE, VILLE »). Le dernier
   * segment (après la dernière virgule) est retiré s'il correspond à la ville donnée
   * (comparaison normalisée) — évite « 10 RUE BONAPARTE, OZOIR-LA-FERRIÈRE · OZOIR-LA-FERRIÈRE ».
   */
  const adresseSansVille = (adresse: string, ville: string): string => {
    const parts = adresse
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      const dernier = parts.at(-1) ?? "";
      const v = normaliserVille(ville);
      const d = normaliserVille(dernier);
      if (v && d && (d.includes(v) || v.includes(d))) return parts.slice(0, -1).join(", ");
    }
    return adresse;
  };

  const dataClassement = useMemo<ClassementRow[]>(() => {
    if (rankingMode === "ville") {
      const map = filtered.reduce(
        (acc, r) => {
          const city = villeDe(r);
          acc[city] = (acc[city] || 0) + (r.engage || 0);
          return acc;
        },
        {} as Record<string, number>,
      );
      return Object.entries(map)
        .filter(([_, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([label, value]) => ({ label, value }));
    }

    if (rankingMode === "tranche") {
      // Classement par tranche : la ville et l'adresse affichées sont celles de la commande
      // au plus gros montant engagé de la tranche.
      const map = filtered.reduce((acc, r) => {
        const tranche = r.tranche_code || "Sans tranche";
        const ville = villeDe(r);
        const adresse = r.adresse || "Adresse inconnue";
        const engage = r.engage || 0;
        const g = acc.get(tranche) ?? {
          tranche,
          ville,
          adresse,
          value: 0,
          villeValue: -1,
          adresseValue: -1,
        };
        g.value += engage;
        if (engage > g.villeValue) {
          g.villeValue = engage;
          g.ville = ville;
        }
        if (engage > g.adresseValue) {
          g.adresseValue = engage;
          g.adresse = adresse;
        }
        acc.set(tranche, g);
        return acc;
      }, new Map<string, { tranche: string; ville: string; adresse: string; value: number; villeValue: number; adresseValue: number }>());
      return [...map.values()]
        .filter((g) => g.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((g) => ({
          label: g.tranche,
          adresse: adresseSansVille(g.adresse, g.ville),
          ville: g.ville,
          value: g.value,
        }));
    }

    // Classement par adresse : la ville et la/les tranche(s) sont affichées à côté.
    const map = filtered.reduce((acc, r) => {
      const adresse = r.adresse || "Adresse inconnue";
      const g = acc.get(adresse) ?? {
        adresse,
        ville: villeDe(r),
        tranches: new Set<string>(),
        value: 0,
      };
      g.value += r.engage || 0;
      if (r.tranche_code) g.tranches.add(r.tranche_code);
      acc.set(adresse, g);
      return acc;
    }, new Map<string, { adresse: string; ville: string; tranches: Set<string>; value: number }>());
    return [...map.values()]
      .filter((g) => g.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((g) => ({
        label: g.adresse,
        ville: g.ville,
        tranche: [...g.tranches].sort().join(" / "),
        value: g.value,
      }));
  }, [filtered, rankingMode, villeDe]);

  // Villes géocodées avec le montant investi agrégé (pour la cartographie couleur).
  const { dataVilles, nonLocalisees: villesNonLocalisees } = useMemo(
    () => buildDataVilles(filtered, tranchesDetails, villesGeo ?? []),
    [filtered, tranchesDetails, villesGeo],
  );

  const dataDrilldown = useMemo(() => {
    if (!drilldownSector) return [];
    const map = filtered
      .filter((r) => secteurDe(r) === drilldownSector)
      .reduce(
        (acc, r) => {
          const c = r.corps_etat || "Non renseigné";
          acc[c] = (acc[c] || 0) + (r.engage || 0);
          return acc;
        },
        {} as Record<string, number>,
      );
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filtered, drilldownSector]);

  const reset = () => {
    // Réinitialisation = retour à la sélection initiale (exercice courant uniquement).
    setYearRange(yearRangeInitial(exercice));
    setProgFilter({ prog: true, hors: true });
    setSelectedSectors([...SECTEURS]);
    setSelectedTranches([]);
    setSelectedVilles([]);
    setSelectedTypes([]);
    setSelectedEtats([]);
    setSelectedCharges([]);
    setActFilter(false);
    setSearch("");
    setTableFilters({});
    setPage(1);
  };

  const filtrerMontant = (borne: "min" | "max", saisie: string) =>
    setTableFilters((p) => {
      const engage = { ...(p["engage"] ?? {}) };
      if (saisie === "") delete engage[borne];
      else engage[borne] = Number(saisie);
      const suite = { ...p };
      if (Object.keys(engage).length === 0) delete suite["engage"];
      else suite["engage"] = engage;
      return suite;
    });

  const handleEditStart = () => {
    if (!selectedDetail) return;
    setEditForm({ ...selectedDetail });
    setIsEditing(true);
  };
  const handleSave = () => {
    if (!selectedDetail?.id) return;
    mutation.mutate({ id: selectedDetail.id, data: editForm });
  };

  const handleResolve = () => {
    if (!selectedModif) return;
    const dataToKeep = versionChoice === "A" ? selectedModif.avant : selectedModif.apres;
    resolveMutation.mutate({
      id: selectedModif.id,
      keepVersion: versionChoice,
      commandeId: selectedModif.commande_id,
      data: dataToKeep,
    });
  };

  const toggleSort = (key: string) => {
    setSortConfig((prev) =>
      prev?.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "desc" },
    );
  };

  if (isError)
    return (
      <div className={`${LARGEUR_PAGE.large} py-6`}>
        <EtatErreur
          titre="Le budget n'a pas pu être chargé"
          erreur={error}
          surReessayer={() => void refetch()}
        />
      </div>
    );

  const nbErreursImport = dernierImportExercice?.erreurs ?? 0;
  const filtresActifs =
    selectedTranches.length > 0 ||
    selectedVilles.length > 0 ||
    selectedSectors.length !== SECTEURS.length ||
    !progFilter.prog ||
    !progFilter.hors ||
    search !== "" ||
    selectedTypes.length > 0 ||
    selectedEtats.length > 0 ||
    selectedCharges.length > 0 ||
    actFilter ||
    Object.keys(tableFilters).length > 0;
  const nbFiltresJournal = [selectedTypes, selectedEtats, selectedCharges].filter(
    (f) => f.length > 0,
  ).length;
  const nbPages = Math.max(1, Math.ceil(filteredJournal.length / PAGE_SIZE));
  const pageAffichee = Math.min(page, nbPages);
  const reste = statsAnm.budgetTotal - statsAnm.engage;
  const periode =
    yearRange[0] === yearRange[1] ? `${yearRange[0]}` : `${yearRange[0]} à ${yearRange[1]}`;

  return (
    <div className="min-h-screen bg-background pb-12">
      <PageHeader
        largeur="large"
        title="Budget"
        subtitle="Ce qui est programmé, engagé et payé, par catégorie, ville et commande."
        bas={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-9 items-center gap-3 rounded-md border bg-card px-3">
              <span className="tabnum whitespace-nowrap text-sm font-medium">{periode}</span>
              <div className="w-28">
                <YearRangeSlider
                  min={yearDomain[0]}
                  max={yearDomain[1]}
                  value={yearRange}
                  onChange={setYearRange}
                />
              </div>
            </div>
            <div className="relative min-w-52 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer : commande, adresse, travaux…"
                aria-label="Filtrer les commandes"
                className="h-9 pl-9"
              />
            </div>
            <div className="w-40">
              <MultiSelect
                label="Toutes les tranches"
                compte="tranches"
                options={options.tranches}
                selected={selectedTranches}
                onChange={setSelectedTranches}
              />
            </div>
            <div className="w-36">
              <MultiSelect
                label="Toutes les villes"
                compte="villes"
                options={options.villes}
                selected={selectedVilles}
                onChange={setSelectedVilles}
              />
            </div>
            <div role="group" aria-label="Catégories" className="flex gap-1">
              {SECTEURS.map((s) => (
                <Bascule
                  key={s}
                  actif={selectedSectors.includes(s)}
                  onClick={() =>
                    setSelectedSectors((prev) =>
                      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
                    )
                  }
                >
                  {s}
                </Bascule>
              ))}
            </div>
            <div role="group" aria-label="Programmation" className="flex gap-1">
              <Bascule
                actif={progFilter.prog}
                onClick={() => setProgFilter((p) => ({ ...p, prog: !p.prog }))}
              >
                Programmées
              </Bascule>
              <Bascule
                actif={progFilter.hors}
                onClick={() => setProgFilter((p) => ({ ...p, hors: !p.hors }))}
              >
                Hors programme
              </Bascule>
            </div>
            {filtresActifs ? (
              <Button variant="ghost" size="sm" onClick={reset}>
                <FilterX className="size-4" />
                Réinitialiser
              </Button>
            ) : null}
          </div>
        }
      >
        <Button variant="outline" size="sm" onClick={handleCheckImport} disabled={checkingImport}>
          {checkingImport ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          Actualiser
        </Button>
        <Button asChild size="sm">
          <Link to="/import-travaux">
            <Upload className="size-4" />
            Importer le suivi
          </Link>
        </Button>
      </PageHeader>

      <main className={`${LARGEUR_PAGE.large} space-y-4 pt-4`}>
        {isLoading ? (
          <EtatChargement libelle="Chargement du budget…" lignes={10} />
        ) : allCommandes.length === 0 && lignesSuiviRows.length === 0 ? (
          <EtatVide
            titre="Aucune commande pour l'instant"
            texte="Importez le fichier de suivi annuel pour voir le budget engagé et payé."
            action={
              <Button asChild>
                <Link to="/import-travaux">Importer le suivi</Link>
              </Button>
            }
          />
        ) : (
          <>
            {alertesLB.length > 0 || nbErreursImport > 0 ? (
              <button
                type="button"
                onClick={() => setAnomaliesOuvertes(true)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2 text-left text-sm hover:bg-warning/15"
              >
                <AlertTriangle className="size-4 shrink-0 text-warning-text" />
                <span className="flex-1">
                  {[
                    alertesLB.length > 0
                      ? `${alertesLB.length} ligne${alertesLB.length > 1 ? "s" : ""} budgétaire${alertesLB.length > 1 ? "s" : ""} avec des montants différents`
                      : null,
                    nbErreursImport > 0
                      ? `${nbErreursImport} ligne${nbErreursImport > 1 ? "s" : ""} rejetée${nbErreursImport > 1 ? "s" : ""} au dernier import`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="font-medium text-primary">Voir le détail</span>
              </button>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <CarteChiffre
                label={`Budget ${periode}`}
                valeur={statsAnm.budgetTotal > 0 ? money0(statsAnm.budgetTotal) : "À définir"}
                note={`${statsAnm.nProg} lignes programmées, ${statsAnm.nHors} hors programme`}
              />
              <CarteChiffre
                label="Engagé"
                valeur={money0(statsAnm.engage)}
                note={
                  statsAnm.budgetTotal > 0 ? `${statsAnm.pctTotal} % du budget` : "Budget à définir"
                }
              />
              <CarteChiffre
                label="Payé"
                valeur={money0(statsAnm.paye)}
                note={`${statsAnm.pctPaye} % de l'engagé`}
              />
              <CarteChiffre
                label={reste < 0 && statsAnm.budgetTotal > 0 ? "Dépassement" : "Reste à engager"}
                valeur={statsAnm.budgetTotal > 0 ? money0(Math.abs(reste)) : "À définir"}
                ton={statsAnm.budgetTotal <= 0 ? "neutre" : reste < 0 ? "danger" : "succes"}
                note={`${statsAnm.nProgSuivi} lignes sans commande`}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-xl border bg-card p-4">
                <h2 className="text-sm font-semibold">Avancement par catégorie</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Choisissez une catégorie pour voir ses corps d'état.
                </p>
                <ul className="mt-3 space-y-1">
                  {statsAnm.cat.map((c) => (
                    <li key={c.code}>
                      <LigneCategorie cat={c} surClic={() => setDrilldownSector(c.code)} />
                    </li>
                  ))}
                </ul>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                  <Legende couleur="var(--success)">Payé</Legende>
                  <Legende couleur="var(--primary)">Engagé non payé</Legende>
                  <Legende couleur="var(--border)">Reste du budget</Legende>
                </ul>
              </section>

              <section className="flex min-h-80 flex-col rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Où va le budget engagé</h2>
                  <Segments
                    label="Regrouper par"
                    valeur={mapMode === "map" ? "carte" : rankingMode}
                    options={[
                      { valeur: "ville", label: "Ville" },
                      { valeur: "tranche", label: "Tranche" },
                      { valeur: "adresse", label: "Adresse" },
                      { valeur: "carte", label: "Carte" },
                    ]}
                    surChange={(v) => {
                      if (v === "carte") setMapMode("map");
                      else {
                        setMapMode("classement");
                        setRankingMode(v);
                      }
                    }}
                  />
                </div>
                {mapMode === "map" ? (
                  <div className="relative mt-3 min-h-72 flex-1 overflow-hidden rounded-lg border">
                    <div className="absolute inset-0">
                      <ClientOnlyMap dataVilles={dataVilles} missing={villesNonLocalisees} />
                    </div>
                  </div>
                ) : dataClassement.length === 0 ? (
                  <p className="m-auto text-sm text-muted-foreground">
                    Aucun montant engagé avec ces filtres.
                  </p>
                ) : (
                  <ol className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-2">
                    {dataClassement.map((row) => (
                      <li key={`${rankingMode}-${row.label}-${row.ville ?? ""}`}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate">
                            <span className="font-medium">{row.label}</span>
                            <span className="text-xs text-muted-foreground">
                              {[row.adresse, row.ville, row.tranche ? `TR ${row.tranche}` : null]
                                .filter(Boolean)
                                .map((v) => ` · ${v}`)
                                .join("")}
                            </span>
                          </span>
                          <span className="tabnum shrink-0 font-medium">{money0(row.value)}</span>
                        </div>
                        <div
                          className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                          aria-hidden
                        >
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${(row.value / (dataClassement[0]?.value || 1)) * 100}%`,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>

            <section className="relative min-w-0 overflow-hidden rounded-xl border bg-card">
              <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
                <h2 className="mr-auto text-sm font-semibold">
                  Commandes{" "}
                  <span className="tabnum font-normal text-muted-foreground">
                    {filteredJournal.length}
                  </span>
                </h2>
                <Bascule actif={actFilter} onClick={() => setActFilter((v) => !v)}>
                  Anomalies seulement
                </Bascule>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm">
                      <SlidersHorizontal className="size-4" />
                      Filtres{nbFiltresJournal > 0 ? ` (${nbFiltresJournal})` : ""}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-80 space-y-3 p-4">
                    <MultiSelect
                      label="Tous les corps d'état"
                      compte="corps d'état"
                      options={typeOptions}
                      selected={selectedTypes}
                      onChange={setSelectedTypes}
                    />
                    <MultiSelect
                      label="Tous les états"
                      compte="états"
                      options={etatOptions}
                      selected={selectedEtats}
                      onChange={setSelectedEtats}
                    />
                    <MultiSelect
                      label="Tous les chargés d'opération"
                      compte="chargés d'opération"
                      options={chargeOptions}
                      selected={selectedCharges}
                      onChange={setSelectedCharges}
                    />
                    <div className="space-y-1.5">
                      <Label>Montant engagé</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          placeholder="De"
                          aria-label="Montant engagé minimum"
                          value={tableFilters["engage"]?.min ?? ""}
                          onChange={(e) => filtrerMontant("min", e.target.value)}
                        />
                        <Input
                          type="number"
                          placeholder="À"
                          aria-label="Montant engagé maximum"
                          value={tableFilters["engage"]?.max ?? ""}
                          onChange={(e) => filtrerMontant("max", e.target.value)}
                        />
                      </div>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={includeArchived}
                        onCheckedChange={(checked) => setIncludeArchived(checked === true)}
                      />
                      Inclure les commandes archivées
                    </label>
                  </PopoverContent>
                </Popover>
              </div>
              {filteredJournal.length === 0 ? (
                <EtatVide
                  className="m-4"
                  titre={actFilter ? "Aucune anomalie" : "Aucune commande avec ces filtres"}
                  texte={
                    actFilter
                      ? "Toutes les commandes affichées sont cohérentes."
                      : "Élargissez la période ou retirez un filtre."
                  }
                  action={
                    <Button variant="outline" size="sm" onClick={reset}>
                      Réinitialiser les filtres
                    </Button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1000px] text-left text-sm">
                    <thead className="border-b bg-muted text-xs text-muted-foreground">
                      <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
                        <EnteteTri cle="numero_commande" tri={sortConfig} surTri={toggleSort}>
                          Commande
                        </EnteteTri>
                        <EnteteTri cle="tranche_code" tri={sortConfig} surTri={toggleSort}>
                          Tranche
                        </EnteteTri>
                        <EnteteTri cle="city" tri={sortConfig} surTri={toggleSort}>
                          Adresse
                        </EnteteTri>
                        <EnteteTri cle="descriptif" tri={sortConfig} surTri={toggleSort}>
                          Travaux
                        </EnteteTri>
                        <th>Catégorie</th>
                        <EnteteTri cle="fournisseur" tri={sortConfig} surTri={toggleSort}>
                          Entreprise
                        </EnteteTri>
                        <EnteteTri cle="engage" tri={sortConfig} surTri={toggleSort} droite>
                          Engagé
                        </EnteteTri>
                        <EnteteTri cle="paye" tri={sortConfig} surTri={toggleSort} droite>
                          Payé
                        </EnteteTri>
                        <th>État</th>
                        <th>
                          <span className="sr-only">Anomalies</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredJournal
                        .slice((pageAffichee - 1) * PAGE_SIZE, pageAffichee * PAGE_SIZE)
                        .map((row) => {
                          const modif = historyMap.get(row.id);
                          const alertes = getAlertesCommande(row);
                          const etiquette = etiquettesParTranche[row.tranche_code ?? ""];
                          return (
                            <tr
                              key={row.id}
                              className="align-top hover:bg-accent/50 [&>td]:px-3 [&>td]:py-2"
                            >
                              <td className="tabnum whitespace-nowrap">
                                {row.sans_commande ? (
                                  <span className="text-muted-foreground">Sans commande</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedDetail(row as CommandeTravauxEnrichie);
                                      // Fiche pilotée par l'URL : le retour navigateur la ferme.
                                      if (row.numero_commande)
                                        navigate({
                                          search: (prev) => ({
                                            ...prev,
                                            commande: row.numero_commande,
                                          }),
                                        });
                                    }}
                                    className="cursor-pointer font-medium text-primary hover:underline"
                                  >
                                    {row.numero_commande}
                                  </button>
                                )}
                                <span className="block text-xs text-muted-foreground">
                                  {yearOf(row)}
                                </span>
                              </td>
                              <td>
                                <Link
                                  to="/adresses"
                                  search={construireSearchAdresses({ tranche: row.tranche_code })}
                                  className="tabnum font-medium hover:underline"
                                >
                                  {row.tranche_code || "—"}
                                </Link>
                                {etiquette ? (
                                  <span className="mt-0.5 block">
                                    <EtiquetteTranche etiquette={etiquette} />
                                  </span>
                                ) : null}
                              </td>
                              <td>
                                {adresseRuesParTranche[row.tranche_code ?? ""] ||
                                  row.adresse ||
                                  "—"}
                                <span className="block text-xs text-muted-foreground">
                                  {villeDeCommande(row, tranchesDetails, villesGeo ?? []) ?? ""}
                                </span>
                              </td>
                              <td className="max-w-80">
                                <span className="line-clamp-2">{row.descriptif || "—"}</span>
                              </td>
                              <td>
                                <CategorieBadge code={secteurDe(row)} />
                                {!row.ligne_budget ? (
                                  <span className="mt-0.5 block text-xs text-muted-foreground">
                                    Hors programme
                                  </span>
                                ) : null}
                              </td>
                              <td className="max-w-48 truncate">
                                {row.fournisseur || row.numero_fournisseur || "—"}
                              </td>
                              <td className="tabnum whitespace-nowrap text-right font-medium">
                                {money0(row.engage)}
                              </td>
                              <td className="tabnum whitespace-nowrap text-right text-muted-foreground">
                                {money0(row.paye)}
                              </td>
                              <td className="whitespace-nowrap">
                                {row.etat_travaux || row.etat_commande || "—"}
                              </td>
                              <td>
                                <div className="flex justify-end gap-1">
                                  {alertes.length > 0 ? (
                                    <Popover>
                                      <PopoverTrigger asChild>
                                        <button
                                          type="button"
                                          className="cursor-pointer text-destructive"
                                          aria-label="Voir les anomalies de cette commande"
                                        >
                                          <AlertCircle className="size-4" />
                                        </button>
                                      </PopoverTrigger>
                                      <PopoverContent className="w-80 p-3 text-sm" align="end">
                                        <p className="font-semibold">À vérifier</p>
                                        <ul className="mt-1 list-disc space-y-1 pl-4">
                                          {alertes.map((alerte) => (
                                            <li key={alerte}>{alerte}</li>
                                          ))}
                                        </ul>
                                      </PopoverContent>
                                    </Popover>
                                  ) : null}
                                  {modif ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedModif(modif);
                                        setVersionChoice("B");
                                      }}
                                      className="cursor-pointer text-warning-text"
                                      aria-label="Deux versions de cette commande : choisir"
                                    >
                                      <AlertTriangle className="size-4" />
                                    </button>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
              {nbPages > 1 ? (
                <div className="flex items-center justify-between gap-2 border-t px-4 py-2">
                  <span className="tabnum text-xs text-muted-foreground">
                    Page {pageAffichee} sur {nbPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pageAffichee === 1}
                      onClick={() => setPage(pageAffichee - 1)}
                    >
                      Précédent
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pageAffichee >= nbPages}
                      onClick={() => setPage(pageAffichee + 1)}
                    >
                      Suivant
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          </>
        )}
      </main>

      <CommandeFicheDialog
        open={!!selectedDetail}
        commande={selectedDetail}
        onClose={closeFiche}
        isEditing={isEditing}
        editForm={editForm}
        onEditField={(patch) => setEditForm((p) => ({ ...p, ...patch }) as CommandeTravauxEnrichie)}
        onStartEdit={handleEditStart}
        onSave={handleSave}
        onCancelEdit={() => setIsEditing(false)}
        onOpenHistorique={() => setHistoryFor(selectedDetail)}
        appliedNature={appliedNature}
        appliedCorps={appliedCorps}
        onDecider={setDecide}
        fournisseur={fournisseurFiche}
      />

      <DecideDialog state={decide} onClose={() => setDecide(null)} onSave={handleSaveDecision} />

      <Dialog open={!!drilldownSector} onOpenChange={(o) => !o && setDrilldownSector(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{drilldownSector} par corps d'état</DialogTitle>
            <DialogDescription>Montants engagés, {periode}.</DialogDescription>
          </DialogHeader>
          {dataDrilldown.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun montant engagé.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {dataDrilldown.map((d) => (
                <li key={d.name} className="flex justify-between gap-4 px-3 py-2 text-sm">
                  <span>{d.name}</span>
                  <span className="tabnum font-medium">{money0(d.value)}</span>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedModif} onOpenChange={(o) => !o && setSelectedModif(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              Commande{" "}
              {(selectedModif as unknown as { travaux_commandes?: { numero_commande?: string } })
                ?.travaux_commandes?.numero_commande ?? ""}{" "}
              : deux versions
            </DialogTitle>
            <DialogDescription>
              Le dernier import contient des valeurs différentes de celles enregistrées. Choisissez
              la version à garder.
            </DialogDescription>
          </DialogHeader>
          <RadioGroup
            value={versionChoice}
            onValueChange={(v) => setVersionChoice(v as "A" | "B")}
            className="grid gap-4 md:grid-cols-2"
          >
            {(
              [
                ["A", "Version enregistrée", selectedModif?.avant],
                ["B", "Version importée", selectedModif?.apres],
              ] as const
            ).map(([code, titre, valeurs]) => (
              <label
                key={code}
                className={cn(
                  "cursor-pointer rounded-xl border p-4",
                  versionChoice === code && "border-primary ring-1 ring-primary",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <RadioGroupItem value={code} />
                  {titre}
                </span>
                <dl className="mt-3 space-y-1 text-xs">
                  {Object.entries(valeurs ?? {}).map(([k, v]) => (
                    <div
                      key={k}
                      className={cn(
                        "flex justify-between gap-3 rounded px-1 py-0.5",
                        JSON.stringify(selectedModif?.avant?.[k]) !==
                          JSON.stringify(selectedModif?.apres?.[k]) &&
                          "bg-warning/15 font-semibold",
                      )}
                    >
                      <dt className="text-muted-foreground">{k.replace(/_/g, " ")}</dt>
                      <dd className="text-right">{text(v)}</dd>
                    </div>
                  ))}
                </dl>
              </label>
            ))}
          </RadioGroup>
          {resolveMutation.isError ? (
            <EtatErreur titre="Le choix n'a pas été enregistré" erreur={resolveMutation.error} />
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedModif(null)}>
              Annuler
            </Button>
            <Button onClick={handleResolve} disabled={resolveMutation.isPending}>
              Garder cette version
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={anomaliesOuvertes} onOpenChange={setAnomaliesOuvertes}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Points à vérifier dans le suivi</DialogTitle>
            <DialogDescription>
              {dernierImportExercice
                ? `Dernier import ${exercice} : ${formatDateImportFr(dernierImportExercice.demarre_at)}, ${dernierImportExercice.lignes} lignes lues.`
                : `Aucun import pour ${exercice}.`}
            </DialogDescription>
          </DialogHeader>
          {nbErreursImport > 0 ? (
            <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
              {nbErreursImport} lignes rejetées : numéro de commande manquant ou montants
              illisibles. Corrigez-les dans le fichier Excel, puis importez-le de nouveau.
            </p>
          ) : null}
          {alertesLB.length > 0 ? (
            <div className="space-y-2 text-sm">
              <p>
                Ces lignes budgétaires portent plusieurs montants. Le budget total sera juste une
                fois le fichier corrigé et réimporté.
              </p>
              <ul className="divide-y rounded-lg border">
                {alertesLB.map((a) => (
                  <li key={a.ligne_budget} className="flex justify-between gap-4 px-3 py-2">
                    <span className="font-medium">
                      {a.ligne_budget}{" "}
                      <span className="font-normal text-muted-foreground">{a.nbLignes} lignes</span>
                    </span>
                    <span className="tabnum">{a.budgets.map((b) => money0(b)).join(" ou ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
      {historyFor ? (
        <CommandeHistoriqueDialog commande={historyFor} onClose={() => setHistoryFor(null)} />
      ) : null}
    </div>
  );
}

/** Bouton à deux états (filtre actif ou non). */
function Bascule({
  actif,
  onClick,
  children,
}: {
  actif: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={cn(
        "h-8 cursor-pointer rounded-md border px-2.5 text-xs font-medium transition-colors",
        actif
          ? "border-primary/40 bg-primary/10 text-primary"
          : "bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Legende({ couleur, children }: { couleur: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className="size-2 rounded-full" style={{ backgroundColor: couleur }} aria-hidden />
      {children}
    </li>
  );
}

function EnteteTri({
  cle,
  tri,
  surTri,
  droite = false,
  children,
}: {
  cle: string;
  tri: { key: string; direction: "asc" | "desc" } | null;
  surTri: (cle: string) => void;
  droite?: boolean;
  children: ReactNode;
}) {
  const actif = tri?.key === cle;
  const Icone = tri?.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <th aria-sort={actif ? (tri.direction === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => surTri(cle)}
        className={cn(
          "flex cursor-pointer items-center gap-1 whitespace-nowrap hover:text-foreground",
          droite && "ml-auto",
          actif && "text-foreground",
        )}
      >
        {children}
        {actif ? <Icone className="size-3" /> : null}
      </button>
    </th>
  );
}

function CategorieBadge({ code }: { code: string }) {
  return code === "GT" || code === "GE" || code === "CP" ? (
    <PspSecteurBadge categorie={code} />
  ) : (
    <span>{code}</span>
  );
}

/** Une catégorie : payé, engagé non payé et reste, sur le budget (ou l'engagé s'il le dépasse). */
function LigneCategorie({
  cat,
  surClic,
}: {
  cat: ReturnType<typeof calculerStatsSuiviAnnuel>["cat"][number];
  surClic: () => void;
}) {
  const echelle = Math.max(cat.budget, cat.engage, 1);
  const nonPaye = Math.max(0, cat.engage - cat.paye);
  return (
    <button
      type="button"
      onClick={surClic}
      className="w-full cursor-pointer rounded-lg px-2 py-2 text-left hover:bg-accent/60"
    >
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold">{cat.code}</span>
        <span className="tabnum">
          {money0(cat.engage)}
          <span className="text-muted-foreground">
            {cat.budget > 0 ? ` engagés sur ${money0(cat.budget)}` : " engagés, budget à définir"}
          </span>
        </span>
      </span>
      <span className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span
          className="bg-success"
          style={{ width: `${(Math.min(cat.paye, cat.engage) / echelle) * 100}%` }}
        />
        <span className="bg-primary" style={{ width: `${(nonPaye / echelle) * 100}%` }} />
      </span>
      <span className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span className="tabnum">Payé {money0(cat.paye)}</span>
        {cat.overrun > 0 ? (
          <span className="tabnum font-medium text-destructive">
            Dépassement {money0(cat.overrun)}
          </span>
        ) : (
          <span className="tabnum">Reste {money0(cat.reste)}</span>
        )}
        {cat.hors > 0 ? <span className="tabnum">Hors programme {money0(cat.hors)}</span> : null}
        {cat.nbSuivi > 0 ? <span>{cat.nbSuivi} sans commande</span> : null}
      </span>
    </button>
  );
}

function CommandeHistoriqueDialog({
  commande,
  onClose,
}: {
  commande: Commande;
  onClose: () => void;
}) {
  const fetchHistory = useServerFn(getCommandeHistorique);
  const { data, isLoading } = useQuery({
    queryKey: ["commande-historique", commande.id],
    queryFn: () => fetchHistory({ data: { commandeId: commande.id } }),
  });
  const rows = (data ?? []) as HistoriqueTravaux[];

  const operationLabel: Record<string, string> = {
    creation: "Création",
    modification: "Modification",
    archivage: "Archivage",
    conflit: "Conflit de réimport",
    resolution: "Résolution",
    report: "Report d'exercice",
  };
  const keyLabel: Record<string, string> = {
    numero_commande: "N° commande",
    annee_exercice: "Année",
    budget: "Budget",
    engage: "Engagé",
    paye: "Payé",
    ecart: "Écart",
    solde: "Solde",
    fournisseur: "Fournisseur",
    lot_code: "Lot",
    descriptif: "Description",
    adresse: "Adresse",
    etat_travaux: "État",
  };
  const displayedKeys = [
    "numero_commande",
    "annee_exercice",
    "budget",
    "engage",
    "paye",
    "ecart",
    "fournisseur",
    "lot_code",
    "descriptif",
    "adresse",
    "etat_travaux",
  ];
  const moneyKeys = new Set(["budget", "engage", "paye", "ecart", "solde"]);
  const fmt = (k: string, v: string | number | boolean | null | undefined) =>
    v === null || v === undefined
      ? "—"
      : typeof v === "number" && moneyKeys.has(k)
        ? money0(v)
        : String(v);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            Historique de la commande {commande.numero_commande}
          </DialogTitle>
          <DialogDescription>
            Année d'exercice : {commande.annee_exercice ?? "—"} · {rows.length} événement(s)
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement de l'historique…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun événement enregistré.</p>
        ) : (
          <div className="space-y-3">
            {rows.map((h) => {
              const avant = h.avant ?? {};
              const apres = h.apres ?? {};
              const isConflit = h.operation === "conflit";
              const isResolution = h.operation === "resolution";
              return (
                <div
                  key={h.id}
                  className="rounded-xl border border-border bg-muted/40 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {operationLabel[h.operation] ?? h.operation}
                    </span>
                    <span className="text-xs text-muted-foreground font-semibold">
                      {new Date(h.created_at).toLocaleString("fr-FR")}
                    </span>
                  </div>

                  {isResolution ? (
                    <p className="text-xs font-semibold text-foreground">
                      Version conservée : {String(apres["version_conservee"] ?? "—")}
                    </p>
                  ) : null}

                  {isConflit ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-card border border-border p-3 space-y-1">
                        <p className="text-[11px] font-semibold text-muted-foreground">
                          Ancienne version
                        </p>
                        {displayedKeys.map((k) => (
                          <p key={k} className="flex justify-between gap-2">
                            <span className="text-muted-foreground">{keyLabel[k] ?? k}</span>
                            <span
                              className={
                                String(avant[k]) !== String(apres[k])
                                  ? "text-destructive font-semibold"
                                  : "text-foreground"
                              }
                            >
                              {fmt(k, avant[k])}
                            </span>
                          </p>
                        ))}
                      </div>
                      <div className="rounded-xl bg-card border border-border p-3 space-y-1">
                        <p className="text-[11px] font-semibold text-muted-foreground">
                          Nouvelle version
                        </p>
                        {displayedKeys.map((k) => (
                          <p key={k} className="flex justify-between gap-2">
                            <span className="text-muted-foreground">{keyLabel[k] ?? k}</span>
                            <span
                              className={
                                String(avant[k]) !== String(apres[k])
                                  ? "text-success font-semibold"
                                  : "text-foreground"
                              }
                            >
                              {fmt(k, apres[k])}
                            </span>
                          </p>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-card border border-border p-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                        {displayedKeys
                          .filter((k) => apres[k] !== null && apres[k] !== undefined)
                          .map((k) => (
                            <p key={k} className="flex justify-between gap-2">
                              <span className="text-muted-foreground">{keyLabel[k] ?? k}</span>
                              <span className="text-foreground font-semibold truncate">
                                {fmt(k, apres[k])}
                              </span>
                            </p>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Enrichissement Historique CMD — sections de la Fiche Commande ──────────────
// Sources immuables : nature/corps d'état affichés en 2 variantes sans écrasement,
// corps d'état avec code en préfixe, PMR hors PSP, WPATRIMOINE à valider si ambigu,
// WNOTES lue telle quelle, rapprochement via la vue.

function DecideDialog({
  state,
  onClose,
  onSave,
}: {
  state: DecideState | null;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  useEffect(() => {
    setChoice(null);
  }, [state]);

  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md rounded-xl border-none">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <AlertTriangle className="size-4 text-warning-text" /> {state?.titre ?? "Décision"}
          </DialogTitle>
          <DialogDescription>
            Choisissez la valeur à retenir pour cette commande. Les fichiers importés ne sont pas
            modifiés.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup value={choice ?? ""} onValueChange={(v) => setChoice(v)} className="space-y-2">
          {state?.options.map((o, i) => (
            <label
              key={i}
              className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-3"
            >
              <RadioGroupItem value={o.value} id={`dec-${i}`} />
              <span className="text-xs font-semibold text-foreground">{o.label}</span>
            </label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button disabled={!choice} onClick={() => choice && onSave(choice)}>
            Valider la décision
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
