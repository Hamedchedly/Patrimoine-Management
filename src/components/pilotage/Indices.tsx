/** Indices de l'exercice : engagé, payé et restant par nature, hors programme et syndic. */
import { useState } from "react";
import { Link } from "@tanstack/react-router";

import DetailLignes, { type Detail } from "@/components/pilotage/DetailLignes";
import { EtatChargement, EtatErreur } from "@/components/commun/Etats";
import { money0 } from "@/lib/formats";
import { part } from "@/lib/pilotage/indices";
import { useIndices } from "@/components/pilotage/useIndices";

export default function IndicesExercice({
  annee,
  versBudget,
}: {
  annee: number | undefined;
  /** Accueil : chaque chiffre mène à la page Budget. Sinon il ouvre ses lignes. */
  versBudget?: boolean;
}) {
  const { pret, erreur, exercice, de } = useIndices(annee);
  const [detail, setDetail] = useState<Detail | null>(null);
  if (erreur) return <EtatErreur titre="Indices indisponibles" erreur={erreur} />;
  if (!pret || !exercice) return <EtatChargement libelle="Calcul des indices…" lignes={3} />;
  const i = de(exercice);
  const carte =
    "block rounded-lg border bg-card p-3 text-left hover:border-primary cursor-pointer w-full";

  const ouvrir = (
    contenu: React.ReactNode,
    titre: string,
    lignes: Detail["lignes"],
    cle: string,
  ) =>
    versBudget ? (
      <Link
        key={cle}
        to="/dashboard-travaux"
        search={{ commande: undefined, de: exercice, a: exercice }}
        className={carte}
      >
        {contenu}
      </Link>
    ) : (
      <button
        key={cle}
        type="button"
        className={carte}
        onClick={() => setDetail({ titre, lignes })}
      >
        {contenu}
      </button>
    );

  return (
    <section aria-label={`Indices ${exercice}`} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Engagement du budget {exercice}</h2>
        <p className="flex gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-primary" aria-hidden /> Payé
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-primary/45" aria-hidden /> Engagé
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-muted" aria-hidden /> Restant
          </span>
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {i.natures.map((n) =>
          ouvrir(
            <>
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">
                  {n.code === "Total" ? "Budget global" : n.code}
                </span>
                <span className="tabnum text-xs text-muted-foreground">{money0(n.budget)}</span>
              </span>
              <span className="tabnum mt-1 block text-2xl font-semibold">
                {part(n.engage, n.budget)} %
                <span className="ml-1 text-xs font-normal text-muted-foreground">engagé</span>
              </span>
              <span className="relative mt-1 block h-2.5 rounded bg-muted" aria-hidden>
                <span
                  className="absolute inset-y-0 left-0 rounded bg-primary/45"
                  style={{ width: `${Math.min(100, part(n.engage, n.budget))}%` }}
                />
                <span
                  className="absolute inset-y-0 left-0 rounded bg-primary"
                  style={{ width: `${Math.min(100, part(n.paye, n.budget))}%` }}
                />
              </span>
              <span className="tabnum mt-2 grid grid-cols-3 gap-1 text-xs">
                {(
                  [
                    ["Engagé", n.engage],
                    ["Payé", n.paye],
                    [n.depassement ? "Dépassé" : "Restant", n.depassement || n.aCommander],
                  ] as const
                ).map(([libelle, montant]) => (
                  <span key={libelle}>
                    <span className="block text-muted-foreground">
                      {libelle} {part(montant, n.budget)} %
                    </span>
                    {money0(montant)}
                  </span>
                ))}
              </span>
            </>,
            `${n.code === "Total" ? "Tout le budget" : n.code} ${exercice}`,
            n.lignes,
            n.code,
          ),
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {ouvrir(
          <>
            <span className="text-sm font-semibold">Hors Prog</span>
            <span className="tabnum ml-3 text-xl font-semibold">
              {part(i.horsProg.montant, i.budget)} %
            </span>
            <span className="tabnum block text-xs text-muted-foreground">
              {money0(i.horsProg.montant)} engagés rapportés au budget
              {i.horsProg.reports ? `, dont ${money0(i.horsProg.reports)} de reports` : ""}
            </span>
          </>,
          `Hors Prog ${exercice}`,
          i.horsProg.lignes,
          "hors",
        )}
        <Link to="/factures" className={carte}>
          <span className="text-sm font-semibold">Syndic et copro (appels de fonds)</span>
          <span className="tabnum ml-3 text-xl font-semibold">
            {part(i.syndic.montant, i.budget)} %
          </span>
          <span className="tabnum block text-xs text-muted-foreground">
            {money0(i.syndic.montant)} sur {i.syndic.factures} facture(s), rapportés au budget
          </span>
        </Link>
      </div>
      <DetailLignes detail={detail} onFermer={() => setDetail(null)} />
    </section>
  );
}
