/** Alertes : incohérences et choix à faire, avec un commentaire libre à appliquer ensuite. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { MessageSquarePlus, Search } from "lucide-react";
import { toast } from "sonner";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { CLE_REPONSES, useAlertes } from "@/components/pilotage/useAlertes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { construireSearchAdresses } from "@/lib/adresses";
import { messageErreur } from "@/lib/erreurs";
import {
  PRIORITES,
  REGLES_ALERTE,
  TYPES_ALERTE,
  type Alerte,
  type Priorite,
  type TypeAlerte,
} from "@/lib/pilotage/alertes";
import { repondreAlerte, type ReponseAlerte } from "@/lib/pilotage/alertes.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/alertes")({
  head: () => ({ meta: [{ title: "Alertes · Patrimoine S11" }] }),
  component: AlertesPage,
});

type Envoi = { cle: string; titre: string; choix: string | null; commentaire: string | null };

type Vue = "a_traiter" | "reponses";

const ORDRE: Priorite[] = ["haute", "normale", "basse"];
const POINT: Record<Priorite, string> = {
  haute: "bg-destructive",
  normale: "bg-warning",
  basse: "bg-muted-foreground/50",
};
/** Les types dans l'ordre de traitement. */
const TYPES = (Object.keys(REGLES_ALERTE) as TypeAlerte[]).sort(
  (a, b) => ORDRE.indexOf(REGLES_ALERTE[a].priorite) - ORDRE.indexOf(REGLES_ALERTE[b].priorite),
);

function AlertesPage() {
  const queryClient = useQueryClient();
  const { budget, reponses, parCle, sansReponse } = useAlertes();
  const envoyerFn = useServerFn(repondreAlerte);

  const [vue, setVue] = useState<Vue>("a_traiter");
  const [type, setType] = useState<TypeAlerte | null>(null);
  const [annee, setAnnee] = useState("toutes");
  const [texte, setTexte] = useState("");
  const [remarque, setRemarque] = useState(false);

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

  const annees = [...new Set(sansReponse.flatMap((a) => (a.annee ? [a.annee] : [])))].sort(
    (a, b) => b - a,
  );
  const cherche = normaliser(texte);
  const filtrees = sansReponse.filter(
    (a) =>
      (annee === "toutes" || String(a.annee) === annee) &&
      (!cherche || normaliser(`${a.titre} ${a.detail}`).includes(cherche)),
  );
  const parType = new Map(TYPES.map((t) => [t, filtrees.filter((a) => a.type === t)]));
  const visibles = TYPES.filter((t) => (!type || t === type) && parType.get(t)!.length > 0);
  const repondues = reponses.data?.reponses ?? [];
  const pret = !!budget.data && !!reponses.data;

  return (
    <div className="pb-12">
      <PageHeader
        largeur="large"
        title="Alertes"
        subtitle="Choisissez une réponse ou écrivez la vôtre : elle sera appliquée ensuite."
        onglets={
          <Segments
            label="Affichage"
            variante="onglets"
            valeur={vue}
            surChange={setVue}
            options={[
              { valeur: "a_traiter", label: "À traiter", compte: sansReponse.length },
              { valeur: "reponses", label: "Vos réponses", compte: repondues.length },
            ]}
          />
        }
        bas={
          pret && vue === "a_traiter" ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  aria-label="Rechercher une alerte"
                  placeholder="Commande, tranche, fournisseur"
                  value={texte}
                  onChange={(e) => setTexte(e.target.value)}
                  className="pl-9"
                />
              </div>
              {annees.length > 0 ? (
                <Segments
                  label="Année"
                  valeur={annee}
                  surChange={setAnnee}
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
            </div>
          ) : undefined
        }
      >
        <Button variant="outline" disabled={!actif} onClick={() => setRemarque(true)}>
          <MessageSquarePlus className="size-4" /> Demander une correction
        </Button>
      </PageHeader>
      <main className={cn(LARGEUR_PAGE.large, "space-y-4 py-4")}>
        {budget.error ? (
          <EtatErreur
            titre="Impossible de calculer les alertes"
            erreur={budget.error}
            surReessayer={() => void budget.refetch()}
          />
        ) : reponses.error ? (
          <EtatErreur
            titre="Impossible de lire vos réponses"
            erreur={reponses.error}
            surReessayer={() => void reponses.refetch()}
          />
        ) : !pret ? (
          <EtatChargement libelle="Recherche des incohérences…" lignes={5} />
        ) : vue === "reponses" ? (
          <Repondues reponses={repondues} />
        ) : (
          <>
            {!actif ? (
              <p className="rounded-lg border border-warning/60 bg-warning/10 px-4 py-2 text-sm">
                L'enregistrement des réponses n'est pas encore activé : la base attend une mise à
                jour.
              </p>
            ) : null}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <nav
                aria-label="Type d'alerte"
                className="flex gap-1 overflow-x-auto rounded-lg border bg-card p-1.5 lg:sticky lg:top-16 lg:flex-col"
              >
                <ChoixType
                  libelle="Toutes les alertes"
                  n={filtrees.length}
                  choisi={!type}
                  surClic={() => setType(null)}
                />
                {TYPES.filter((t) => sansReponse.some((a) => a.type === t)).map((t) => (
                  <ChoixType
                    key={t}
                    libelle={TYPES_ALERTE[t]}
                    n={parType.get(t)!.length}
                    choisi={type === t}
                    surClic={() => setType(type === t ? null : t)}
                    priorite={REGLES_ALERTE[t].priorite}
                  />
                ))}
              </nav>
              <div className="min-w-0 space-y-4">
                {visibles.length === 0 ? (
                  <EtatVide
                    titre="Rien à trancher"
                    texte="Aucune alerte en attente pour ce choix."
                  />
                ) : (
                  visibles.map((t) => (
                    <Groupe
                      key={t}
                      type={t}
                      alertes={parType.get(t)!}
                      parCle={parCle}
                      actif={actif}
                      envoyer={envoyer}
                    />
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </main>
      <Libre ouvert={remarque} surFermer={() => setRemarque(false)} envoyer={envoyer} />
    </div>
  );
}

const normaliser = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f\s]/g, "")
    .toLowerCase();

function ChoixType({
  libelle,
  n,
  choisi,
  surClic,
  priorite,
}: {
  libelle: string;
  n: number;
  choisi: boolean;
  surClic: () => void;
  priorite?: Priorite;
}) {
  return (
    <button
      type="button"
      aria-pressed={choisi}
      onClick={surClic}
      className={cn(
        "flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
        choisi ? "bg-accent font-medium text-accent-foreground" : "hover:bg-muted",
      )}
    >
      {priorite ? (
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", POINT[priorite])} />
      ) : null}
      <span className="flex-1 whitespace-nowrap lg:whitespace-normal">{libelle}</span>
      <span className="tabnum text-xs text-muted-foreground">{n}</span>
    </button>
  );
}

const PAR_LOT = 20;

function Groupe({
  type,
  alertes,
  ...reste
}: {
  type: TypeAlerte;
  alertes: Alerte[];
  parCle: Map<string, ReponseAlerte>;
  actif: boolean;
  envoyer: (e: Envoi) => Promise<boolean>;
}) {
  const { priorite, pourquoi } = REGLES_ALERTE[type];
  const [limite, setLimite] = useState(PAR_LOT);
  return (
    <section aria-label={TYPES_ALERTE[type]} className="overflow-hidden rounded-lg border bg-card">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b px-4 py-2.5">
        <h2 className="text-sm font-semibold">
          {TYPES_ALERTE[type]}
          <span className="tabnum ml-2 font-normal text-muted-foreground">{alertes.length}</span>
        </h2>
        <span className="ml-auto flex items-center gap-1.5 text-xs font-medium">
          <span aria-hidden className={cn("size-2 rounded-full", POINT[priorite])} />
          {PRIORITES[priorite]}
        </span>
        <p className="w-full text-xs text-muted-foreground">{pourquoi}</p>
      </header>
      <ul className="divide-y">
        {alertes.slice(0, limite).map((a) => (
          <LigneAlerte
            key={a.cle}
            alerte={a}
            reponse={reste.parCle.get(a.cle)}
            actif={reste.actif}
            envoyer={reste.envoyer}
          />
        ))}
      </ul>
      {alertes.length > limite ? (
        <button
          type="button"
          onClick={() => setLimite(limite + PAR_LOT)}
          className="w-full cursor-pointer border-t px-4 py-2 text-left text-sm font-medium text-primary hover:underline"
        >
          Afficher la suite, {alertes.length - limite} restantes
        </button>
      ) : null}
    </section>
  );
}

function LigneAlerte({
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
  const [ecrire, setEcrire] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const ouvert = ecrire || choix !== null;
  return (
    <li className="grid gap-x-6 gap-y-2 px-4 py-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <div className="min-w-0 text-sm">
        <p className="font-medium">{alerte.titre}</p>
        <p className="text-muted-foreground">{alerte.detail}</p>
        {reponse ? (
          <p className="mt-1 font-medium">
            Votre réponse : {[reponse.choix, reponse.commentaire].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <p className="mt-1 flex flex-wrap gap-x-4 text-xs font-medium text-primary">
          {alerte.commande ? (
            <Link
              to="/dashboard-travaux"
              search={{ commande: alerte.commande, de: undefined, a: undefined }}
              className="hover:underline"
            >
              Voir la commande
            </Link>
          ) : null}
          {alerte.tranche ? (
            <Link
              to="/adresses"
              search={construireSearchAdresses({ tranche: alerte.tranche })}
              className="hover:underline"
            >
              Voir la tranche
            </Link>
          ) : null}
          {alerte.type === "a_viser" || alerte.type === "sans_commande" ? (
            <Link to="/factures" className="hover:underline">
              Voir les factures
            </Link>
          ) : null}
        </p>
      </div>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Résolution proposée">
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
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={ouvert}
            disabled={!actif}
            onClick={() => setEcrire(!ecrire)}
          >
            Autre réponse
          </Button>
        </div>
        {ouvert ? (
          <>
            <Textarea
              aria-label={`Commentaire : ${alerte.titre}`}
              placeholder={choix ? "Une précision ? (facultatif)" : "Écrivez votre réponse."}
              value={commentaire}
              maxLength={4000}
              onChange={(e) => setCommentaire(e.target.value)}
              className="min-h-14"
            />
            <Button
              size="sm"
              disabled={envoi || (!choix && !commentaire.trim())}
              onClick={async () => {
                setEnvoi(true);
                const ok = await envoyer({
                  cle: alerte.cle,
                  titre: `${alerte.titre} — ${alerte.detail}`.slice(0, 500),
                  choix,
                  commentaire: commentaire.trim() || null,
                });
                setEnvoi(false);
                if (!ok) return;
                // Une alerte persistante reste affichée : la ligne se referme sur la réponse.
                setChoix(null);
                setCommentaire("");
                setEcrire(false);
              }}
            >
              Enregistrer
            </Button>
          </>
        ) : null}
      </div>
    </li>
  );
}

/** Remarque sans alerte : tout ce qui ne rentre dans aucune case proposée. */
function Libre({
  ouvert,
  surFermer,
  envoyer,
}: {
  ouvert: boolean;
  surFermer: () => void;
  envoyer: (e: Envoi) => Promise<boolean>;
}) {
  const [texte, setTexte] = useState("");
  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && surFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Demander une correction</DialogTitle>
          <DialogDescription>
            Une remarque qui ne correspond à aucune alerte. Elle sera lue puis appliquée.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Remarque libre"
          placeholder="Par exemple : la tranche 1401 passe en Hors Prog, le budget devient 12 000 €."
          value={texte}
          maxLength={4000}
          onChange={(e) => setTexte(e.target.value)}
          className="min-h-28"
        />
        <DialogFooter>
          <Button
            disabled={!texte.trim()}
            onClick={async () => {
              const ok = await envoyer({
                cle: `libre:${crypto.randomUUID()}`,
                titre: "Remarque libre",
                choix: null,
                commentaire: texte.trim(),
              });
              if (!ok) return;
              setTexte("");
              surFermer();
            }}
          >
            Enregistrer la remarque
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Repondues({ reponses }: { reponses: ReponseAlerte[] }) {
  if (reponses.length === 0)
    return <EtatVide titre="Aucune réponse" texte="Vos réponses aux alertes s'afficheront ici." />;
  return (
    <section aria-label="Vos réponses" className="overflow-x-auto rounded-lg border bg-card">
      <table className="tableau">
        <thead>
          <tr>
            <th>Alerte</th>
            <th>Votre réponse</th>
            <th>État</th>
          </tr>
        </thead>
        <tbody>
          {reponses.map((r) => (
            <tr key={r.cle}>
              <td className="min-w-72">{r.titre}</td>
              <td className="min-w-48 font-medium">
                {[r.choix, r.commentaire].filter(Boolean).join(" · ")}
              </td>
              <td className="whitespace-nowrap">
                <Badge variant={r.statut === "applique" ? "succes" : "attention"}>
                  {r.statut === "applique" ? "Appliqué" : "À appliquer"}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
