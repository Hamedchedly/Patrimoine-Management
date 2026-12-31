import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Info as InfoIcon, ListTree } from "lucide-react";
import { z } from "zod";

import CommandeFicheDialog from "@/components/CommandeFicheDialog";
import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import PatrimoineSearch from "@/components/PatrimoineSearch";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { LegendeReperes } from "@/components/commun/RepereTravaux";
import ArbrePatrimoine from "@/components/patrimoine/ArbrePatrimoine";
import FichePatrimoine, {
  VUES_FICHE,
  type VueFiche,
} from "@/components/patrimoine/FichePatrimoine";
import { FicheLocataire, FicheLogement, TravauxDialog } from "@/components/patrimoine/FichesLot";
import ResultatsRecherche from "@/components/patrimoine/ResultatsRecherche";
import { EtiquetteTrancheEditeur } from "@/components/tranches/EtiquetteTranche";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  entreeDe,
  estGarage,
  pushRecent,
  rechercherPatrimoine,
  type LotItem,
} from "@/lib/adresses";
import { exerciceCourant } from "@/lib/dates";
import { getVillesGeo } from "@/lib/geo/functions";
import { getCcParTranche, getPatrimoine, type TravauxScope } from "@/lib/isis/functions";
import { completerLieu, construireArbre, lotsDuLieu, type Lieu } from "@/lib/patrimoine.arbre";
import { lignesAnalyse } from "@/lib/pilotage/analyse";
import { useEtiquettesTranches } from "@/lib/tranches/etiquettes.hooks";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";
import { getReperesTravaux } from "@/lib/travaux/indicateurs.functions";
import { cn } from "@/lib/utils";

// `z.coerce.string()` : TanStack Router JSON-parse les query params (« 1426 », « 1234 »)
// arrivent en number → coerce les convertit en string sans casser le rendu (erreur 500 sinon).
// `lot` : code patrimoine de la fiche logement ouverte (deep-link back-aware, Phase 7A).
// `vue` : onglet de la fiche du lieu (contenu par défaut).
// `retour` : provenance (ex. fournisseurId) pour afficher un retour contextuel (Phase 6B).
const searchSchema = z.object({
  q: z.coerce.string().optional(),
  ville: z.coerce.string().optional(),
  tranche: z.coerce.string().optional(),
  rue: z.coerce.string().optional(),
  adresse: z.coerce.string().optional(),
  cc: z.coerce.string().optional(),
  lot: z.coerce.string().optional(),
  retour: z.coerce.string().optional(),
  vue: z.enum(VUES_FICHE).optional().catch(undefined),
});

export const Route = createFileRoute("/adresses")({
  validateSearch: searchSchema,
  component: AdressesPage,
});

const SANS_CC = "__sans_cc__";

function AdressesPage() {
  const { q, ville, tranche, rue, adresse, lot, retour, cc, vue } = Route.useSearch();
  const navigate = Route.useNavigate();

  const fetchReperes = useServerFn(getReperesTravaux);
  const { data: reperesData } = useQuery({
    queryKey: ["reperes-travaux"],
    queryFn: () => fetchReperes(),
    staleTime: 1000 * 60 * 5,
  });
  const reperes = reperesData?.reperes;
  const exercice = reperesData?.exercice ?? exerciceCourant();

  // V8.16w : CC courant par tranche (filtre « chargé clientèle » du patrimoine).
  const fetchCc = useServerFn(getCcParTranche);
  const { data: ccParTrancheData } = useQuery({
    queryKey: ["patrimoine-cc"],
    queryFn: () => fetchCc(),
    staleTime: 1000 * 60 * 5,
  });
  const ccParTranche = useMemo(
    () =>
      (ccParTrancheData ?? {}) as Record<string, { sousSecteur: string | null; cc: string | null }>,
    [ccParTrancheData],
  );
  const ccOptions = useMemo(() => {
    const valeurs = Object.values(ccParTranche);
    return {
      list: [...new Set(valeurs.flatMap((v) => (v.cc ? [v.cc] : [])))].sort((a, b) =>
        a.localeCompare(b, "fr", { numeric: true }),
      ),
      hasSans: valeurs.some((v) => !v.cc),
    };
  }, [ccParTranche]);
  const duCc = useCallback(
    (code: string | null) => {
      if (!cc) return true;
      const nom = ccParTranche[code ?? ""]?.cc;
      return cc === SANS_CC ? !nom : nom === cc;
    },
    [cc, ccParTranche],
  );

  // Tout le patrimoine en une lecture, partagée avec l'accueil : on passe d'un lieu à l'autre
  // sans attendre.
  const fetchPatrimoine = useServerFn(getPatrimoine);
  const patrimoine = useQuery({
    queryKey: ["patrimoine"],
    queryFn: () => fetchPatrimoine(),
    staleTime: 1000 * 60,
  });
  const [showGarages, setShowGarages] = useState(false);
  const lotsTous = useMemo(
    () => ((patrimoine.data?.lots ?? []) as LotItem[]).filter((l) => duCc(l.tranche_code)),
    [patrimoine.data, duCc],
  );
  // Garages, boxes et parkings masqués par défaut.
  const visibleLots = useMemo(
    () => (showGarages ? lotsTous : lotsTous.filter((l) => !estGarage(l))),
    [lotsTous, showGarages],
  );
  const arbre = useMemo(() => construireArbre(visibleLots), [visibleLots]);

  const lieu = useMemo(
    () => completerLieu(lotsTous, { ville, tranche, rue: rue ?? adresse }),
    [lotsTous, ville, tranche, rue, adresse],
  );
  const lotsLieu = useMemo(() => lotsDuLieu(visibleLots, lieu), [visibleLots, lieu]);
  const lotsLieuTous = useMemo(() => lotsDuLieu(lotsTous, lieu), [lotsTous, lieu]);

  // Budget et commandes : mêmes données et mêmes calculs que Budgets et la vue d'ensemble.
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
  });
  const fetchVillesGeo = useServerFn(getVillesGeo);
  const villesGeo = useQuery({
    queryKey: ["villes-geo"],
    queryFn: () => fetchVillesGeo(),
    staleTime: 1000 * 60 * 30,
  });
  const lignes = useMemo(
    () =>
      budget.data && !villesGeo.isLoading
        ? lignesAnalyse(budget.data, villesGeo.data).filter((l) => duCc(l.tranche))
        : undefined,
    [budget.data, villesGeo.data, villesGeo.isLoading, duCc],
  );

  // Fiche logement : `?lot=` EST l'état ouvert de la fiche, le retour du navigateur la ferme.
  const selectedLot = useMemo(
    () =>
      lot
        ? (((patrimoine.data?.lots ?? []) as LotItem[]).find((l) => l.code_patrimoine === lot) ??
          null)
        : null,
    [patrimoine.data, lot],
  );
  const ouvrirFicheLot = (codePatrimoine: string) =>
    navigate({ search: (prev) => ({ ...prev, lot: codePatrimoine }) });
  const fermerFicheLot = () => navigate({ search: (prev) => ({ ...prev, lot: undefined }) });
  const [selectedLocataire, setSelectedLocataire] = useState<LotItem | null>(null);
  const [travauxScope, setTravauxScope] = useState<TravauxScope | null>(null);
  const [commandeFicheId, setCommandeFicheId] = useState<string | null>(null);
  const [arbreOuvert, setArbreOuvert] = useState(false);

  // V8.18 : étiquettes des tranches.
  const [etiquetteEdit, setEtiquetteEdit] = useState<string | null>(null);
  const { etiquettesParTranche, refetch: rafraichirEtiquettes } = useEtiquettesTranches();

  /** Change de lieu en gardant l'onglet et le chargé de clientèle choisis. */
  const aller = (l: Lieu) => {
    setArbreOuvert(false);
    void navigate({
      search: (prev) => ({ ...l, vue: prev.vue, cc: prev.cc, retour: prev.retour }),
    });
  };
  const handleSearch = (val: string) => {
    // La recherche est globale : on repart d'un état vierge, en gardant le chargé de clientèle.
    void navigate({ search: (prev) => ({ q: val || undefined, cc: prev.cc }) });
  };

  const villeRows = useMemo(
    () => arbre.map((v) => ({ ville: v.ville, tranches: v.tranches.length, lots: v.nbLots })),
    [arbre],
  );
  const resultatsRecherche = useMemo(
    () => (q?.trim() ? rechercherPatrimoine(q, visibleLots, villeRows) : null),
    [q, visibleLots, villeRows],
  );

  // V8.16u : « Recherches récentes » de l'accueil, la dernière adresse consultée.
  const nbLotsLieu = lotsLieu.length;
  useEffect(() => {
    if (lieu.ville && lieu.rue && nbLotsLieu)
      pushRecent({ rue: lieu.rue, ville: lieu.ville, lots: nbLotsLieu });
  }, [lieu.ville, lieu.rue, nbLotsLieu]);

  const infos = patrimoine.data?.tranches.find((t) => t.code === lieu.tranche);
  const etapes: { libelle: string; lieu: Lieu }[] = [
    { libelle: "Tout le secteur", lieu: {} },
    ...(lieu.ville ? [{ libelle: lieu.ville, lieu: { ville: lieu.ville } }] : []),
    ...(lieu.tranche
      ? [
          {
            libelle: `Tranche ${lieu.tranche}`,
            lieu: { ville: lieu.ville, tranche: lieu.tranche },
          },
        ]
      : []),
    ...(lieu.rue ? [{ libelle: entreeDe(lieu.rue), lieu }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PageHeader
        title="Patrimoine"
        subtitle="Résidences, adresses et logements, avec leurs travaux."
      >
        <label className="flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-muted-foreground">
          <Checkbox
            checked={showGarages}
            onCheckedChange={(checked) => setShowGarages(checked === true)}
          />
          Afficher les garages
        </label>
        {/* V8.16w — filtre « chargé clientèle » (CC courant du patrimoine). */}
        <Select
          value={cc || "__tous__"}
          onValueChange={(v) =>
            navigate({ search: (prev) => ({ ...prev, cc: v === "__tous__" ? undefined : v }) })
          }
        >
          <SelectTrigger className="h-9 w-56 text-xs">
            <SelectValue>
              {!cc
                ? "Tous les chargés de clientèle"
                : cc === SANS_CC
                  ? "Sans chargé de clientèle"
                  : cc}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__tous__">Tous les chargés de clientèle</SelectItem>
            {ccOptions.list.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
            {ccOptions.hasSans ? (
              <SelectItem value={SANS_CC}>Sans chargé de clientèle</SelectItem>
            ) : null}
          </SelectContent>
        </Select>
        <PatrimoineSearch
          q={q}
          villes={villeRows}
          lots={patrimoine.data ? visibleLots : undefined}
          onSearch={handleSearch}
          onNavigate={(search) => navigate({ search: (prev) => ({ ...search, cc: prev.cc }) })}
        />
      </PageHeader>

      <main className={cn(LARGEUR_PAGE.normale, "flex-1 space-y-4 py-4")}>
        {/* Retour contextuel (Phase 6B) : provenance fiche fournisseur via ?retour=. */}
        {retour ? (
          <Link
            to="/fournisseurs/$fournisseurId"
            params={{ fournisseurId: retour }}
            search={{ cmd: undefined, annee: undefined }}
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            ← Fiche fournisseur
          </Link>
        ) : null}

        {patrimoine.isLoading ? (
          <EtatChargement libelle="Chargement du patrimoine…" />
        ) : patrimoine.error ? (
          <EtatErreur
            titre="Impossible de charger le patrimoine"
            erreur={patrimoine.error}
            surReessayer={() => void patrimoine.refetch()}
          />
        ) : visibleLots.length === 0 ? (
          <EtatVide
            icone={InfoIcon}
            titre="Aucun résultat"
            texte="Aucun lot ne correspond à ces filtres."
            action={
              <Button variant="outline" onClick={() => navigate({ search: {} })}>
                Effacer les filtres
              </Button>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <LegendeReperes exercice={exercice} />
              <Button
                variant="outline"
                size="sm"
                className="min-[1400px]:hidden"
                aria-expanded={arbreOuvert}
                onClick={() => setArbreOuvert(!arbreOuvert)}
              >
                <ListTree className="size-4" />
                {arbreOuvert ? "Masquer l'arborescence" : "Arborescence"}
              </Button>
            </div>
            <div className="grid grid-cols-1 items-start gap-4 min-[1400px]:grid-cols-[17rem_minmax(0,1fr)]">
              <aside
                className={cn(
                  "max-h-80 overflow-y-auto rounded-lg border bg-card min-[1400px]:sticky min-[1400px]:top-16 min-[1400px]:block min-[1400px]:max-h-[calc(100dvh-5rem)]",
                  !arbreOuvert && "hidden",
                )}
              >
                <ArbrePatrimoine
                  arbre={arbre}
                  lieu={resultatsRecherche ? undefined : lieu}
                  surChoix={aller}
                />
              </aside>
              {resultatsRecherche ? (
                <ResultatsRecherche
                  {...{ q, resultatsRecherche, visibleLots, reperes, exercice }}
                  {...{ ouvrirFicheLot, setSelectedLocataire, handleSearch }}
                  navigate={(o) => aller(o.search)}
                />
              ) : (
                <FichePatrimoine
                  lieu={lieu}
                  arbre={arbre}
                  lots={lotsLieu}
                  lotsTous={lotsLieuTous}
                  lignes={lignes}
                  erreurLignes={budget.error}
                  reperes={reperes}
                  exercice={exercice}
                  etiquettes={etiquettesParTranche}
                  infosTranche={
                    lieu.tranche
                      ? {
                          libelle: infos?.libelle ?? null,
                          copro: infos?.copro_numero ?? null,
                          sousSecteur:
                            ccParTranche[lieu.tranche]?.sousSecteur ?? infos?.sous_secteur ?? null,
                          cc: ccParTranche[lieu.tranche]?.cc ?? null,
                        }
                      : undefined
                  }
                  vue={vue}
                  surVue={(v: VueFiche | undefined) =>
                    navigate({ search: (prev) => ({ ...prev, vue: v }), replace: true })
                  }
                  surChoix={aller}
                  surLot={ouvrirFicheLot}
                  surLocataire={setSelectedLocataire}
                  surTravaux={setTravauxScope}
                  surEtiquette={setEtiquetteEdit}
                  surCommande={setCommandeFicheId}
                  ariane={
                    etapes.length > 1 ? (
                      <nav
                        aria-label="Emplacement"
                        className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
                      >
                        {etapes.map((e, i) => (
                          <span key={e.libelle} className="flex items-center gap-1">
                            {i ? <ChevronRight className="size-3" aria-hidden /> : null}
                            {i === etapes.length - 1 ? (
                              <span aria-current="location">{e.libelle}</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => aller(e.lieu)}
                                className="cursor-pointer hover:text-primary hover:underline"
                              >
                                {e.libelle}
                              </button>
                            )}
                          </span>
                        ))}
                      </nav>
                    ) : null
                  }
                />
              )}
            </div>
          </>
        )}
      </main>

      {/* V8.18 — éditeur d'étiquette de tranche (VEFA, RACHAT, USUFRUIT…). */}
      <EtiquetteTrancheEditeur
        open={!!etiquetteEdit}
        trancheCode={etiquetteEdit}
        etiquette={etiquetteEdit ? etiquettesParTranche[etiquetteEdit] : undefined}
        onOpenChange={(o) => {
          if (!o) setEtiquetteEdit(null);
        }}
        onSaved={() => void rafraichirEtiquettes()}
      />

      <FicheLogement
        lot={selectedLot}
        onClose={fermerFicheLot}
        onOpenCommande={(id) => setCommandeFicheId(id)}
        onOpenLocataire={() => setSelectedLocataire(selectedLot)}
      />
      <FicheLocataire lot={selectedLocataire} onClose={() => setSelectedLocataire(null)} />
      <TravauxDialog
        scope={travauxScope}
        onClose={() => setTravauxScope(null)}
        onOpenCommande={(id) => setCommandeFicheId(id)}
      />
      {/* Fiche commande en overlay depuis le patrimoine (même composant que le Dashboard) */}
      <CommandeFicheDialog
        open={!!commandeFicheId}
        commandeId={commandeFicheId}
        onClose={() => setCommandeFicheId(null)}
        readOnly
      />
    </div>
  );
}
