import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CalendarRange, Plus } from "lucide-react";
import { toast } from "sonner";

import PspGroupingSelector, {
  type ModeAffichage,
} from "@/components/preparation-psp/PspGroupingSelector";
import ImportProgrammationDialog from "@/components/preparation-psp/ImportProgrammationDialog";
import PspHeader from "@/components/preparation-psp/PspHeader";
import PspKpi from "@/components/preparation-psp/PspKpi";
import PspOperationDetail from "@/components/preparation-psp/PspOperationDetail";
import { ParametresDialog, type OngletParametres } from "@/components/ParametresDialog";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { LARGEUR_PAGE } from "@/components/PageHeader";
import type { DevisEdit } from "@/components/preparation-psp/PspDevisPanel";
import PspRevue from "@/components/preparation-psp/PspRevue";
import PspTable from "@/components/preparation-psp/PspTable";
import { useEtiquettesTranches } from "@/lib/tranches/etiquettes.hooks";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { messageErreur } from "@/lib/erreurs";
import { chargerXlsx } from "@/lib/xlsx";
import {
  construireDonneesExportXlsx,
  FILTRES_VIDES,
  PSP_ANNEES,
  construirePerimetresDepuisSaisie,
  construireProgrammeDepuisSaisie,
  ajouterOperationListe,
  fusionnerProgramme,
  modifierOperationListe,
  programmerAnnee,
  supprimerOperationListe,
  totalOperation,
  type FiltresDetail,
  type PspAnnee,
  type PspCategorie,
  type PspOperation,
  type SaisieOperation,
} from "@/lib/psp/prep";
import {
  construireReferencePatrimoine,
  enrichirOperationsAvecReference,
  parseEsquisse2027Workbook,
  parseProgrammationWorkbook,
  type ReferencePatrimoine,
} from "@/lib/psp/prep.data";
import { planifierImportProgrammation, type PlanImport } from "@/lib/psp/import.programmation";
import { getPspReferencePatrimoine } from "@/lib/psp/prep.data.functions";
import type { LigneArbitrage } from "@/lib/psp/prep.suivi";
import {
  createPspDevis,
  createPspLigne,
  createPspProgrammation,
  deletePspDevis,
  deletePspLigne,
  figerAnneePsp,
  getPspBrouillon,
  importerProgrammationPsp,
  updatePspDevis,
  updatePspOperationComplete,
  type PspLignePersist,
  type PspPerimetrePersist,
} from "@/lib/psp/prep.supabase.functions";
import {
  analyserCompletudeExport,
  type EnveloppeMap,
  libelleAdressePerimetre,
  type LigneIncompleteExport,
  type LotInfo,
  type PerimetreLigne,
  extraireCodeCorpsEtat,
  categorieDepuisCorpsEtat,
} from "@/lib/psp/prep.v7";

export const Route = createFileRoute("/preparation-psp")({
  head: () => ({
    meta: [
      { title: "Préparation PSP · Patrimoine S11" },
      {
        name: "description",
        content:
          "Préparer la programmation pluriannuelle des travaux : opérations, montants par année, devis et enveloppes.",
      },
    ],
  }),
  component: PreparationPspPage,
});

function PreparationPspPage() {
  const [mode, setMode] = useState<ModeAffichage>("detail");
  const [filters, setFilters] = useState<FiltresDetail>(FILTRES_VIDES);
  const [selectedOpId, setSelectedOpId] = useState<string | null>(null);
  /** V7.5 §10 — focus sur la section Devis à l'ouverture de la fiche. */
  const [focusDevisId, setFocusDevisId] = useState<string | null>(null);
  /** Ligne de saisie affichée en tête du tableau. */
  const [ajoutOuvert, setAjoutOuvert] = useState(false);

  // ── V7.1 : filtre annuel cumulatif (répartition cliquable), enveloppes ──
  const [anneesFiltre, setAnneesFiltre] = useState<PspAnnee[]>([]);
  const [enveloppes, setEnveloppes] = useState<EnveloppeMap>({});
  /** V7.7 §7 — UN SEUL dialogue « Paramètres PSP » (CC / corps d'état / enveloppes). */
  const [settingsOuvert, setSettingsOuvert] = useState(false);
  const [settingsOnglet, setSettingsOnglet] = useState<OngletParametres>("charges");
  /** V7.6 §2 — lignes incomplètes détectées avant export (null = aucun contrôle affiché). */
  const [exportIncompletes, setExportIncompletes] = useState<LigneIncompleteExport[] | null>(null);
  const [perimetresParLigne, setPerimetresParLigne] = useState<Map<string, PerimetreLigne[]>>(
    new Map(),
  );
  const [historiqueParLigne, setHistoriqueParLigne] = useState<
    Map<string, Array<Record<string, unknown>>>
  >(new Map());
  const [lotsParId, setLotsParId] = useState<Map<string, LotInfo>>(new Map());

  // V8.18 — étiquettes des tranches (badges sous le TR des lignes).
  const etiquettes = useEtiquettesTranches();
  const etiquettesParTranche = etiquettes.etiquettesParTranche;

  // Source des opérations : brouillon Supabase (source de vérité — V7.10 §2).
  // Aucun mock au chargement : l'état initial est VIDE, le brouillon remplit la table.
  /** Fichier affiché sans être enregistré (null = programmation du site). */
  const [fichierAffiche, setFichierAffiche] = useState<string | null>(null);
  const [operations, setOperations] = useState<PspOperation[]>([]);
  const [reference, setReference] = useState<ReferencePatrimoine | null>(null);

  // ── Persistance Supabase V6.2 : brouillon actif (jamais créé automatiquement) ──
  const [programmation, setProgrammation] = useState<{
    id: string;
    statut: string;
    version: number;
    annee_debut?: number;
  } | null>(null);
  const queryClient = useQueryClient();
  const fetchBrouillon = useServerFn(getPspBrouillon);
  const {
    data: brouillon,
    isPending: brouillonChargement,
    error: brouillonErreur,
    refetch: relireBrouillon,
  } = useQuery({
    queryKey: ["psp-brouillon-supabase"],
    queryFn: () => fetchBrouillon(),
    staleTime: 1000 * 30,
    retry: 1,
  });
  const figee = programmation?.statut === "figee";
  const aucuneProgrammation = !!brouillon && !brouillon.programmation && !brouillonChargement;

  // Au chargement : la source de vérité est le brouillon Supabase (lignes réelles).
  // Aucun brouillon → état vide explicite (pas de mock silencieux, V6.2).
  useEffect(() => {
    if (!brouillon || fichierAffiche) return;
    if (!brouillon.programmation) {
      setProgrammation(null);
      setOperations([]);
      return;
    }
    setProgrammation({
      id: brouillon.programmation.id,
      statut: brouillon.programmation.statut,
      version: brouillon.programmation.version,
      annee_debut: brouillon.programmation.annee_debut,
    });
    const env: EnveloppeMap = {};
    for (const e of brouillon.enveloppes ?? []) {
      env[`${e.annee}|${e.categorie}`] = e.montant;
    }
    setEnveloppes(env);
    const devisParLigne = new Map<string, Array<Record<string, unknown>>>();
    for (const d of brouillon.devis ?? []) {
      const id = String(d["psp_ligne_id"] ?? "");
      if (!id) continue;
      devisParLigne.set(id, [...(devisParLigne.get(id) ?? []), d]);
    }
    // Périmètres par ligne (affichage de l'adresse réelle dans le tableau).
    const perimetres = new Map<string, PerimetreLigne[]>();
    for (const p of brouillon.perimetres ?? []) {
      const cle = p.psp_ligne_id;
      if (!cle) continue;
      perimetres.set(cle, [
        ...(perimetres.get(cle) ?? []),
        { niveau: p.niveau, rue: p.rue, numero: p.numero, lot_id: p.lot_id },
      ]);
    }
    setPerimetresParLigne(perimetres);
    // Historique des lignes (V7.3) — pour la fiche opération.
    const hist = new Map<string, Array<Record<string, unknown>>>();
    for (const h of brouillon.historique ?? []) {
      const cle = String(h["ligne_id"] ?? "");
      if (!cle) continue;
      hist.set(cle, [...(hist.get(cle) ?? []), h]);
    }
    setHistoriqueParLigne(hist);
    const ops: PspOperation[] = (brouillon.lignes ?? []).map((l: PspLignePersist) => ({
      id: l.id,
      annee: 2027 as PspAnnee,
      tranche: l.tranche_code,
      charge_clientele: "",
      charge_operation: "",
      categorie: (l.categorie as PspCategorie) ?? "GT",
      corps_etat_code: l.corps_etat_code ?? "",
      corps_etat: l.corps_etat ?? "",
      adresse: "",
      ville: "",
      sous_secteur: null,
      nature_travaux: l.nature_travaux ?? "",
      budget: PSP_ANNEES.reduce((s, a) => s + (l.programme?.[String(a)] ?? 0), 0),
      programme: l.programme ?? {},
      remarques: l.remarques,
      ligne_budget: l.ligne_budget ?? null,
      devis: (devisParLigne.get(l.id) ?? []).map((d) => ({
        id: String(d["id"] ?? ""),
        fournisseur_id: (d["fournisseur_id"] as string | null) ?? null,
        entreprise: String(d["entreprise"] ?? ""),
        date_demande: (d["created_at"] as string | null) ?? null,
        montant: Number(d["montant"] ?? 0) || null,
        date_devis: (d["date_devis"] as string | null) ?? null,
        statut: String(d["statut"] ?? ""),
        remarque: (d["commentaire"] as string | null) ?? null,
        commentaire: (d["commentaire"] as string | null) ?? null,
        document_reference: (d["document_reference"] as string | null) ?? null,
      })),
      reportee: l.origine === "report",
      statut: l.statut,
      priorite: l.priorite,
      ancienne_annee: null,
      ancien_montant: null,
    }));
    // Enrichissement patrimoine réel (tranches/lots/commandes) — jamais copié en base.
    setOperations(reference ? enrichirOperationsAvecReference(ops, reference) : ops);
  }, [brouillon, reference, fichierAffiche]);

  // Référence réelle PAT S11 (lecture seule, ~3 requêtes, aucune écriture).
  const fetchReference = useServerFn(getPspReferencePatrimoine);
  const { data: refBrute, isError: refErreur } = useQuery({
    queryKey: ["psp-reference-patrimoine"],
    queryFn: () => fetchReference(),
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

  // Enrichit une seule fois la base d'opérations avec la référence réelle
  // (CC / adresse / ville / sous-secteur alignés sur les vraies données).
  useEffect(() => {
    if (!refBrute) return;
    const ref = construireReferencePatrimoine(
      refBrute.tranches,
      refBrute.lots,
      refBrute.commandes,
      refBrute.chargesClientele,
    );
    setReference(ref);
    // Index id → lot pour le libellé de périmètre (affichage — jamais copié).
    const lots: Map<string, LotInfo> = new Map();
    for (const l of refBrute.lots) {
      if (!l.id) continue;
      lots.set(l.id, {
        code_patrimoine: l.code_patrimoine ?? null,
        adresse: l.adresse,
        ville: l.ville,
      });
    }
    setLotsParId(lots);
    setOperations((prev) => enrichirOperationsAvecReference(prev, ref));
  }, [refBrute]);

  /** Décisions locales de la revue des reports (brouillon courant uniquement). */
  const [decisions, setDecisions] = useState<Map<string, string>>(new Map());

  const handleReporter = async (ligne: LigneArbitrage, anneeCible: number) => {
    if (figee || !programmation?.id) {
      toast.error(
        figee
          ? "Programmation figée : report impossible."
          : "La programmation n'est pas encore chargée.",
      );
      return;
    }
    const remarques = `Report de ${ligne.annee_initiale} (programmation ${ligne.annee_initiale} non engagée)`;
    // V8.9 — REPORT ADDITIF : si une ligne du brouillon porte déjà la même
    // opération (TR + C + nature normalisée), on AJOUTE l'année cible à son
    // programme existant (les autres années sont préservées) — jamais un doublon.
    // Sinon, on crée la ligne cible origine='report' (comportement historique).
    const norm = (v: string | null | undefined): string =>
      (v ?? "").toUpperCase().replace(/\s+/g, " ").trim();
    const candidat = operations.find(
      (o) =>
        o.tranche === ligne.tranche &&
        o.categorie === ligne.categorie &&
        norm(o.nature_travaux) === norm(ligne.nature_travaux),
    );

    if (candidat) {
      const { programme, change } = programmerAnnee(
        candidat.programme,
        anneeCible,
        ligne.montant_programme,
      );
      if (!change) {
        toast.info(`L'opération est déjà programmée en ${anneeCible} (aucun changement).`);
        return;
      }
      setOperations((prev) =>
        prev.map((o) =>
          o.id === candidat.id
            ? { ...o, programme, budget: totalOperation({ ...o, programme }) }
            : o,
        ),
      );
      setDecisions((prev) =>
        new Map(prev).set(`${ligne.tranche}|${ligne.categorie}`, `Report ${anneeCible}`),
      );
      try {
        await updateCompleteFn({
          data: {
            id: candidat.id,
            trancheCode: candidat.tranche,
            categorie: candidat.categorie,
            corpsEtatCode: candidat.corps_etat_code || null,
            corpsEtat: candidat.corps_etat || null,
            natureTravaux: candidat.nature_travaux || null,
            programme,
            remarques: candidat.remarques ?? null,
            statut: candidat.statut ?? null,
            priorite: candidat.priorite ?? null,
            perimetres: (perimetresParLigne.get(candidat.id) ?? []).map((p) => ({
              niveau: p.niveau,
              rue: p.rue,
              numero: p.numero,
              lotId: p.lot_id,
            })),
          },
        });
        toast.success(`Opération reprogrammée en ${anneeCible}.`);
      } catch (e) {
        toast.error(`Report non enregistré : ${messageErreur(e).texte}`);
        setOperations(operations); // la base a refusé : on réaffiche l'état d'avant
      }
      return;
    }

    const saisie: SaisieOperation = {
      tranche: ligne.tranche,
      categorie: ligne.categorie,
      charge_clientele: reference?.tranches.get(ligne.tranche)?.charge_clientele ?? "",
      charge_operation: "",
      corps_etat: "",
      adresse: reference?.tranches.get(ligne.tranche)?.adresse_reference ?? "",
      ville: reference?.tranches.get(ligne.tranche)?.ville ?? "",
      nature_travaux: ligne.nature_travaux,
      annee: anneeCible as PspAnnee,
      programme: PSP_ANNEES.map((a) => (a === anneeCible ? ligne.montant_programme : 0)),
      remarques,
    };
    const id = `report-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    setOperations((prev) => {
      const liste = ajouterOperationListe(prev, saisie, id);
      const op = liste[liste.length - 1];
      if (op) {
        op.reportee = true;
        op.ancienne_annee = ligne.annee_initiale;
        op.ancien_montant = ligne.montant_programme;
      }
      return liste;
    });
    setDecisions((prev) =>
      new Map(prev).set(`${ligne.tranche}|${ligne.categorie}`, `Report ${anneeCible}`),
    );
    // Persistance : la ligne cible est créée dans le brouillon (origine='report').
    const programme: Record<string, number> = {};
    PSP_ANNEES.forEach((a) => {
      programme[String(a)] = a === anneeCible ? ligne.montant_programme : 0;
    });
    try {
      const creee = await createLigneFn({
        data: {
          programmationId: programmation.id,
          trancheCode: ligne.tranche,
          categorie: ligne.categorie,
          corpsEtatCode: null,
          corpsEtat: null,
          natureTravaux: ligne.nature_travaux || null,
          programme,
          ligneBudget: null,
          remarques: saisie.remarques ?? null,
          origine: "report",
        },
      });
      setOperations((prev) => prev.map((o) => (o.id === id ? { ...o, id: creee.id } : o)));
      toast.success(`Opération reportée en ${anneeCible}.`);
    } catch (e) {
      setOperations((prev) => supprimerOperationListe(prev, id));
      toast.error(`Report non enregistré : ${messageErreur(e).texte}`);
    }
  };

  const handleAnnuler = (ligne: LigneArbitrage) => {
    setDecisions((prev) => new Map(prev).set(`${ligne.tranche}|${ligne.categorie}`, "Annulée"));
    toast.info("Opération marquée annulée, pour cette session seulement.");
  };

  const handleConserver = (ligne: LigneArbitrage) => {
    setDecisions((prev) => new Map(prev).set(`${ligne.tranche}|${ligne.categorie}`, "Conservée"));
    toast.info("Opération conservée, pour cette session seulement.");
  };

  const handleReevaluer = (ligne: LigneArbitrage) => {
    setDecisions((prev) => new Map(prev).set(`${ligne.tranche}|${ligne.categorie}`, "À réévaluer"));
    toast.info("Opération à réévaluer, pour cette session seulement.");
  };

  const selectedOp = useMemo(
    () => operations.find((o) => o.id === selectedOpId) ?? null,
    [operations, selectedOpId],
  );

  // ── V7 : filtre annuel CUMULATIF (visuel uniquement — ne modifie jamais la
  // programmation ni la base). Opération visible si une année sélectionnée est programmée.
  const operationsFiltrees = useMemo(() => {
    if (anneesFiltre.length === 0) return operations;
    const set = new Set(anneesFiltre.map(String));
    return operations.filter((o) =>
      PSP_ANNEES.some((a) => set.has(String(a)) && (o.programme?.[String(a)] ?? 0) > 0),
    );
  }, [operations, anneesFiltre]);

  const toggleAnnee = (a: PspAnnee) => {
    setAnneesFiltre((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const exporter = () => {
    const enrichies = operationsAvecAdresseExport();
    // V7.6 §2 — contrôle de complétude AVANT export : les lignes incomplètes
    // bloquent l'export officiel par défaut (brouillon permissif, export strict).
    const incompletes = analyserCompletudeExport(enrichies);
    if (incompletes.length > 0) {
      setExportIncompletes(incompletes);
      return;
    }
    void telechargerXlsx(enrichies);
    toast.success("Export Excel généré.");
  };

  /** V7.3 §21 + V7.7 §2 — opérations avec adresse = périmètre réellement sélectionné. */
  const operationsAvecAdresseExport = (): PspOperation[] =>
    operations.map((o) => {
      const libelle = libelleAdressePerimetre(perimetresParLigne.get(o.id) ?? [], lotsParId, {
        adresse: o.adresse,
        ville: o.ville,
      });
      return libelle && libelle !== "—" ? { ...o, adresse: libelle } : o;
    });

  /** V7.7 §1 + V7.8 §9 — export VRAI fichier Excel .xlsx (13 colonnes exactes). */
  const telechargerXlsx = async (ops: PspOperation[]) => {
    const XLSX = await chargerXlsx();
    const donnees = construireDonneesExportXlsx(ops, {
      // V7.8 §9 — Arl/sect = IDENTIFIANT PERSONNEL du référentiel CC
      // (tranches.sous_secteur → psp_charges_clientele.identifiant_personnel).
      // Jamais le nom du CC, jamais le sous-secteur, jamais inventé.
      secteurDeTranche: (tranche) =>
        reference?.tranches.get(tranche)?.identifiant_personnel ?? null,
    });
    const feuille = XLSX.utils.aoa_to_sheet([donnees.entetes, ...donnees.lignes]);
    feuille["!cols"] = donnees.entetes.map((e) =>
      e === "NATURE TRAVAUX" || e === "ADRESSE"
        ? { wch: 40 }
        : e === "CORPS D'ETAT"
          ? { wch: 28 }
          : { wch: 12 },
    );
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, feuille, "Programmation PSP");
    XLSX.writeFile(classeur, "programmation-psp-2027-2031.xlsx");
  };

  const exporterMalgreTout = () => {
    const enrichies = operationsAvecAdresseExport();
    setExportIncompletes(null);
    void telechargerXlsx(enrichies);
    toast.info("Export généré malgré les lignes incomplètes.");
  };

  const ouvrirModification = (op: PspOperation) => {
    if (figee) {
      toast.error("Programmation figée : modification impossible.");
      return;
    }
    // V7.5 §10 — le stylo ouvre la FICHE UNIQUE d'édition (formulaire + devis + historique).
    setFocusDevisId(null);
    setSelectedOpId(op.id);
  };

  /** V7.5 §10 — clic « Devis » : ouvre la même fiche sur la section Devis. */
  const ouvrirDevis = (op: PspOperation) => {
    setSelectedOpId(op.id);
    setFocusDevisId(op.id);
  };

  const createLigneFn = useServerFn(createPspLigne);
  const deleteLigneFn = useServerFn(deletePspLigne);
  const createProgFn = useServerFn(createPspProgrammation);
  const updateCompleteFn = useServerFn(updatePspOperationComplete);
  const createDevisFn = useServerFn(createPspDevis);
  const updateDevisFn = useServerFn(updatePspDevis);
  const deleteDevisFn = useServerFn(deletePspDevis);

  /** Crée la préparation 2027-2031 (officielle, brouillon, v1) puis recharge. */
  const handleCreerPreparation = async () => {
    try {
      await createProgFn();
      await queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
      toast.success("Préparation PSP 2027-2031 créée.");
    } catch (e) {
      toast.error(`Création impossible : ${messageErreur(e).texte}`);
    }
  };

  const majDevisOperation = (id: string, devis: PspOperation["devis"]) => {
    setOperations((prev) => prev.map((o) => (o.id === id ? { ...o, devis } : o)));
  };

  const handleDevisAdd = async (ligneId: string, d: DevisEdit) => {
    if (figee || !programmation?.id) return;
    const devis = await createDevisFn({
      data: {
        pspLigneId: ligneId,
        fournisseurId: d.fournisseurId ?? null,
        entreprise: d.entreprise ?? "",
        dateDevis: d.dateDevis ?? null,
        montant: d.montant ?? null,
        statut: (d.statut ?? "recu") as "recu",
        commentaire: d.commentaire ?? null,
        documentReference: d.documentReference ?? null,
      },
    });
    const ligne = operations.find((o) => o.id === ligneId);
    const list = ligne?.devis ?? [];
    majDevisOperation(ligneId, [
      ...list,
      {
        id: String(devis["id"] ?? ""),
        fournisseur_id: (devis["fournisseur_id"] as string | null) ?? null,
        entreprise: String(devis["entreprise"] ?? ""),
        date_demande: (devis["created_at"] as string | null) ?? null,
        montant: (devis["montant"] as number | null) ?? null,
        date_devis: (devis["date_devis"] as string | null) ?? null,
        statut: String(devis["statut"] ?? ""),
        remarque: (devis["commentaire"] as string | null) ?? null,
        commentaire: (devis["commentaire"] as string | null) ?? null,
        document_reference: (devis["document_reference"] as string | null) ?? null,
      },
    ]);
    toast.success("Devis ajouté.");
  };

  const handleDevisUpdate = async (id: string, d: DevisEdit) => {
    if (figee) return;
    await updateDevisFn({
      data: {
        id,
        fournisseurId: d.fournisseurId ?? null,
        entreprise: d.entreprise,
        dateDevis: d.dateDevis,
        montant: d.montant,
        statut: (d.statut ?? undefined) as
          | "a_demander"
          | "demande_envoyee"
          | "recu"
          | "a_analyser"
          | "retenu"
          | "non_retenu"
          | "expire"
          | "annule"
          | undefined,
        commentaire: d.commentaire,
        documentReference: d.documentReference ?? null,
      },
    });
    setOperations((prev) =>
      prev.map((o) => ({
        ...o,
        devis: o.devis.map((dv) =>
          dv.id === id
            ? {
                ...dv,
                entreprise: d.entreprise ?? dv.entreprise,
                montant: d.montant ?? null,
                date_devis: d.dateDevis ?? dv.date_devis ?? null,
                statut: d.statut ?? dv.statut ?? "",
                commentaire: d.commentaire ?? dv.commentaire ?? null,
                remarque: d.commentaire ?? dv.remarque ?? null,
                document_reference: d.documentReference ?? dv.document_reference ?? null,
              }
            : dv,
        ),
      })),
    );
    toast.success("Devis modifié.");
  };

  const handleDevisDelete = async (id: string) => {
    if (figee) return;
    await deleteDevisFn({ data: { id } });
    setOperations((prev) =>
      prev.map((o) => ({ ...o, devis: o.devis.filter((dv) => dv.id !== id) })),
    );
    toast.success("Devis supprimé.");
  };

  /** Après une saisie directe : recharger le brouillon (lignes + périmètres). */
  const handleQuickSaved = () => {
    void queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
  };

  const handleModifier = async (saisie: SaisieOperation, cible: PspOperation | null) => {
    if (!cible) return;
    if (figee) {
      toast.error("Programmation figée : modification impossible.");
      return;
    }
    const programme = construireProgrammeDepuisSaisie(saisie.programme);
    const patch: {
      tranche: string;
      categorie: string;
      charge_clientele: string;
      charge_operation: string;
      corps_etat: string;
      adresse: string;
      ville: string;
      sous_secteur: string | null;
      nature_travaux: string;
      annee: number;
      programme: Record<string, number>;
      remarques: string | null;
      statut?: string;
      priorite?: string;
    } = {
      tranche: saisie.tranche,
      categorie: saisie.categorie,
      charge_clientele: saisie.charge_clientele,
      charge_operation: saisie.charge_operation,
      corps_etat: saisie.corps_etat,
      adresse: saisie.adresse,
      ville: saisie.ville,
      sous_secteur: reference?.tranches.get(saisie.tranche)?.sous_secteur ?? null,
      nature_travaux: saisie.nature_travaux,
      annee: saisie.annee,
      programme,
      remarques: saisie.remarques,
    };
    if (saisie.statut !== undefined) patch.statut = saisie.statut;
    if (saisie.priorite !== undefined) patch.priorite = saisie.priorite;
    setOperations((prev) =>
      modifierOperationListe(prev, cible.id, patch as Parameters<typeof modifierOperationListe>[2]),
    );
    try {
      const ligne = await updateCompleteFn({
        data: {
          id: cible.id,
          trancheCode: saisie.tranche,
          categorie: saisie.categorie,
          corpsEtatCode: extraireCodeCorpsEtat(saisie.corps_etat),
          corpsEtat: saisie.corps_etat || null,
          natureTravaux: saisie.nature_travaux || null,
          programme,
          remarques: saisie.remarques ?? null,
          statut: saisie.statut ?? null,
          priorite: saisie.priorite ?? null,
          perimetres: construirePerimetresDepuisSaisie(saisie.perimetres),
        },
      });
      setPerimetresParLigne((prev) => {
        const next = new Map(prev);
        next.set(cible.id, saisie.perimetres ?? []);
        return next;
      });
      setOperations((prev) =>
        prev.map((o) =>
          o.id === cible.id
            ? {
                ...o,
                tranche: ligne.tranche_code,
                categorie: (ligne.categorie as PspCategorie) ?? "GT",
                corps_etat_code: ligne.corps_etat_code ?? "",
                corps_etat: ligne.corps_etat ?? "",
                nature_travaux: ligne.nature_travaux ?? "",
                programme: ligne.programme ?? {},
                budget: PSP_ANNEES.reduce((s, a) => s + (ligne.programme?.[String(a)] ?? 0), 0),
                remarques: ligne.remarques,
                statut: ligne.statut,
                priorite: ligne.priorite,
              }
            : o,
        ),
      );
      toast.success("Opération modifiée.");
    } catch (e) {
      toast.error(`La modification n'a pas été enregistrée. ${messageErreur(e).texte}`);
      setOperations(operations); // la base a refusé : on réaffiche l'état d'avant
    }
  };

  const figerFn = useServerFn(figerAnneePsp);
  const handleFiger = async (annee: number, figer: boolean) => {
    if (!programmation?.id) return;
    try {
      await figerFn({ data: { programmationId: programmation.id, annee, figer } });
      await queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
      toast.success(figer ? `Année ${annee} figée.` : `Année ${annee} de nouveau modifiable.`);
    } catch (e) {
      toast.error(messageErreur(e).texte);
    }
  };

  const handleSupprimer = async (id: string) => {
    if (figee) {
      toast.error("Programmation figée : suppression impossible.");
      return;
    }
    // V7.5 §11 — la confirmation est portée par la fiche (AlertDialog). DELETE réel + SELECT vérifié.
    setOperations((prev) => supprimerOperationListe(prev, id));
    setSelectedOpId(null);
    try {
      await deleteLigneFn({ data: { id } });
      toast.success("Opération supprimée.");
    } catch (e) {
      toast.error(`Opération non supprimée. ${messageErreur(e).texte}`);
      setOperations(operations); // la base a refusé : on réaffiche l'état d'avant
    }
  };

  // V9 — import de la programmation : lecture → aperçu → enregistrement en base.
  const importerFn = useServerFn(importerProgrammationPsp);
  const [importEnCours, setImportEnCours] = useState<{
    fichier: string;
    buffer: ArrayBuffer;
    plan: PlanImport;
    erreurs: string[];
  } | null>(null);

  const handleChargerEsquisse = (fichier: File) => {
    fichier
      .arrayBuffer()
      .then(async (buf) => {
        const lu = await parseProgrammationWorkbook(buf, { nom: fichier.name });
        if (lu.lignes.length === 0) {
          toast.error(
            `Aucune opération lue dans « ${fichier.name} ».${lu.erreurs[0] ? ` ${lu.erreurs[0]}` : ""}`,
          );
          return;
        }
        const plan = planifierImportProgrammation({
          lignes: lu.lignes,
          existantes: operations.map((o) => ({
            tranche: o.tranche,
            corps_etat: o.corps_etat,
            nature_travaux: o.nature_travaux,
          })),
          tranchesConnues:
            reference && reference.tranches.size > 0 ? new Set(reference.tranches.keys()) : null,
          annees: PSP_ANNEES,
          categorieDepuisCorps: categorieDepuisCorpsEtat,
        });
        setImportEnCours({ fichier: fichier.name, buffer: buf, plan, erreurs: lu.erreurs });
      })
      .catch((e) => toast.error(`Lecture du fichier impossible : ${String(e)}`));
  };

  /** Ancien comportement : affiche le fichier dans le tableau, sans rien enregistrer. */
  const afficherEsquisseSansEnregistrer = async () => {
    if (!importEnCours) return;
    const resultat = await parseEsquisse2027Workbook(importEnCours.buffer, importEnCours.fichier);
    setOperations(enrichirOperationsAvecReference(resultat.operations, reference));
    setFichierAffiche(importEnCours.fichier);
    toast.success(`Fichier affiché : ${resultat.operations.length} opérations (non enregistrées).`);
    setImportEnCours(null);
  };

  const enregistrerImport = async () => {
    if (!importEnCours) return;
    if (figee) {
      toast.error("Programmation figée : import impossible.");
      return;
    }
    try {
      let programmationId = programmation?.id ?? null;
      if (!programmationId) {
        const creee = (await createProgFn()) as { id: string };
        programmationId = creee.id;
      }
      const lignes = importEnCours.plan.lignes
        .filter((l) => l.decision === "creer")
        .map((l) => ({
          tranche: l.tranche,
          categorie: l.categorie,
          corps_etat: l.corps_etat,
          nature_travaux: l.nature_travaux,
          ligne_budget: l.ligne_budget,
          remarques: l.remarques,
          programme: l.programme,
        }));
      const res = await importerFn({ data: { programmationId, lignes } });
      await queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
      setFichierAffiche(null);
      toast.success(
        `${res.crees} opération(s) enregistrée(s) dans la programmation.${
          res.ecartees.length > 0 ? ` ${res.ecartees.length} écartée(s) par le serveur.` : ""
        }`,
      );
      setImportEnCours(null);
    } catch (e) {
      toast.error(`Import impossible : ${messageErreur(e).texte}`);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-12 text-foreground">
      <PspHeader
        onAjouter={
          programmation && !figee && !fichierAffiche
            ? () => {
                if (mode === "reports") setMode("detail");
                setAjoutOuvert((o) => !o);
              }
            : undefined
        }
        onParametres={() => {
          setSettingsOnglet("charges");
          setSettingsOuvert(true);
        }}
        onExporter={exporter}
        onChargerEsquisse={handleChargerEsquisse}
        figee={figee}
      />
      <ImportProgrammationDialog
        fichier={importEnCours?.fichier ?? ""}
        plan={importEnCours?.plan ?? null}
        erreursLecture={importEnCours?.erreurs ?? []}
        ouvert={importEnCours !== null}
        onFermer={() => setImportEnCours(null)}
        onEnregistrer={enregistrerImport}
        onAfficherSeulement={afficherEsquisseSansEnregistrer}
      />

      <main className={`${LARGEUR_PAGE.large} space-y-4 pt-4`}>
        {brouillonErreur ? (
          <EtatErreur
            titre="La programmation n'a pas pu être chargée"
            erreur={brouillonErreur}
            surReessayer={() => void relireBrouillon()}
          />
        ) : brouillonChargement ? (
          <EtatChargement libelle="Chargement de la programmation…" lignes={8} />
        ) : aucuneProgrammation && !fichierAffiche ? (
          <EtatVide
            icone={CalendarRange}
            titre="Aucune programmation pour l'instant"
            texte="Créez la préparation 2027-2031 pour saisir vos opérations, ou importez un fichier Excel depuis le menu « Fichier »."
            action={
              <Button onClick={() => void handleCreerPreparation()}>
                <Plus className="size-4" />
                Créer la préparation 2027-2031
              </Button>
            }
          />
        ) : (
          <>
            {fichierAffiche ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2 text-sm">
                <p>
                  Vous regardez le fichier <strong>{fichierAffiche}</strong>, sans l'avoir
                  enregistré.
                </p>
                <Button size="sm" variant="outline" onClick={() => setFichierAffiche(null)}>
                  Revenir à la programmation
                </Button>
              </div>
            ) : null}
            {refErreur ? (
              <p className="text-sm text-warning-text">
                Les adresses et chargés de clientèle n'ont pas pu être chargés. Rechargez la page
                pour réessayer.
              </p>
            ) : null}
            <PspKpi
              operations={operations}
              anneesFiltre={anneesFiltre}
              onToggleAnnee={toggleAnnee}
              enveloppes={enveloppes}
              onOuvrirEnveloppes={() => {
                setSettingsOnglet("enveloppes");
                setSettingsOuvert(true);
              }}
              figee={figee}
              anneesFigees={brouillon?.programmation?.annees_figees ?? null}
              reference={brouillon?.programmation?.reference_figee ?? null}
              onFiger={(annee, figer) => void handleFiger(annee, figer)}
            />

            <PspGroupingSelector mode={mode} onChange={setMode} />

            {mode === "reports" ? (
              <PspRevue
                anneeReference={programmation?.annee_debut ?? 2027}
                decisions={decisions}
                onReporter={(l, a) => void handleReporter(l, a)}
                onAnnuler={handleAnnuler}
                onConserver={handleConserver}
                onReevaluer={handleReevaluer}
              />
            ) : (
              <PspTable
                mode={mode}
                ajoutOuvert={ajoutOuvert}
                operations={operationsFiltrees}
                filters={filters}
                onFiltersChange={setFilters}
                onOpenOperation={(op) => setSelectedOpId(op.id)}
                onModifier={ouvrirModification}
                onDevis={ouvrirDevis}
                onEditInline={(op, saisie) => void handleModifier(saisie, op)}
                onDelete={(id) => void handleSupprimer(id)}
                perimetresParLigne={perimetresParLigne}
                lotsParId={lotsParId}
                quickAdd={
                  programmation?.id && !fichierAffiche
                    ? {
                        programmationId: programmation.id,
                        reference,
                        onSaved: handleQuickSaved,
                      }
                    : null
                }
                figee={figee}
                reference={reference}
                etiquettesParTranche={etiquettesParTranche}
              />
            )}
          </>
        )}
      </main>

      <PspOperationDetail
        operation={selectedOp}
        perimetresLigne={perimetresParLigne.get(selectedOp?.id ?? "") ?? []}
        lotsParId={lotsParId}
        reference={reference}
        figee={figee}
        historique={historiqueParLigne.get(selectedOp?.id ?? "") ?? []}
        focusDevis={focusDevisId === selectedOp?.id}
        onClose={() => {
          setSelectedOpId(null);
          setFocusDevisId(null);
        }}
        onSave={(saisie) => void handleModifier(saisie, selectedOp)}
        onSupprimer={handleSupprimer}
        onDevisAdd={handleDevisAdd}
        onDevisUpdate={handleDevisUpdate}
        onDevisDelete={handleDevisDelete}
        onDemandeEnvoyee={async () => {
          await queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
        }}
      />

      <ParametresDialog
        open={settingsOuvert}
        onClose={() => setSettingsOuvert(false)}
        ongletInitial={settingsOnglet}
      />

      {/* V7.6 §2 — alerte export : lignes incomplètes (champs obligatoires manquants) */}
      <Dialog
        open={exportIncompletes !== null}
        onOpenChange={(o) => !o && setExportIncompletes(null)}
      >
        <DialogContent className="w-[min(92vw,620px)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-destructive" />
              Des lignes sont incomplètes
            </DialogTitle>
            <DialogDescription>
              L'export destiné à la direction demande ces champs. Complétez les lignes, ou exportez
              tel quel.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[45vh] overflow-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-20 text-xs font-semibold">TR</TableHead>
                  <TableHead className="text-xs font-semibold">Champs manquants</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(exportIncompletes ?? []).map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-mono text-xs font-semibold">{l.tranche}</TableCell>
                    <TableCell className="text-xs">{l.manquants.join(", ")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setExportIncompletes(null)}>
              Compléter les lignes
            </Button>
            <Button size="sm" onClick={exporterMalgreTout}>
              Exporter tel quel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
