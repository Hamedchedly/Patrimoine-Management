/**
 * Accueil : ce qui attend une action, du plus urgent au moins urgent. Une seule liste, groupée par
 * type ; chaque groupe mène à l'écran qui permet d'agir.
 */
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronRight } from "lucide-react";

import LienFiche from "@/components/fiches/LienFiche";
import Panneau from "@/components/pilotage/Panneau";
import RelancesDialog from "@/components/pilotage/RelancesDialog";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { useSemaine } from "@/components/pilotage/useSemaine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import type { LigneOperation } from "@/lib/kanban/lignes";
import type { TonStatut } from "@/lib/statuts";
import type { RechercheOperations } from "@/components/operations/OperationsPage";

/** Lignes montrées par type quand tous les types sont affichés. */
const APERCU = 2;

type LigneAction = {
  cle: string;
  texte: string;
  detail?: string | undefined;
  /** Montant, date ou nombre, aligné à droite. */
  repere?: string | undefined;
  op?: string | undefined;
};
type Groupe = {
  type: string;
  titre: string;
  court: string;
  ton: TonStatut;
  nombre: number;
  lignes: LigneAction[];
  action: ReactNode;
  /** Ce qui n'a pas pu être vérifié. */
  note?: string | undefined;
};

const jour = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

export default function ActionsPrioritaires({ annee }: { annee: number | undefined }) {
  const { exercice, ops, registre, preparation, relances, semaine, nbRelances } = useSemaine(annee);
  const queryClient = useQueryClient();
  const [relancer, setRelancer] = useState(false);
  const [type, setType] = useState("tout");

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
    return <EtatChargement libelle="Recherche des actions à mener…" lignes={8} />;

  const devisRecus = preparation.data?.devisRecus ?? [];
  const nom = (l: LigneOperation) => `${l.tranche} · ${l.nature ?? "Sans description"}`;
  const op = (l: LigneOperation) => (l.kind === "op" ? l.key : undefined);
  const vers = (libelle: string, vue?: RechercheOperations["vue"]) => (
    <Button asChild size="sm" variant="outline">
      <Link to="/operations" search={{ exercice, vue }}>
        {libelle}
      </Link>
    </Button>
  );

  const groupes: Groupe[] = [
    {
      type: "retards",
      titre: "Travaux en retard",
      court: "Retards",
      ton: "danger",
      nombre: semaine.retards.length,
      lignes: semaine.retards.map((r) => ({
        cle: r.ligne.key,
        texte: nom(r.ligne),
        detail: r.ligne.entreprise ?? undefined,
        repere: `Fin prévue le ${jour(r.fin)}`,
        op: op(r.ligne),
      })),
      action: vers("Voir le planning", "planning"),
    },
    {
      type: "avant",
      titre: "Avant travaux, urgent",
      court: "Avant travaux",
      ton: "danger",
      nombre: semaine.urgences.length,
      lignes: semaine.urgences.map((u) => ({
        cle: u.ligne.key,
        texte: nom(u.ligne),
        detail: u.textes[0],
        repere: u.textes.length > 1 ? `+ ${u.textes.length - 1} autre(s)` : undefined,
        op: op(u.ligne),
      })),
      action: vers("Liste de contrôle", "preparer"),
      note: preparation.data?.disponible === false ? "Suivi avant travaux non activé." : undefined,
    },
    {
      type: "commandes",
      titre: "Commandes à passer sur ISIS",
      court: "À commander",
      ton: "attention",
      nombre: semaine.commandesAPasser.length,
      lignes: semaine.commandesAPasser.map((l) => ({
        cle: l.key,
        texte: nom(l),
        detail: l.entreprise ?? undefined,
        repere: l.montant ? money0(l.montant) : undefined,
        op: op(l),
      })),
      action: vers("Voir dans Opérations"),
    },
    {
      type: "relances",
      titre: "Devis à relancer",
      court: "Relances",
      ton: "attention",
      nombre: nbRelances,
      lignes: relances.map((r) => ({
        cle: r.cle,
        texte: r.entreprise,
        detail: [...new Set(r.demandes.map((d) => d.nature).filter(Boolean))]
          .slice(0, 2)
          .join(", "),
        repere: `${r.demandes.length} demande${r.demandes.length > 1 ? "s" : ""}`,
      })),
      action: (
        <Button size="sm" onClick={() => setRelancer(true)}>
          Préparer les relances
        </Button>
      ),
    },
    {
      type: "devis",
      titre: "Devis reçus à enregistrer",
      court: "Devis reçus",
      ton: "info",
      nombre: devisRecus.length,
      lignes: devisRecus.map((d) => ({
        cle: d.id,
        texte: d.entreprise,
        detail: d.objet ?? d.travaux ?? undefined,
      })),
      action: vers("Traiter les devis", "devis-recus"),
    },
    {
      type: "factures",
      titre: "Factures en attente",
      court: "À facturer",
      ton: "neutre",
      nombre: semaine.facturesAttendues.length,
      lignes: semaine.facturesAttendues.map((f) => ({
        cle: f.ligne.key,
        texte: nom(f.ligne),
        detail: f.ligne.entreprise ?? undefined,
        repere: `${money0(f.reste)} à facturer`,
        op: op(f.ligne),
      })),
      action: (
        <Button asChild size="sm" variant="outline">
          <Link to="/dashboard-travaux" search={{ commande: undefined, de: exercice, a: exercice }}>
            Ouvrir le budget
          </Link>
        </Button>
      ),
    },
  ];
  const presents = groupes.filter((g) => g.nombre > 0);
  // Un type vidé (dernière relance envoyée) ne laisse pas la liste sur un filtre disparu.
  const choisi = presents.find((g) => g.type === type);
  const affiches = choisi ? [choisi] : presents;
  const notes = groupes.flatMap((g) => (g.note ? [g.note] : []));

  return (
    <Panneau
      titre="Actions prioritaires"
      compte={presents.reduce((n, g) => n + g.nombre, 0)}
      className="xl:max-h-[60rem]"
    >
      {presents.length > 1 ? (
        <div className="border-b px-4">
          <Segments
            variante="onglets"
            label="Type d'action"
            valeur={choisi ? type : "tout"}
            surChange={setType}
            options={[
              { valeur: "tout", label: "Tout" },
              ...presents.map((g) => ({ valeur: g.type, label: g.court, compte: g.nombre })),
            ]}
          />
        </div>
      ) : null}
      {presents.length === 0 ? (
        <EtatVide
          icone={CheckCircle2}
          titre="Rien en attente"
          texte="Aucun retard, aucune relance ni commande à passer sur cet exercice."
          className="border-0"
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {affiches.map((g) => {
            const lignes = choisi ? g.lignes : g.lignes.slice(0, APERCU);
            const reste = g.lignes.length - lignes.length;
            return (
              <section key={g.type} aria-label={g.titre} className="border-b last:border-b-0">
                <header className="flex flex-wrap items-center gap-2 bg-muted/50 px-4 py-1.5">
                  <Badge variant={g.ton} className="tabnum">
                    {g.nombre}
                  </Badge>
                  <h3 className="flex-1 text-sm font-medium">{g.titre}</h3>
                  {g.action}
                </header>
                <ul className="divide-y">
                  {lignes.map((l) => (
                    <li key={l.cle}>
                      <Ligne l={l} />
                    </li>
                  ))}
                </ul>
                {reste > 0 ? (
                  <button
                    type="button"
                    onClick={() => setType(g.type)}
                    className="w-full cursor-pointer border-t px-4 py-1.5 text-left text-xs font-medium text-primary hover:bg-muted"
                  >
                    {reste > 1 ? `Voir les ${reste} autres` : "Voir l'autre"}
                  </button>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
      {notes.length ? (
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">{notes.join(" ")}</p>
      ) : null}
      <RelancesDialog
        relances={relances}
        ouvert={relancer}
        onFermer={() => setRelancer(false)}
        onEnregistre={async () => {
          await queryClient.invalidateQueries({ queryKey: ["psp-suivi-operations"] });
        }}
      />
    </Panneau>
  );
}

function Ligne({ l }: { l: LigneAction }) {
  const contenu = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{l.texte}</span>
        {l.detail ? (
          <span className="block truncate text-xs text-muted-foreground">{l.detail}</span>
        ) : null}
      </span>
      {l.repere ? (
        <span className="tabnum shrink-0 text-right text-xs text-muted-foreground">{l.repere}</span>
      ) : null}
    </>
  );
  const classe = "flex min-h-11 items-center gap-3 px-4 py-1.5";
  return l.op ? (
    <LienFiche fiche={{ type: "operation", id: l.op }} className={`${classe} hover:bg-muted`}>
      {contenu}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </LienFiche>
  ) : (
    <div className={classe}>{contenu}</div>
  );
}
