/** Planning de l'exercice : une ligne par opération datée, et les dates à poser pour les autres. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  PastilleSuivi,
  RepereDemande,
  type ActionsLigne,
} from "@/components/operations/CarteOperation";
import { EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { messageErreur } from "@/lib/erreurs";
import type { LigneOperation } from "@/lib/kanban/lignes";
import { enregistrerPlanning } from "@/lib/psp/chantier.functions";
import type { PlanningOperation } from "@/lib/psp/chantier";
import { datesDe, PASTILLES } from "@/lib/pilotage/pastille";
import {
  bornesTrimestre,
  placerSurAnnee,
  TRIMESTRES,
  trimestresDe,
  type Trimestre,
} from "@/lib/pilotage/planning";
import { money0 } from "@/lib/formats";
import { cn } from "@/lib/utils";

const MOIS = [
  "Janv.",
  "Févr.",
  "Mars",
  "Avr.",
  "Mai",
  "Juin",
  "Juil.",
  "Août",
  "Sept.",
  "Oct.",
  "Nov.",
  "Déc.",
];
const PAGE = 25;
const jourFr = (d: string) => d.split("-").reverse().join("/");

export default function PlanningAnnee({
  exercice,
  lignes,
  planning,
  disponible,
  actions,
  surChangement,
}: {
  exercice: number;
  lignes: LigneOperation[];
  planning: Map<string, PlanningOperation>;
  disponible: boolean;
  actions: ActionsLigne;
  surChangement: () => Promise<void>;
}) {
  const [limite, setLimite] = useState(PAGE);
  const [vue, setVue] = useState<"trimestres" | "frise">("trimestres");
  const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
  const repere = placerSurAnnee(exercice, aujourdhui, aujourdhui);

  const datees: Array<{
    l: LigneOperation;
    p: { debut: string; fin: string };
    gauche: number;
    large: number;
  }> = [];
  const aDater: LigneOperation[] = [];
  for (const l of lignes) {
    const dates = datesDe(l, planning.get(l.key));
    if (!dates) {
      const fini = l.colonne === "fin_des_travaux" || l.signaleeTerminee;
      if (l.kind === "op" && !fini) aDater.push(l);
      continue;
    }
    const place = placerSurAnnee(exercice, dates.debut, dates.fin);
    if (place) datees.push({ l, p: dates, ...place });
  }
  datees.sort((a, b) => a.gauche - b.gauche || a.l.tranche.localeCompare(b.l.tranche));
  // Les opérations urgentes ou promises sont les premières à placer.
  const priorite = (l: LigneOperation) => (l.urgent ? 2 : 0) + (l.engagement ? 1 : 0);
  aDater.sort((a, b) => priorite(b) - priorite(a));

  if (!disponible)
    return (
      <EtatVide
        titre="Le planning n'est pas encore activé"
        texte="La base attend une mise à jour."
      />
    );

  return (
    <div className="space-y-4">
      <Segments<"trimestres" | "frise">
        label="Vue du planning"
        valeur={vue}
        surChange={setVue}
        options={[
          { valeur: "trimestres", label: "Par trimestre" },
          { valeur: "frise", label: "Frise" },
        ]}
      />
      {vue === "trimestres" ? (
        <Trimestres
          exercice={exercice}
          datees={datees}
          actions={actions}
          surChangement={surChangement}
        />
      ) : (
        <section className="overflow-hidden rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">
            Planning {exercice} · {datees.length} opération{datees.length > 1 ? "s" : ""} datée
            {datees.length > 1 ? "s" : ""}
          </h2>
          {datees.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Aucune date posée pour {exercice}. Placez les opérations ci-dessous.
            </p>
          ) : (
            <div className="relative overflow-x-auto">
              <div className="min-w-[820px]">
                <div className="flex border-b bg-muted text-xs text-muted-foreground">
                  <span className="w-64 shrink-0 px-3 py-1.5">Opération</span>
                  <span className="grid flex-1 grid-cols-12">
                    {MOIS.map((m) => (
                      <span key={m} className="border-l px-1 py-1.5">
                        {m}
                      </span>
                    ))}
                  </span>
                </div>
                {datees.map(({ l, p, gauche, large }) => (
                  <div key={l.key} className="flex border-b last:border-b-0">
                    <span className="flex shrink-0 items-center pl-2">
                      <PastilleSuivi ligne={l} actions={actions} />
                    </span>
                    <button
                      type="button"
                      onClick={() => actions.surFiche(l)}
                      className="w-56 shrink-0 cursor-pointer px-2 py-1.5 text-left text-xs hover:bg-muted"
                    >
                      <span className="block truncate font-medium">
                        {l.tranche} · {l.nature ?? "Sans description"}
                      </span>
                      <span className="block truncate text-muted-foreground">
                        {l.entreprise ?? l.adresse}
                      </span>
                    </button>
                    <div className="relative flex-1">
                      <span
                        title={`Du ${jourFr(p.debut)} au ${jourFr(p.fin)}`}
                        className={cn(
                          "absolute top-1/2 h-4 -translate-y-1/2 rounded",
                          PASTILLES.find((x) => x.code === actions.pastilles.get(l.key)?.couleur)
                            ?.classe,
                        )}
                        style={{ left: `${gauche}%`, width: `${large}%` }}
                      />
                      {repere ? (
                        <span
                          aria-hidden
                          className="absolute inset-y-0 w-px bg-warning"
                          style={{ left: `${repere.gauche}%` }}
                        />
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">
            La barre reprend la couleur de la pastille. Trait orange : aujourd'hui.
          </p>
        </section>
      )}

      {aDater.length > 0 ? (
        <section className="overflow-hidden rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">À placer · {aDater.length}</h2>
          <ul className="divide-y">
            {aDater.slice(0, limite).map((l) => (
              <LigneADater
                key={l.key}
                exercice={exercice}
                ligne={l}
                actions={actions}
                surChangement={surChangement}
              />
            ))}
          </ul>
          {aDater.length > limite ? (
            <Button variant="ghost" className="w-full" onClick={() => setLimite((n) => n + PAGE)}>
              Afficher la suite ({aDater.length - limite})
            </Button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function usePoser(surChangement: () => Promise<void>) {
  const [envoi, setEnvoi] = useState(false);
  const enregistrer = useServerFn(enregistrerPlanning);
  const poser = async (pspLigneId: string, debut: string | null, fin: string | null) => {
    setEnvoi(true);
    try {
      await enregistrer({ data: { pspLigneId, debut, fin } });
      toast.success(debut || fin ? "Dates enregistrées." : "Dates retirées.");
      await surChangement();
    } catch (e) {
      toast.error(messageErreur(e).texte);
    } finally {
      setEnvoi(false);
    }
  };
  return { envoi, poser };
}

/** Répartition de l'exercice : une colonne par trimestre, avec le nombre et le montant. */
function Trimestres({
  exercice,
  datees,
  actions,
  surChangement,
}: {
  exercice: number;
  datees: Array<{ l: LigneOperation; p: { debut: string; fin: string } }>;
  actions: ActionsLigne;
  surChangement: () => Promise<void>;
}) {
  const { envoi, poser } = usePoser(surChangement);
  // Une opération à cheval compte dans le trimestre où elle démarre.
  const placees = datees.map((d) => ({ ...d, qs: trimestresDe(exercice, d.p.debut, d.p.fin) }));
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {TRIMESTRES.map((q) => {
        const ici = placees.filter((d) => d.qs[0] === q);
        const montant = ici.reduce((t, d) => t + (d.l.montant ?? 0), 0);
        return (
          <section key={q} aria-label={`Trimestre ${q}`} className="rounded-lg border bg-card">
            <h2 className="border-b px-3 py-2 text-sm font-semibold">
              Q{q}
              <span className="ml-2 font-normal text-muted-foreground">
                {ici.length} · {money0(montant)}
              </span>
            </h2>
            {ici.length === 0 ? (
              <p className="p-3 text-xs text-muted-foreground">Rien de placé.</p>
            ) : (
              <ul className="divide-y">
                {ici.map(({ l, p, qs }) => (
                  <li key={l.key} className="px-3 py-2 text-xs">
                    <div className="flex items-start gap-1">
                      <PastilleSuivi ligne={l} actions={actions} />
                      <button
                        type="button"
                        onClick={() => actions.surFiche(l)}
                        className="min-w-0 flex-1 cursor-pointer text-left hover:underline"
                      >
                        <span className="font-medium">{l.tranche}</span> ·{" "}
                        {l.nature ?? "Sans description"}
                      </button>
                      {l.kind === "op" ? (
                        <select
                          aria-label={`Trimestre de ${l.nature ?? l.tranche}`}
                          disabled={envoi}
                          value={q}
                          onChange={(e) => {
                            const n = Number(e.target.value) as Trimestre | 0;
                            const b = n ? bornesTrimestre(exercice, n) : null;
                            void poser(l.key, b?.debut ?? null, b?.fin ?? null);
                          }}
                          className="rounded border bg-background px-1 py-0.5"
                        >
                          {TRIMESTRES.map((n) => (
                            <option key={n} value={n}>
                              Q{n}
                            </option>
                          ))}
                          <option value={0}>Retirer</option>
                        </select>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground">
                      {qs.length > 1 ? `Jusqu'à Q${qs.at(-1)} · ` : ""}
                      {jourFr(p.debut.slice(0, 10))} au {jourFr(p.fin.slice(0, 10))}
                      {l.montant ? ` · ${money0(l.montant)}` : ""}
                    </p>
                    <RepereDemande ligne={l} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function LigneADater({
  exercice,
  ligne,
  actions,
  surChangement,
}: {
  exercice: number;
  ligne: LigneOperation;
  actions: ActionsLigne;
  surChangement: () => Promise<void>;
}) {
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const { envoi, poser } = usePoser(surChangement);
  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
      <PastilleSuivi ligne={ligne} actions={actions} />
      <div className="min-w-48 flex-1">
        <button
          type="button"
          onClick={() => actions.surFiche(ligne)}
          className="cursor-pointer text-left hover:underline"
        >
          <span className="font-medium">{ligne.tranche}</span> ·{" "}
          {ligne.nature ?? "Sans description"}
        </button>
        <RepereDemande ligne={ligne} />
      </div>
      <span className="flex gap-1" role="group" aria-label="Placer dans un trimestre">
        {TRIMESTRES.map((q) => (
          <Button
            key={q}
            size="sm"
            variant="outline"
            disabled={envoi}
            onClick={() => {
              const b = bornesTrimestre(exercice, q);
              void poser(ligne.key, b.debut, b.fin);
            }}
          >
            Q{q}
          </Button>
        ))}
      </span>
      <Input
        type="date"
        aria-label="Début prévu"
        value={debut}
        onChange={(e) => setDebut(e.target.value)}
        className="h-8 w-36"
      />
      <Input
        type="date"
        aria-label="Fin prévue"
        value={fin}
        min={debut || undefined}
        onChange={(e) => setFin(e.target.value)}
        className="h-8 w-36"
      />
      <Button
        size="sm"
        disabled={envoi || (!debut && !fin)}
        onClick={() => void poser(ligne.key, debut || null, fin || null)}
      >
        Poser
      </Button>
    </li>
  );
}
