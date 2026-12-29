/**
 * Reports des années passées : lignes programmées avant la période officielle et
 * opérations de l'exercice précédent à arbitrer. Les fichiers, l'historique et les
 * commandes ne sont lus qu'à l'ouverture de cette vue.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import PspRevueAnciennes from "@/components/preparation-psp/PspRevueAnciennes";
import PspRevueReports from "@/components/preparation-psp/PspRevueReports";
import { getPspFichiers2026 } from "@/lib/psp/prep.data.functions";
import {
  cleModification,
  detecterModificationsLigne,
  extraireConfirmationsHistorique,
  ligneSuiviDepuisRaw,
  type CategorieSuivi,
  type LigneArbitrage,
  type LigneProgrammee,
  type LigneSuivi,
  type ModificationSuivi,
} from "@/lib/psp/prep.suivi";
import { getPspRevueAnciennes } from "@/lib/psp/prep.supabase.functions";
import { getTravauxDashboard } from "@/lib/travaux/dashboard.functions";

export default function PspRevue({
  anneeReference,
  decisions,
  onReporter,
  onAnnuler,
  onConserver,
  onReevaluer,
}: {
  anneeReference: number;
  decisions: ReadonlyMap<string, string>;
  onReporter: (ligne: LigneArbitrage, anneeCible: number) => void;
  onAnnuler: (ligne: LigneArbitrage) => void;
  onConserver: (ligne: LigneArbitrage) => void;
  onReevaluer: (ligne: LigneArbitrage) => void;
}) {
  const fetchFichiers = useServerFn(getPspFichiers2026);
  const fichiers = useQuery({
    queryKey: ["psp-fichiers-2026"],
    queryFn: () => fetchFichiers(),
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });
  const fetchAnciennes = useServerFn(getPspRevueAnciennes);
  const anciennes = useQuery({
    queryKey: ["psp-revue-anciennes", anneeReference],
    queryFn: () => fetchAnciennes({ data: { anneeReference } }),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const { data: dash } = useQuery({
    queryKey: ["psp-suivi-historique"],
    queryFn: () => fetchDashboard(),
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

  const suivi = useMemo<LigneSuivi[]>(() => {
    if (!fichiers.data?.disponible) return [];
    return [...fichiers.data.suivi.commandes, ...fichiers.data.suivi.erreurs].map((l) =>
      ligneSuiviDepuisRaw(l as unknown as Record<string, unknown>),
    );
  }, [fichiers.data]);

  const programmees = useMemo<LigneProgrammee[]>(() => {
    if (!fichiers.data?.disponible) return [];
    return fichiers.data.programmation.lignes
      .filter((l) => (l.programme["2026"] ?? 0) > 0)
      .map((l) => ({
        tranche: l.tranche,
        categorie: (l.categorie ?? "GT") as CategorieSuivi,
        nature_travaux: l.nature_travaux,
        montant: l.programme["2026"] ?? 0,
        annee: 2026,
        ligne_budget: l.ligne_budget,
      }));
  }, [fichiers.data]);

  const historique = useMemo(
    () =>
      (dash?.historique ?? [])
        .filter((h) => h.operation === "conflit")
        .map((h) => ({
          avant: h.avant as Record<string, unknown> | null,
          apres: h.apres as Record<string, unknown> | null,
          resolu: h.resolu,
          ligne: h.commande_id ?? "?",
        })),
    [dash],
  );
  const modifications = useMemo<ModificationSuivi[]>(
    () =>
      historique.flatMap((h) => {
        const avant = h.avant ?? {};
        const apres = h.apres ?? {};
        const ligne = String(avant["tranche_code"] ?? apres["tranche_code"] ?? "?");
        return detecterModificationsLigne(avant, apres, ligne).map((m) => ({
          ...m,
          date: null,
          source: "import suivi annuel",
        }));
      }),
    [historique],
  );
  const [locales, setLocales] = useState<Set<string>>(new Set());
  const confirmees = useMemo(() => {
    const set = extraireConfirmationsHistorique(historique);
    locales.forEach((cle) => set.add(cle));
    return set;
  }, [historique, locales]);

  if (fichiers.isPending || anciennes.isPending)
    return <EtatChargement libelle="Lecture des années passées…" />;

  return (
    <div className="space-y-4">
      {anciennes.isError ? (
        <EtatErreur erreur={anciennes.error} surReessayer={() => void anciennes.refetch()} />
      ) : (
        <PspRevueAnciennes entrees={anciennes.data ?? []} anneeReference={anneeReference} />
      )}
      {fichiers.isError ? (
        <EtatErreur erreur={fichiers.error} surReessayer={() => void fichiers.refetch()} />
      ) : programmees.length === 0 ? (
        <EtatVide
          titre="Aucune programmation 2026 à comparer"
          texte="Les fichiers de programmation et de suivi 2026 ne sont pas disponibles sur le serveur."
        />
      ) : (
        <PspRevueReports
          programmees={programmees}
          suivi={suivi}
          exercice={anneeReference}
          sourceFichiers
          modifications={modifications}
          confirmees={confirmees}
          decisions={decisions}
          onReporter={onReporter}
          onAnnuler={onAnnuler}
          onConserver={onConserver}
          onReevaluer={onReevaluer}
          onConfirmerModification={(m) => {
            setLocales((prev) => new Set(prev).add(cleModification(m)));
            toast.success("Modification confirmée pour cette session.");
          }}
        />
      )}
    </div>
  );
}
