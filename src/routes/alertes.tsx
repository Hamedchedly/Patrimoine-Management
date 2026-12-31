/** Alertes : incohérences et choix à faire, avec un commentaire libre à appliquer ensuite. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { exerciceCourant } from "@/lib/dates";
import { messageErreur } from "@/lib/erreurs";
import { etatFacture } from "@/lib/factures";
import { getFactures } from "@/lib/factures/functions";
import {
  calculerAlertes,
  TYPES_ALERTE,
  type Alerte,
  type TypeAlerte,
} from "@/lib/pilotage/alertes";
import {
  getCommandesHorsSuivi,
  getReponsesAlertes,
  repondreAlerte,
  type ReponseAlerte,
} from "@/lib/pilotage/alertes.functions";
import { lignesAnalyse } from "@/lib/pilotage/analyse";
import { getTravauxDashboard, type TravauxDashboardData } from "@/lib/travaux/dashboard.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/alertes")({
  head: () => ({ meta: [{ title: "Alertes · Patrimoine S11" }] }),
  component: AlertesPage,
});

const CLE_REPONSES = ["alertes-reponses"] as const;
type Envoi = { cle: string; titre: string; choix: string | null; commentaire: string | null };

function AlertesPage() {
  const queryClient = useQueryClient();
  const fetchDashboard = useServerFn(getTravauxDashboard);
  const budget = useQuery<TravauxDashboardData>({
    queryKey: ["travaux-dashboard"],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
  });
  const fetchFactures = useServerFn(getFactures);
  const factures = useQuery({ queryKey: ["factures"], queryFn: () => fetchFactures(), retry: 1 });
  const fetchHorsSuivi = useServerFn(getCommandesHorsSuivi);
  const horsSuivi = useQuery({
    queryKey: ["commandes-hors-suivi"],
    queryFn: () => fetchHorsSuivi(),
    retry: 1,
  });
  const fetchReponses = useServerFn(getReponsesAlertes);
  const reponses = useQuery({ queryKey: CLE_REPONSES, queryFn: () => fetchReponses() });
  const envoyerFn = useServerFn(repondreAlerte);

  const [type, setType] = useState<TypeAlerte | null>(null);
  const [annee, setAnnee] = useState("toutes");

  const alertes = useMemo(
    () =>
      calculerAlertes(
        lignesAnalyse(budget.data),
        (factures.data ?? []).map((f) => ({ ...f, etat: etatFacture(f), connue: !!f.commande })),
        exerciceCourant(),
        horsSuivi.data ?? [],
      ),
    [budget.data, factures.data, horsSuivi.data],
  );
  const parCle = useMemo(
    () => new Map((reponses.data?.reponses ?? []).map((r) => [r.cle, r])),
    [reponses.data],
  );
  const actif = reponses.data?.disponible ?? false;

  const envoyer = async (envoi: Envoi) => {
    try {
      await envoyerFn({ data: envoi });
      await queryClient.invalidateQueries({ queryKey: CLE_REPONSES });
      toast.success("Enregistré. La modification sera appliquée ensuite.");
      return true;
    } catch (e) {
      toast.error(messageErreur(e).texte);
      return false;
    }
  };

  const sansReponse = alertes.filter((a) => {
    const reponse = parCle.get(a.cle);
    return !reponse || (a.persiste && !a.clos?.includes(reponse.choix ?? ""));
  });
  const annees = [...new Set(sansReponse.flatMap((a) => (a.annee ? [a.annee] : [])))].sort(
    (a, b) => b - a,
  );
  const deLAnnee = sansReponse.filter((a) => annee === "toutes" || String(a.annee) === annee);
  const ouvertes = deLAnnee.filter((a) => !type || a.type === type);
  const repondues = reponses.data?.reponses ?? [];

  return (
    <div className="pb-12">
      <PageHeader
        largeur="large"
        title="Alertes"
        subtitle="Choisissez une réponse ou écrivez la vôtre : elle sera appliquée ensuite."
      />
      <main className={cn(LARGEUR_PAGE.large, "space-y-4 pt-4")}>
        {budget.error ? (
          <EtatErreur
            titre="Impossible de calculer les alertes"
            erreur={budget.error}
            surReessayer={() => void budget.refetch()}
          />
        ) : !budget.data || !reponses.data ? (
          reponses.error ? (
            <EtatErreur
              titre="Impossible de lire vos réponses"
              erreur={reponses.error}
              surReessayer={() => void reponses.refetch()}
            />
          ) : (
            <EtatChargement libelle="Recherche des incohérences…" lignes={5} />
          )
        ) : (
          <>
            {actif ? (
              <Libre envoyer={envoyer} />
            ) : (
              <p className="rounded-lg border border-warning/60 bg-warning/10 px-4 py-2 text-sm">
                L'enregistrement des réponses n'est pas encore activé : la base attend une mise à
                jour.
              </p>
            )}

            {annees.length > 0 ? (
              <Segments
                label="Année"
                valeur={annee}
                surChange={(v) => {
                  setAnnee(v);
                  setType(null);
                }}
                options={[
                  { valeur: "toutes", label: "Toutes les années", compte: sansReponse.length },
                  ...annees.map((a) => ({
                    valeur: String(a),
                    label: String(a),
                    compte: sansReponse.filter((x) => x.annee === a).length,
                  })),
                ]}
              />
            ) : null}

            <div className="flex flex-wrap gap-2" role="group" aria-label="Type d'alerte">
              {(Object.keys(TYPES_ALERTE) as TypeAlerte[]).map((t) => {
                const n = deLAnnee.filter((a) => a.type === t).length;
                if (n === 0) return null;
                return (
                  <Button
                    key={t}
                    size="sm"
                    variant={type === t ? "default" : "outline"}
                    aria-pressed={type === t}
                    onClick={() => setType(type === t ? null : t)}
                  >
                    {TYPES_ALERTE[t]} · {n}
                  </Button>
                );
              })}
            </div>

            {ouvertes.length === 0 ? (
              <EtatVide titre="Rien à trancher" texte="Aucune alerte en attente pour ce choix." />
            ) : (
              <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {ouvertes.map((a) => (
                  <CarteAlerte
                    key={a.cle}
                    alerte={a}
                    reponse={parCle.get(a.cle)}
                    actif={actif}
                    envoyer={envoyer}
                  />
                ))}
              </ul>
            )}

            {repondues.length > 0 ? <Repondues reponses={repondues} /> : null}
          </>
        )}
      </main>
    </div>
  );
}

function CarteAlerte({
  alerte,
  reponse,
  actif,
  envoyer,
}: {
  alerte: Alerte;
  reponse?: ReponseAlerte | undefined;
  actif: boolean;
  envoyer: (e: Envoi) => Promise<boolean>;
}) {
  const [choix, setChoix] = useState<string | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const [envoi, setEnvoi] = useState(false);
  return (
    <li className="space-y-2 rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{TYPES_ALERTE[alerte.type]}</p>
      <p className="text-sm font-semibold">{alerte.titre}</p>
      <p className="text-sm">{alerte.detail}</p>
      {reponse ? (
        <p className="text-sm font-medium">
          Votre réponse : {[reponse.choix, reponse.commentaire].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {alerte.choix.map((c) => (
          <Button
            key={c}
            size="sm"
            variant={choix === c ? "default" : "outline"}
            aria-pressed={choix === c}
            disabled={!actif}
            onClick={() => setChoix(choix === c ? null : c)}
          >
            {c}
          </Button>
        ))}
      </div>
      <Textarea
        aria-label={`Commentaire : ${alerte.titre}`}
        placeholder="Autre chose ? Écrivez-le ici."
        value={commentaire}
        maxLength={4000}
        disabled={!actif}
        onChange={(e) => setCommentaire(e.target.value)}
        className="min-h-14"
      />
      <Button
        size="sm"
        disabled={!actif || envoi || (!choix && !commentaire.trim())}
        onClick={async () => {
          setEnvoi(true);
          await envoyer({
            cle: alerte.cle,
            titre: `${alerte.titre} — ${alerte.detail}`.slice(0, 500),
            choix,
            commentaire: commentaire.trim() || null,
          });
          setEnvoi(false);
        }}
      >
        Enregistrer
      </Button>
    </li>
  );
}

/** Remarque sans alerte : tout ce qui ne rentre dans aucune case proposée. */
function Libre({ envoyer }: { envoyer: (e: Envoi) => Promise<boolean> }) {
  const [texte, setTexte] = useState("");
  return (
    <section aria-label="Remarque libre" className="space-y-2 rounded-lg border bg-card p-4">
      <h2 className="text-sm font-semibold">Une remarque ou une correction à demander</h2>
      <Textarea
        aria-label="Remarque libre"
        placeholder="Par exemple : la tranche 1401 passe en Hors Prog, le budget devient 12 000 €."
        value={texte}
        maxLength={4000}
        onChange={(e) => setTexte(e.target.value)}
      />
      <Button
        size="sm"
        disabled={!texte.trim()}
        onClick={async () => {
          const ok = await envoyer({
            cle: `libre:${crypto.randomUUID()}`,
            titre: "Remarque libre",
            choix: null,
            commentaire: texte.trim(),
          });
          if (ok) setTexte("");
        }}
      >
        Enregistrer la remarque
      </Button>
    </section>
  );
}

function Repondues({ reponses }: { reponses: ReponseAlerte[] }) {
  return (
    <section aria-label="Vos réponses" className="rounded-lg border bg-card">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Vos réponses · {reponses.length}</h2>
      <ul className="divide-y">
        {reponses.map((r) => (
          <li key={r.cle} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate" title={r.titre}>
              {r.titre}
            </span>
            <span className="font-medium">
              {[r.choix, r.commentaire].filter(Boolean).join(" · ")}
            </span>
            <span className="text-xs text-muted-foreground">
              {r.statut === "applique" ? "Appliqué" : "À appliquer"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
