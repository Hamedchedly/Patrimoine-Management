/** Vue d'ensemble de l'accueil : programmation sur 5 ans, statuts, prévu et réel. */
import { useMemo, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";

import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { money0 } from "@/lib/formats";
import { groupeDeLigne } from "@/lib/kanban/lignes";
import { GROUPES_KANBAN } from "@/lib/kanban/view";
import {
  CATEGORIES,
  prevuReelParCorpsEtat,
  programmationSurCinqAns,
  type AnneeProgrammee,
} from "@/lib/pilotage/ensemble";
import type { LigneRegistreAnnuel } from "@/lib/psp/suivi.view";
import { cleBudget, totaliser } from "@/lib/travaux/suivi.stats";

// Trois teintes vérifiées pour le daltonisme (ordre fixe).
const COULEURS = { GE: "#3979c7", GT: "#c98a1e", CP: "#8a5cc2" } as const;

const enMilliers = (v: number) => `${Math.round(v / 1000).toLocaleString("fr-FR")} k€`;

export default function VueDEnsemble({ choix }: { choix: number | undefined }) {
  const { exercice, ops, registre, operations, toutes, lignesRegistre } =
    useLignesOperations(choix);

  const annees = useMemo(() => {
    const debuts = operations.flatMap((o) =>
      o.identite.origine === "psp"
        ? o.programmation.annees.filter((a) => a.montant > 0).map((a) => a.annee)
        : [],
    );
    return debuts.length ? programmationSurCinqAns(operations, Math.min(...debuts)) : [];
  }, [operations]);
  const statuts = useMemo(
    () =>
      GROUPES_KANBAN.map((g) => {
        const lignes = toutes.filter((l) => groupeDeLigne(l) === g.code);
        return {
          ...g,
          nombre: lignes.length,
          montant: lignes.reduce((s, l) => s + (l.montant ?? 0), 0),
        };
      }),
    [toutes],
  );
  const prevuReel = useMemo(
    () => prevuReelParCorpsEtat(lignesRegistre as LigneRegistreAnnuel[]),
    [lignesRegistre],
  );

  if (!ops.data || !registre.data || !exercice) return null;
  const lignes = lignesRegistre as LigneRegistreAnnuel[];
  const total = totaliser(lignes.filter((l) => !!cleBudget(l)));
  const horsProgramme = totaliser(lignes.filter((l) => !cleBudget(l))).engage;
  const maxStatut = Math.max(1, ...statuts.map((s) => s.nombre));
  const maxCorps = Math.max(1, ...prevuReel.map((l) => Math.max(l.prevu, l.engage)));

  return (
    <section aria-label="Vue d'ensemble" className="space-y-3">
      <h2 className="text-base font-semibold">Vue d'ensemble</h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[3fr_2fr]">
        <Bloc titre="Programmation sur 5 ans">
          {annees.length ? (
            <Colonnes annees={annees} />
          ) : (
            <p className="text-sm text-muted-foreground">Aucune programmation enregistrée.</p>
          )}
        </Bloc>
        <Bloc titre={`Opérations ${exercice} par statut`}>
          <ul className="space-y-1">
            {statuts.map((s) => (
              <li key={s.code}>
                <Link
                  to="/operations"
                  search={{ exercice, etat: s.code }}
                  className="block rounded-md px-1 py-1.5 hover:bg-muted"
                >
                  <span className="flex justify-between gap-2 text-sm">
                    <span>{s.label}</span>
                    <span className="tabnum text-muted-foreground">
                      <span className="font-semibold text-foreground">{s.nombre}</span> ·{" "}
                      {money0(s.montant)}
                    </span>
                  </span>
                  <span className="mt-1 block h-2 rounded-r bg-muted" aria-hidden>
                    <span
                      className="block h-2 rounded-r bg-primary"
                      style={{ width: `${(s.nombre / maxStatut) * 100}%` }}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bloc>
      </div>
      <Bloc
        titre={`Prévu et réel ${exercice}`}
        aside={`Prévu ${money0(total.budget)} · Engagé ${money0(total.engage)} · Facturé ${money0(total.facture)}${horsProgramme > 0 ? ` · Hors programme ${money0(horsProgramme)}` : ""}`}
      >
        {prevuReel.length === 0 ? (
          <p className="text-sm text-muted-foreground">Rien de prévu ni d'engagé.</p>
        ) : (
          <>
            <p className="mb-2 flex gap-4 text-xs text-muted-foreground">
              <Legende couleur="var(--border)" texte="Prévu" />
              <Legende couleur="var(--primary)" texte="Engagé" />
              <Legende couleur="var(--destructive)" texte="Au-delà du prévu" />
            </p>
            <ul className="grid grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
              {prevuReel.map((l) => {
                const dans = Math.min(l.engage, l.prevu);
                const audela = Math.max(0, l.engage - l.prevu);
                return (
                  <li
                    key={l.libelle}
                    title={`Prévu ${money0(l.prevu)}, engagé ${money0(l.engage)}`}
                  >
                    <span className="flex justify-between gap-2 text-sm">
                      <span className="truncate">{l.libelle}</span>
                      <span className="tabnum shrink-0 text-xs text-muted-foreground">
                        {money0(l.engage)} sur {money0(l.prevu)}
                      </span>
                    </span>
                    <span className="relative mt-1 block h-2.5" aria-hidden>
                      <span
                        className="absolute inset-y-0 left-0 rounded-r bg-border"
                        style={{ width: `${(l.prevu / maxCorps) * 100}%` }}
                      />
                      <span
                        className="absolute inset-y-0.5 left-0 bg-primary"
                        style={{ width: `${(dans / maxCorps) * 100}%` }}
                      />
                      {audela > 0 ? (
                        <span
                          className="absolute inset-y-0.5 rounded-r bg-destructive"
                          style={{
                            left: `${(l.prevu / maxCorps) * 100}%`,
                            width: `${(audela / maxCorps) * 100}%`,
                          }}
                        />
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Bloc>
    </section>
  );
}

function Colonnes({ annees }: { annees: AnneeProgrammee[] }) {
  const max = Math.max(1, ...annees.map((a) => a.total));
  return (
    <>
      <p className="mb-3 flex gap-4 text-xs text-muted-foreground">
        {CATEGORIES.map((c) => (
          <Legende key={c} couleur={COULEURS[c]} texte={c} />
        ))}
      </p>
      <div className="flex h-48 items-end gap-3 border-b" aria-hidden>
        {annees.map((a) => (
          <div key={a.annee} className="flex h-full flex-1 flex-col items-center justify-end">
            <span className="tabnum mb-1 text-xs font-medium">{enMilliers(a.total)}</span>
            <div
              className="flex w-full max-w-14 flex-col-reverse gap-0.5"
              style={{ height: `${(a.total / max) * 85}%` }}
            >
              {CATEGORIES.map((c) =>
                a[c] > 0 ? (
                  <div
                    key={c}
                    title={`${a.annee}, ${c} : ${money0(a[c])}`}
                    className="min-h-0 last:rounded-t"
                    style={{ flexGrow: a[c], flexBasis: 0, backgroundColor: COULEURS[c] }}
                  />
                ) : null,
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-3 text-center text-xs text-muted-foreground" aria-hidden>
        {annees.map((a) => (
          <span key={a.annee} className="flex-1">
            {a.annee}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>Montants programmés par année et par catégorie</caption>
          <thead>
            <tr>
              <th>Année</th>
              {CATEGORIES.map((c) => (
                <th key={c}>{c}</th>
              ))}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {annees.map((a) => (
              <tr key={a.annee}>
                <th>{a.annee}</th>
                {CATEGORIES.map((c) => (
                  <td key={c}>{money0(a[c])}</td>
                ))}
                <td>{money0(a.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Legende({ couleur, texte }: { couleur: string; texte: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ backgroundColor: couleur }} aria-hidden />
      {texte}
    </span>
  );
}

function Bloc({ titre, aside, children }: { titre: string; aside?: string; children: ReactNode }) {
  return (
    <article className="relative rounded-xl border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{titre}</h3>
        {aside ? <span className="tabnum text-xs text-muted-foreground">{aside}</span> : null}
      </header>
      {children}
    </article>
  );
}
