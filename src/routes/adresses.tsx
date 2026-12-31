import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Info as InfoIcon, ListTree } from "lucide-react";
import { z } from "zod";

import { useFiches } from "@/components/fiches/fiches";
import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import PatrimoineSearch from "@/components/PatrimoineSearch";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { LegendeReperes } from "@/components/commun/RepereTravaux";
import ArbrePatrimoine from "@/components/patrimoine/ArbrePatrimoine";
import FichePatrimoine, {
  VUES_FICHE,
  type VueFiche,
} from "@/components/patrimoine/FichePatrimoine";
import ArianeLieu from "@/components/patrimoine/ArianeLieu";
import { FicheLogement } from "@/components/patrimoine/FichesLot";
import ResultatsRecherche from "@/components/patrimoine/ResultatsRecherche";
import { useDialoguesLieu } from "@/components/patrimoine/useDialoguesLieu";
import { usePatrimoine } from "@/components/patrimoine/usePatrimoine";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { estGarage, pushRecent, rechercherPatrimoine } from "@/lib/adresses";
import { completerLieu, construireArbre, lotsDuLieu, type Lieu } from "@/lib/patrimoine.arbre";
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

  const { ccParTranche, patrimoine, reperes, exercice, erreurLignes, infosTranche, ...donnees } =
    usePatrimoine();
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

  const [showGarages, setShowGarages] = useState(false);
  const lotsTous = useMemo(
    () => donnees.lots.filter((l) => duCc(l.tranche_code)),
    [donnees.lots, duCc],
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

  const lignes = useMemo(
    () => donnees.lignes?.filter((l) => duCc(l.tranche)),
    [donnees.lignes, duCc],
  );

  // Fiche logement : `?lot=` EST l'état ouvert de la fiche, le retour du navigateur la ferme.
  const selectedLot = useMemo(
    () => (lot ? (donnees.lots.find((l) => l.code_patrimoine === lot) ?? null) : null),
    [donnees.lots, lot],
  );
  const ouvrirFicheLot = (codePatrimoine: string) =>
    navigate({ search: (prev) => ({ ...prev, lot: codePatrimoine }) });
  const fermerFicheLot = () => navigate({ search: (prev) => ({ ...prev, lot: undefined }) });
  const [arbreOuvert, setArbreOuvert] = useState(false);

  const { ouvrir } = useFiches();
  const { surLocataire, surTravaux, surEtiquette, etiquettes, dialogues } = useDialoguesLieu();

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
                  {...{ ouvrirFicheLot, handleSearch }}
                  setSelectedLocataire={surLocataire}
                  navigate={(o) => aller(o.search)}
                />
              ) : (
                <FichePatrimoine
                  lieu={lieu}
                  arbre={arbre}
                  lots={lotsLieu}
                  lotsTous={lotsLieuTous}
                  lignes={lignes}
                  erreurLignes={erreurLignes}
                  reperes={reperes}
                  exercice={exercice}
                  etiquettes={etiquettes}
                  infosTranche={infosTranche(lieu)}
                  vue={vue}
                  surVue={(v: VueFiche | undefined) =>
                    navigate({ search: (prev) => ({ ...prev, vue: v }), replace: true })
                  }
                  surChoix={aller}
                  surLot={ouvrirFicheLot}
                  surLocataire={surLocataire}
                  surTravaux={surTravaux}
                  surEtiquette={surEtiquette}
                  surCommande={(id) => ouvrir({ type: "commande", id })}
                  ariane={<ArianeLieu lieu={lieu} aller={aller} />}
                />
              )}
            </div>
          </>
        )}
      </main>

      <FicheLogement
        lot={selectedLot}
        onClose={fermerFicheLot}
        onOpenCommande={(id) => id && ouvrir({ type: "commande", id })}
        onOpenLocataire={() => selectedLot && surLocataire(selectedLot)}
      />
      {dialogues}
    </div>
  );
}
