/**
 * OPÉRATIONS : page unique du devis à la fin des travaux (remplace Suivi devis et Pilotage).
 * Tableau, Kanban et compteurs partagent la même liste (voir lib/kanban/lignes).
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarRange,
  ClipboardCheck,
  Columns3,
  Inbox,
  Link2,
  Plus,
  Send,
  Table2,
  Search,
} from "lucide-react";
import { toast } from "sonner";

import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { KpiOperations } from "@/components/commun/Indicateurs";
import { ChampRecherche } from "@/components/commun/ChampRecherche";
import { suggestions } from "@/lib/pilotage/suggestions";
import { Segments } from "@/components/commun/Segments";
import { CLE_PREPARATION } from "@/components/operations/AvantTravaux";
import CampagneDevis from "@/components/operations/CampagneDevis";
import SaisirDevisDialog from "@/components/operations/SaisirDevisDialog";
import CarteOperation, { type ActionsLigne } from "@/components/operations/CarteOperation";
import CommandesARapprocher from "@/components/operations/CommandesARapprocher";
import DeclarerTermineeDialog from "@/components/operations/DeclarerTermineeDialog";
import DevisRecus from "@/components/operations/DevisRecus";
import EtapeSuivanteDialog from "@/components/operations/EtapeSuivanteDialog";
import NouvelleDemandeDialog from "@/components/operations/NouvelleDemandeDialog";
import ListeControle from "@/components/operations/ListeControle";
import FiltrePastilles from "@/components/operations/FiltrePastilles";
import PlanifierDialog from "@/components/operations/PlanifierDialog";
import type { CouleurPastille } from "@/lib/pilotage/pastille";
import PlanningAnnee from "@/components/operations/PlanningAnnee";
import TableauOperations from "@/components/operations/TableauOperations";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { VuesEnregistrees } from "@/components/commun/VuesEnregistrees";
import DevisGroupesParLotDialog from "@/components/suivi/DevisGroupesParLotDialog";
import SuiviOperationFiche from "@/components/suivi/SuiviOperationFiche";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { extraireErTexte } from "@/lib/commande/rattachement.lots";
import { messageErreur } from "@/lib/erreurs";
import {
  confronterKanbanCommandesPassees,
  retirerCloture,
  supprimerCommandePassee,
} from "@/lib/kanban/functions";
import {
  cleLigne,
  correspondRecherche,
  estEcartee,
  groupeDeLigne,
  kpiExercice,
  trierLignes,
  type LigneOperation,
} from "@/lib/kanban/lignes";
import {
  GROUPES_KANBAN,
  RANG_COLONNE_KANBAN,
  anneesKanban,
  type GroupeKanban,
  type TriCartesKanban,
} from "@/lib/kanban/view";
import { exerciceCourant } from "@/lib/dates";
import { PREMIERE_ANNEE_REPORT } from "@/lib/psp/reports";
import { reporterOperations } from "@/lib/psp/prep.supabase.functions";
import { ROUTES } from "@/lib/navigation";
import { getLotsParRefsEr } from "@/lib/psp/prep.supabase.functions";
import type { OperationCandidate } from "@/lib/psp/devis.recus";
import type { SuiviOperationVue } from "@/lib/psp/suivi.foundation";
import {
  appliquerErAdresse,
  indexerLotsParCode,
  ligneDemandeDevisDepuisOperation,
  type LotErLeger,
} from "@/lib/psp/suivi.view";
import { useEtiquettesTranches } from "@/lib/tranches/etiquettes.hooks";
import { cn } from "@/lib/utils";

export const VUES_OPERATIONS = [
  "tableau",
  "kanban",
  "preparer",
  "planning",
  "campagne",
  "devis-recus",
  "rapprocher",
] as const;
export type RechercheOperations = {
  vue?: (typeof VUES_OPERATIONS)[number] | undefined;
  exercice?: number | undefined;
  etat?: GroupeKanban | undefined;
  q?: string | undefined;
  cc?: string | undefined;
  /** Opération dont la fiche est ouverte. */
  op?: string | undefined;
  /** Arrivée depuis le bouton « Créer » : ouvre la nouvelle demande. */
  creer?: boolean | undefined;
};

const TOUS = "__tous__";
const SANS_CC = "__sans_cc__";
const CLES = [
  "psp-suivi-annuel",
  "psp-suivi-operations",
  "kanban-commandes-passees",
  "kanban-clotures",
  CLE_PREPARATION[0],
];

export default function OperationsPage({
  recherche,
  surRecherche,
}: {
  recherche: RechercheOperations;
  surRecherche: (patch: RechercheOperations) => void;
}) {
  const queryClient = useQueryClient();
  const vue = recherche.vue ?? "tableau";

  const {
    etatSite,
    exercice,
    ops,
    registre,
    preparation,
    operations,
    parId,
    commandesPassees,
    lignesRegistre,
    clotureParCle,
    toutes,
    pointsParOp,
    planningParOp,
    alertes,
    pastilles,
  } = useLignesOperations(recherche.exercice);
  const confronterFn = useServerFn(confronterKanbanCommandesPassees);
  const supprimerFn = useServerFn(supprimerCommandePassee);
  const retirerFn = useServerFn(retirerCloture);
  const lotsErFn = useServerFn(getLotsParRefsEr);
  const reporterFn = useServerFn(reporterOperations);
  const enCours = exerciceCourant();
  const { etiquettesParTranche } = useEtiquettesTranches();

  const nbUrgentes = [...alertes.values()].filter((a) =>
    a.some((x) => x.niveau === "urgent"),
  ).length;
  // Devis reçus : toutes les opérations, car un devis peut viser un autre exercice.
  const candidates = useMemo((): OperationCandidate[] => {
    const deLExercice = new Set(toutes.map((l) => l.key));
    return operations
      .map((o) => ({
        id: o.identite.id,
        tranche: o.identite.tranche,
        adresse: o.programmation.adresse_rue ?? o.programmation.adresse,
        nature: o.programmation.nature,
        demandes: o.consultation.entreprises.flatMap((e) =>
          e.devis.map((d) => ({
            id: d.id,
            entreprise: d.entreprise || e.entreprise,
            statut: d.statut,
            montant: d.montant,
          })),
        ),
      }))
      .sort(
        (a, b) =>
          Number(deLExercice.has(b.id)) - Number(deLExercice.has(a.id)) ||
          a.tranche.localeCompare(b.tranche, "fr", { numeric: true }),
      );
  }, [operations, toutes]);
  const nbDevisRecus = preparation.data?.devisRecus.length ?? 0;
  const kpi = useMemo(() => kpiExercice(lignesRegistre, toutes), [lignesRegistre, toutes]);

  // Saisie locale, reportée dans l'adresse de la page avec un léger délai.
  const [q, setQ] = useState(recherche.q ?? "");
  useEffect(() => {
    const t = setTimeout(() => {
      if (q !== (recherche.q ?? "")) surRecherche({ q: q || undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const [tri, setTri] = useState<TriCartesKanban>("recent");
  const [couleur, setCouleur] = useState<CouleurPastille | null>(null);

  const ccListe = useMemo(
    () =>
      [...new Set(toutes.map((l) => (l.cc ?? "").trim()).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [toutes],
  );
  const propositions = useMemo(
    () =>
      suggestions([
        ...toutes.map((l): [string, string | null] => ["Tranche", l.tranche]),
        ...toutes.map((l): [string, string | null] => ["Ville", l.ville]),
        ...toutes.map((l): [string, string | null] => ["Entreprise", l.entreprise]),
        ...toutes.map((l): [string, string | null] => ["Adresse", l.adresse]),
        ...toutes.map((l): [string, string | null] => ["Travaux", l.nature]),
        ...toutes.map((l): [string, string | null] => ["Commande", l.numero]),
      ]),
    [toutes],
  );
  const filtrees = useMemo(
    () =>
      toutes.filter((l) => {
        const cc = (l.cc ?? "").trim();
        if (recherche.cc === SANS_CC ? cc : recherche.cc && cc !== recherche.cc) return false;
        if (couleur && pastilles.get(l.key)?.couleur !== couleur) return false;
        return correspondRecherche(l, q);
      }),
    [toutes, recherche.cc, q, couleur, pastilles],
  );
  const parGroupe = useMemo(() => {
    const m = new Map<GroupeKanban, LigneOperation[]>(GROUPES_KANBAN.map((g) => [g.code, []]));
    for (const l of filtrees) m.get(groupeDeLigne(l))?.push(l);
    return m;
  }, [filtrees]);
  const affichees = recherche.etat ? (parGroupe.get(recherche.etat) ?? []) : filtrees;

  const [etape, setEtape] = useState<LigneOperation | null>(null);
  const [declaree, setDeclaree] = useState<LigneOperation | null>(null);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [devisGroupes, setDevisGroupes] = useState(false);
  const [demande, setDemande] = useState(false);
  const [confirmerReport, setConfirmerReport] = useState(false);
  /** Saisie d'un devis : opération préremplie ("" = à choisir), `null` = fermée. */
  const [saisie, setSaisie] = useState<string | null>(null);
  useEffect(() => {
    if (!recherche.creer) return;
    setDemande(true);
    surRecherche({ creer: undefined });
  }, [recherche.creer, surRecherche]);

  // Adresse exacte du logement quand l'opération cite un ER (mails de demande de devis).
  const refsEr = useMemo(() => {
    if (!selection) return [];
    const refs = new Set<string>();
    for (const l of toutes)
      for (const texte of [l.adresse, l.nature])
        for (const r of extraireErTexte(texte)) refs.add(r);
    return [...refs];
  }, [selection, toutes]);
  const lotsEr = useQuery({
    queryKey: ["psp-lots-er", refsEr.join("|")],
    queryFn: () => lotsErFn({ data: { refs: refsEr } }),
    enabled: refsEr.length > 0,
    staleTime: 5 * 60_000,
  });
  const lignesDevis = useMemo(() => {
    if (!selection || !exercice) return [];
    const parCode = indexerLotsParCode((lotsEr.data as LotErLeger[] | undefined) ?? []);
    return toutes
      .filter((l) => l.kind === "op" && selection.has(l.key))
      .map((l) => {
        const op = parId.get(l.key) as SuiviOperationVue;
        const base = ligneDemandeDevisDepuisOperation(op, exercice);
        return appliquerErAdresse(
          { ...base, adresse_rue: l.adresse, ville: l.ville, montant: l.montant },
          parCode,
        );
      });
  }, [selection, toutes, parId, exercice, lotsEr.data]);

  // Non commandées parmi les lignes cochées.
  const aReporter = toutes.filter(
    (l) =>
      l.kind === "op" &&
      selection?.has(l.key) &&
      !l.reporteeSur &&
      !l.numero &&
      RANG_COLONNE_KANBAN[l.colonne] <= RANG_COLONNE_KANBAN.commande_a_passer,
  );

  const rafraichir = async () => {
    await Promise.all(CLES.map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
  };
  const agir = async (action: () => Promise<unknown>, ok: string, echec: string) => {
    try {
      await action();
      toast.success(ok);
      await rafraichir();
    } catch (e) {
      toast.error(`${echec} ${messageErreur(e).texte}`);
    }
  };

  const [planifiee, setPlanifiee] = useState<LigneOperation | null>(null);
  const actions: ActionsLigne = {
    alertes,
    pastilles,
    surPlanifier: setPlanifiee,
    surFiche: (l) => {
      if (l.kind === "op") surRecherche({ op: l.key });
      else setDeclaree(l);
    },
    surEtape: setEtape,
    surDeclarer: setDeclaree,
    surRetirerSignalement: (l) => {
      const c = clotureParCle.get(cleLigne(l));
      if (c)
        void agir(
          () => retirerFn({ data: { id: c.id } }),
          "Signalement retiré.",
          "Signalement non retiré.",
        );
    },
    surSupprimerCommande: (id) =>
      void agir(
        () => supprimerFn({ data: { id } }),
        "Commande saisie supprimée.",
        "Suppression impossible.",
      ),
  };

  const annees = useMemo(() => {
    const s = new Set<number>([
      ...anneesKanban(operations),
      ...((registre.data?.anneesDisponibles ?? []) as number[]),
    ]);
    if (exercice) s.add(exercice);
    return [...s].sort((a, b) => b - a);
  }, [operations, registre.data, exercice]);

  const sansDevis = toutes.filter(
    (l) => l.kind === "op" && l.colonne === "sans_devis" && !estEcartee(l),
  );
  const aConfirmer = commandesPassees.filter((c) => c.statut === "a_confirmer").length;
  const conflits = filtrees.filter((l) => l.kind === "op" && l.carte.conflit_pilotage);
  const ficheOp = recherche.op ? parId.get(recherche.op) : undefined;
  const erreur = ops.error ?? registre.error;
  const chargement = !erreur && (!ops.data || !registre.data);

  return (
    <div className="pb-12">
      <PageHeader
        largeur="large"
        title="Opérations"
        subtitle="Du devis à la fin des travaux, pour l'exercice choisi."
        bas={
          <div className="flex flex-wrap items-center gap-2">
            <Segments
              label="Affichage"
              valeur={vue}
              surChange={(v) => surRecherche({ vue: v })}
              options={[
                {
                  valeur: "tableau",
                  label: (
                    <>
                      <Table2 aria-hidden /> Tableau
                    </>
                  ),
                },
                {
                  valeur: "kanban",
                  label: (
                    <>
                      <Columns3 aria-hidden /> Kanban
                    </>
                  ),
                },
                {
                  valeur: "preparer",
                  label: (
                    <>
                      <ClipboardCheck aria-hidden /> Liste de contrôle
                    </>
                  ),
                  ...(nbUrgentes > 0 ? { compte: nbUrgentes } : {}),
                },
                {
                  valeur: "planning",
                  label: (
                    <>
                      <CalendarRange aria-hidden /> Planning
                    </>
                  ),
                },
                {
                  valeur: "campagne",
                  label: (
                    <>
                      <Send aria-hidden /> Campagne de devis
                    </>
                  ),
                },
                {
                  valeur: "devis-recus",
                  label: (
                    <>
                      <Inbox aria-hidden /> Devis reçus
                    </>
                  ),
                  ...(nbDevisRecus > 0 ? { compte: nbDevisRecus } : {}),
                },
                {
                  valeur: "rapprocher",
                  label: (
                    <>
                      <Link2 aria-hidden /> À rapprocher
                    </>
                  ),
                  ...(etatSite.data && etatSite.data.exercice === exercice
                    ? { compte: etatSite.data.aRapprocher }
                    : {}),
                },
              ]}
            />
            {vue !== "devis-recus" ? (
              <ChampRecherche
                className="min-w-52 flex-1 sm:max-w-sm"
                label="Filtrer les opérations"
                placeholder="Filtrer : tranche, adresse, travaux, entreprise…"
                valeur={q}
                surChange={setQ}
                propositions={propositions}
              />
            ) : null}
            {vue !== "rapprocher" && vue !== "devis-recus" ? (
              <Select
                value={recherche.cc ?? TOUS}
                onValueChange={(v) => surRecherche({ cc: v === TOUS ? undefined : v })}
              >
                <SelectTrigger className="w-44" aria-label="Chargé de clientèle">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>Tous les chargés</SelectItem>
                  {ccListe.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                  <SelectItem value={SANS_CC}>Sans chargé</SelectItem>
                </SelectContent>
              </Select>
            ) : null}
            {vue === "kanban" ? (
              <Select value={tri} onValueChange={(v) => setTri(v as TriCartesKanban)}>
                <SelectTrigger className="w-44" aria-label="Ordre des cartes">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Modifiées récemment</SelectItem>
                  <SelectItem value="tranche">Par tranche</SelectItem>
                  <SelectItem value="etat">Par avancement</SelectItem>
                </SelectContent>
              </Select>
            ) : null}
          </div>
        }
      >
        <VuesEnregistrees
          cle="operations"
          actuelle={{
            vue: recherche.vue,
            etat: recherche.etat,
            cc: recherche.cc,
            q: recherche.q,
          }}
          surAppliquer={(v) => {
            setQ(v.q ?? "");
            surRecherche({ vue: v.vue ?? "tableau", etat: v.etat, cc: v.cc, q: v.q });
          }}
        />
        <Select
          value={exercice ? String(exercice) : ""}
          onValueChange={(v) => {
            setSelection(null);
            surRecherche({ exercice: Number(v) });
          }}
        >
          <SelectTrigger className="w-36" aria-label="Exercice">
            <SelectValue placeholder="Exercice" />
          </SelectTrigger>
          <SelectContent>
            {annees.map((a) => (
              <SelectItem key={a} value={String(a)}>
                Exercice {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setDemande(true)}>
          <Plus className="size-4" /> Nouvelle demande
        </Button>
        <Button variant="outline" onClick={() => setSaisie("")}>
          Saisir un devis
        </Button>
        <Button
          title="Par lot de travaux ou ligne par ligne. Vous relisez tout avant l'envoi."
          onClick={() => surRecherche({ vue: "campagne" })}
        >
          <Send className="size-4" /> Demander des devis ({sansDevis.length})
        </Button>
      </PageHeader>

      <main className={cn(LARGEUR_PAGE.large, "space-y-4 pt-4")}>
        {!erreur && !chargement && ["tableau", "kanban", "planning"].includes(vue) ? (
          <FiltrePastilles
            lignes={toutes}
            pastilles={pastilles}
            choisie={couleur}
            surChoix={setCouleur}
          />
        ) : null}
        {erreur ? (
          <EtatErreur
            titre="Impossible de charger les opérations"
            erreur={erreur}
            surReessayer={() => void rafraichir()}
          />
        ) : vue === "rapprocher" ? (
          exercice ? (
            <CommandesARapprocher
              exercice={exercice}
              q={q}
              surFiche={(id) => surRecherche({ op: id })}
            />
          ) : null
        ) : chargement ? (
          <EtatChargement libelle="Chargement des opérations…" />
        ) : (vue === "preparer" || vue === "devis-recus") && !preparation.data?.disponible ? (
          preparation.error ? (
            <EtatErreur
              titre="Impossible de charger la préparation des travaux"
              erreur={preparation.error}
              surReessayer={() => void preparation.refetch()}
            />
          ) : preparation.data ? (
            <EtatVide
              titre="Cette vue n'est pas encore activée"
              texte="La base de données attend une mise à jour."
            />
          ) : (
            <EtatChargement libelle="Chargement de la préparation des travaux…" />
          )
        ) : vue === "campagne" ? (
          <CampagneDevis
            lignes={filtrees}
            surFiche={actions.surFiche}
            surSaisir={setSaisie}
            surPreparer={(cles) => {
              setSelection(new Set(cles));
              setDevisGroupes(true);
            }}
          />
        ) : vue === "devis-recus" ? (
          <DevisRecus
            devis={preparation.data?.devisRecus ?? []}
            operations={candidates}
            surChangement={rafraichir}
          />
        ) : vue === "planning" ? (
          <PlanningAnnee
            exercice={exercice as number}
            lignes={filtrees.filter((l) => !l.reporteeSur)}
            planning={planningParOp}
            disponible={preparation.data?.disponible ?? false}
            actions={actions}
            surChangement={rafraichir}
          />
        ) : vue === "preparer" ? (
          <ListeControle
            lignes={filtrees.filter((l) => !estEcartee(l))}
            points={pointsParOp}
            planning={planningParOp}
            alertes={alertes}
            actions={actions}
            surDemanderDevis={(cles) => {
              setSelection(new Set(cles));
              setDevisGroupes(true);
            }}
          />
        ) : (
          <>
            <KpiOperations kpi={kpi} />

            {nbUrgentes > 0 ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-2 text-sm">
                <AlertTriangle className="size-4 text-destructive" aria-hidden />
                {nbUrgentes === 1
                  ? "1 opération a un point à régler d'urgence avant travaux."
                  : `${nbUrgentes} opérations ont un point à régler d'urgence avant travaux.`}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => surRecherche({ vue: "preparer" })}
                >
                  Voir
                </Button>
              </div>
            ) : null}

            {conflits.length > 0 || aConfirmer > 0 ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2 text-sm">
                <AlertTriangle className="size-4 text-warning-text" aria-hidden />
                {conflits[0] ? (
                  <span className="flex items-center gap-2">
                    {conflits.length} états fixés à la main ne correspondent plus à l'import.
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEtape(conflits[0] ?? null)}
                    >
                      Examiner
                    </Button>
                  </span>
                ) : null}
                {aConfirmer > 0 ? (
                  <span className="flex items-center gap-2">
                    {aConfirmer} commandes saisies attendent l'import.
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void agir(
                          () => confronterFn({ data: { exercice: exercice as number } }),
                          "Comparaison avec l'import terminée.",
                          "Comparaison impossible.",
                        )
                      }
                    >
                      Comparer avec l'import
                    </Button>
                  </span>
                ) : null}
              </div>
            ) : null}

            {toutes.length === 0 ? (
              <EtatVide
                titre={`Aucune opération pour ${exercice}`}
                texte="Les opérations viennent de la programmation PSP ou du fichier de suivi annuel."
                action={
                  <>
                    <Button asChild>
                      <Link to={ROUTES.importSuivi}>Importer le suivi annuel</Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link to={ROUTES.preparation}>Ouvrir la préparation PSP</Link>
                    </Button>
                  </>
                }
              />
            ) : vue === "tableau" ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Segments
                    label="État"
                    valeur={recherche.etat ?? "toutes"}
                    surChange={(v) => surRecherche({ etat: v === "toutes" ? undefined : v })}
                    options={[
                      { valeur: "toutes" as const, label: "Toutes", compte: filtrees.length },
                      ...GROUPES_KANBAN.map((g) => ({
                        valeur: g.code,
                        label: g.label,
                        compte: parGroupe.get(g.code)?.length ?? 0,
                      })),
                    ]}
                  />
                  <div className="ml-auto flex items-center gap-2">
                    {selection ? (
                      <>
                        <Button
                          size="sm"
                          disabled={selection.size === 0}
                          onClick={() => setDevisGroupes(true)}
                        >
                          Demander {selection.size} devis
                        </Button>
                        {exercice && exercice >= PREMIERE_ANNEE_REPORT && exercice <= enCours ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={aReporter.length === 0}
                            title="Les lignes non commandées passent sur l'année suivante, en Hors Prog."
                            onClick={() => setConfirmerReport(true)}
                          >
                            Reporter {aReporter.length} sur {exercice + 1}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="ghost" onClick={() => setSelection(null)}>
                          Annuler
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setSelection(new Set())}>
                        Sélectionner plusieurs lignes
                      </Button>
                    )}
                  </div>
                </div>
                {affichees.length === 0 ? (
                  <AucunResultat
                    surEffacer={() => {
                      setQ("");
                      surRecherche({ q: undefined, cc: undefined, etat: undefined });
                    }}
                  />
                ) : (
                  <TableauOperations
                    lignes={affichees}
                    actions={actions}
                    selection={selection}
                    surSelection={setSelection}
                    etiquettesParTranche={etiquettesParTranche}
                  />
                )}
              </>
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <div className="grid auto-cols-[minmax(270px,1fr)] grid-flow-col gap-3">
                  {GROUPES_KANBAN.map((g) => {
                    const liste = trierLignes(parGroupe.get(g.code) ?? [], tri);
                    return (
                      <section
                        key={g.code}
                        aria-label={g.label}
                        className="flex max-h-[calc(100dvh-9rem)] flex-col rounded-xl bg-muted"
                      >
                        <h2 className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold">
                          <span className={cn("size-2 rounded-full", g.dot)} aria-hidden />
                          {g.label}
                          <span className="tabnum ml-auto font-normal text-muted-foreground">
                            {liste.length}
                          </span>
                        </h2>
                        <Colonne lignes={liste} actions={actions} />
                      </section>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {etape?.kind === "op" && exercice ? (
        <EtapeSuivanteDialog
          ligne={etape}
          exercice={exercice}
          onClose={() => setEtape(null)}
          surOuvrirFiche={() => surRecherche({ op: etape.key })}
          surChangement={rafraichir}
        />
      ) : null}
      <PlanifierDialog
        ligne={planifiee}
        pastille={planifiee ? pastilles.get(planifiee.key) : undefined}
        onFermer={() => setPlanifiee(null)}
      />
      {declaree && exercice ? (
        <DeclarerTermineeDialog
          cible={declaree}
          exercice={exercice}
          cloture={clotureParCle.get(cleLigne(declaree)) ?? null}
          onClose={() => setDeclaree(null)}
          onSaved={rafraichir}
        />
      ) : null}
      {ficheOp ? (
        <SuiviOperationFiche
          operation={ficheOp}
          onClose={() => surRecherche({ op: undefined })}
          onRefresh={rafraichir}
        />
      ) : null}
      {demande && exercice ? (
        <NouvelleDemandeDialog
          exercice={exercice}
          onClose={() => setDemande(false)}
          surCreee={rafraichir}
        />
      ) : null}
      <AlertDialog open={confirmerReport} onOpenChange={setConfirmerReport}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Reporter {aReporter.length} ligne(s) sur {(exercice ?? 0) + 1} ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Elles seront suivies en {(exercice ?? 0) + 1} en « Hors Prog », avec la mention «
              Report {exercice} » et leurs devis. Les lignes commandées ne sont pas concernées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const ids = aReporter.map((l) => l.key);
                setSelection(null);
                void agir(
                  () => reporterFn({ data: { ids, annee: exercice as number } }),
                  `${ids.length} ligne(s) reportée(s) sur ${(exercice ?? 0) + 1}.`,
                  "Report impossible.",
                );
              }}
            >
              Reporter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {saisie != null ? (
        <SaisirDevisDialog
          operations={candidates}
          operationInitiale={saisie}
          onFermer={() => setSaisie(null)}
          onEnregistre={rafraichir}
        />
      ) : null}
      <DevisGroupesParLotDialog
        lignes={lignesDevis}
        ouvert={devisGroupes}
        onFermer={() => {
          setDevisGroupes(false);
          setSelection(null);
        }}
        onEnvoye={rafraichir}
      />
    </div>
  );
}

const PAGE_COLONNE = 40;

/** Colonne du Kanban : cartes ajoutées à la demande, pour rester fluide. */
function Colonne({ lignes, actions }: { lignes: LigneOperation[]; actions: ActionsLigne }) {
  const [limite, setLimite] = useState(PAGE_COLONNE);
  return (
    <div className="min-h-24 flex-1 space-y-2 overflow-y-auto px-2 pb-2">
      {lignes.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-muted-foreground">Aucune opération ici.</p>
      ) : null}
      {lignes.slice(0, limite).map((l) => (
        <CarteOperation key={l.key} ligne={l} actions={actions} />
      ))}
      {lignes.length > limite ? (
        <Button
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={() => setLimite((n) => n + PAGE_COLONNE)}
        >
          Afficher la suite ({lignes.length - limite})
        </Button>
      ) : null}
    </div>
  );
}

function AucunResultat({ surEffacer }: { surEffacer: () => void }) {
  return (
    <EtatVide
      icone={Search}
      titre="Aucune opération ne correspond à ces filtres"
      action={
        <Button variant="outline" onClick={surEffacer}>
          Effacer les filtres
        </Button>
      }
    />
  );
}
