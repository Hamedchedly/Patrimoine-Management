/** Accueil : ce qui attend une action, avec un lien direct vers l'écran qui la permet. */
import { useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import RelancesDialog from "@/components/pilotage/RelancesDialog";
import { EtatChargement, EtatErreur } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { Button } from "@/components/ui/button";
import { exerciceCourant } from "@/lib/dates";
import { money0 } from "@/lib/formats";
import type { LigneOperation } from "@/lib/kanban/lignes";
import { relancesParEntreprise } from "@/lib/pilotage/relances";
import { aFaire } from "@/lib/pilotage/semaine";
import type { RechercheOperations } from "@/components/operations/OperationsPage";

const APERCU = 4;

export default function ASemaine() {
  const [choix, setChoix] = useState<number | undefined>(undefined);
  const { exercice, ops, registre, preparation, operations, toutes, planningParOp, alertes } =
    useLignesOperations(choix);
  const queryClient = useQueryClient();
  const [relancer, setRelancer] = useState(false);

  const relances = useMemo(() => relancesParEntreprise(operations, new Date()), [operations]);
  const semaine = useMemo(() => {
    const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
    const finImport = new Map(operations.map((o) => [o.identite.id, o.execution.date_fin]));
    return aFaire(
      toutes,
      alertes,
      (cle) => planningParOp.get(cle)?.fin_prevue ?? finImport.get(cle) ?? null,
      aujourdhui,
    );
  }, [toutes, alertes, planningParOp, operations]);

  const erreur = ops.error ?? registre.error;
  if (erreur)
    return (
      <EtatErreur
        titre="Impossible de charger les actions à mener"
        erreur={erreur}
        surReessayer={() => void queryClient.invalidateQueries()}
      />
    );
  if (!ops.data || !registre.data || !exercice)
    return <EtatChargement libelle="Recherche des actions à mener…" lignes={3} />;

  const courant = exerciceCourant();
  const nbRelances = relances.reduce((n, r) => n + r.demandes.length, 0);
  const devisRecus = preparation.data?.devisRecus ?? [];
  const nom = (l: LigneOperation) => `${l.tranche} · ${l.nature ?? "Sans description"}`;

  return (
    <section aria-label="À faire cette semaine" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold">À faire cette semaine</h2>
        <Segments
          label="Exercice"
          valeur={String(exercice)}
          surChange={(v) => setChoix(Number(v))}
          options={[courant, courant + 1].map((a) => ({ valeur: String(a), label: String(a) }))}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Carte
          titre="Devis à relancer"
          nombre={nbRelances}
          vide="Aucune demande en retard de réponse."
          lignes={relances.slice(0, APERCU).map((r) => ({
            cle: r.cle,
            texte: r.entreprise,
            detail: `${r.demandes.length} demande(s)`,
          }))}
          action={
            <Button size="sm" onClick={() => setRelancer(true)} disabled={nbRelances === 0}>
              Préparer les relances
            </Button>
          }
        />
        <Carte
          titre="Avant travaux, urgent"
          nombre={semaine.urgences.length}
          vide={
            preparation.data?.disponible === false
              ? "Suivi avant travaux non activé."
              : "Aucun plan de prévention ni point en attente."
          }
          lignes={semaine.urgences.slice(0, APERCU).map((u) => ({
            cle: u.ligne.key,
            texte: nom(u.ligne),
            detail: u.textes[0],
            op: u.ligne.kind === "op" ? u.ligne.key : undefined,
          }))}
          exercice={exercice}
          action={<Vers libelle="Ouvrir la liste de contrôle" exercice={exercice} vue="preparer" />}
        />
        <Carte
          titre="Commandes à passer sur ISIS"
          nombre={semaine.commandesAPasser.length}
          vide="Aucune commande en attente."
          lignes={semaine.commandesAPasser.slice(0, APERCU).map((l) => ({
            cle: l.key,
            texte: nom(l),
            detail: [l.entreprise, l.montant ? money0(l.montant) : null]
              .filter(Boolean)
              .join(" · "),
            op: l.kind === "op" ? l.key : undefined,
          }))}
          exercice={exercice}
          action={<Vers libelle="Voir dans Opérations" exercice={exercice} />}
        />
        <Carte
          titre="Travaux en retard"
          nombre={semaine.retards.length}
          vide="Aucune fin prévue dépassée."
          lignes={semaine.retards.slice(0, APERCU).map((r) => ({
            cle: r.ligne.key,
            texte: nom(r.ligne),
            detail: `Fin prévue le ${r.fin.split("-").reverse().join("/")}`,
            op: r.ligne.kind === "op" ? r.ligne.key : undefined,
          }))}
          exercice={exercice}
          action={<Vers libelle="Voir le planning" exercice={exercice} vue="planning" />}
        />
        <Carte
          titre="Factures en attente"
          nombre={semaine.facturesAttendues.length}
          vide="Rien à facturer sur les travaux terminés."
          lignes={semaine.facturesAttendues.slice(0, APERCU).map((f) => ({
            cle: f.ligne.key,
            texte: nom(f.ligne),
            detail: `${money0(f.reste)} à facturer`,
            op: f.ligne.kind === "op" ? f.ligne.key : undefined,
          }))}
          exercice={exercice}
          action={
            <Button asChild size="sm" variant="outline">
              <Link
                to="/dashboard-travaux"
                search={{ commande: undefined, de: exercice, a: exercice }}
              >
                Ouvrir le budget
              </Link>
            </Button>
          }
        />
        <Carte
          titre="Devis reçus à enregistrer"
          nombre={devisRecus.length}
          vide="Aucun devis en attente."
          lignes={devisRecus.slice(0, APERCU).map((d) => ({
            cle: d.id,
            texte: d.entreprise,
            detail: d.objet ?? d.travaux ?? undefined,
          }))}
          action={<Vers libelle="Traiter les devis" exercice={exercice} vue="devis-recus" />}
        />
      </div>
      <RelancesDialog
        relances={relances}
        ouvert={relancer}
        onFermer={() => setRelancer(false)}
        onEnregistre={async () => {
          await queryClient.invalidateQueries({ queryKey: ["psp-suivi-operations"] });
        }}
      />
    </section>
  );
}

function Vers({
  libelle,
  exercice,
  vue,
}: {
  libelle: string;
  exercice: number;
  vue?: RechercheOperations["vue"];
}) {
  return (
    <Button asChild size="sm" variant="outline">
      <Link to="/operations" search={{ exercice, vue }}>
        {libelle}
      </Link>
    </Button>
  );
}

function Carte({
  titre,
  nombre,
  vide,
  lignes,
  action,
  exercice,
}: {
  titre: string;
  nombre: number;
  vide: string;
  lignes: Array<{
    cle: string;
    texte: string;
    detail?: string | undefined;
    op?: string | undefined;
  }>;
  action: ReactNode;
  exercice?: number;
}) {
  return (
    <article className="flex flex-col rounded-xl border bg-card">
      <header className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <h3 className="text-sm font-semibold">{titre}</h3>
        <span className={`tabnum text-lg font-semibold ${nombre ? "" : "text-muted-foreground"}`}>
          {nombre}
        </span>
      </header>
      {nombre === 0 ? (
        <p className="flex-1 px-4 py-3 text-sm text-muted-foreground">{vide}</p>
      ) : (
        <ul className="flex-1 divide-y">
          {lignes.map((l) => {
            const contenu = (
              <>
                <span className="block truncate text-sm">{l.texte}</span>
                <span className="block truncate text-xs text-muted-foreground">{l.detail}</span>
              </>
            );
            return (
              <li key={l.cle}>
                {l.op ? (
                  <Link
                    to="/operations"
                    search={{ exercice, op: l.op }}
                    className="block px-4 py-2 hover:bg-muted"
                  >
                    {contenu}
                  </Link>
                ) : (
                  <div className="px-4 py-2">{contenu}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <footer className="border-t px-4 py-2">{action}</footer>
    </article>
  );
}
