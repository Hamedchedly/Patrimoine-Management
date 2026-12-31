/**
 * Accueil et Budgets : le budget de l'exercice en un seul panneau. À gauche ce qui reste disponible, à droite
 * la répartition ; chaque ligne ouvre les travaux qui la composent.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import DetailLignes, { type Detail } from "@/components/pilotage/DetailLignes";
import { LIEN_PANNEAU } from "@/components/pilotage/Panneau";
import { useIndices } from "@/components/pilotage/useIndices";
import { EtatChargement, EtatErreur } from "@/components/commun/Etats";
import { money0 } from "@/lib/formats";
import type { Avancement } from "@/lib/pilotage/analyse";
import { part } from "@/lib/pilotage/indices";
import { cn } from "@/lib/utils";

function Jauge({ n, haute }: { n: Avancement; haute?: boolean }) {
  // Au-delà du budget, la barre entière représente l'engagé et le trait marque le budget.
  const base = Math.max(n.budget, n.engage);
  const large = (v: number) => `${base > 0 ? Math.min(100, (v / base) * 100) : 0}%`;
  return (
    <span
      className={cn("relative block overflow-hidden rounded-sm bg-muted", haute ? "h-3" : "h-2")}
      aria-hidden
    >
      <span
        className="absolute inset-y-0 left-0 bg-primary/40"
        style={{ width: large(Math.min(n.engage, n.budget)) }}
      />
      {n.depassement > 0 ? (
        <span
          className="absolute inset-y-0 right-0 bg-destructive/70"
          style={{ width: large(n.depassement) }}
        />
      ) : null}
      <span className="absolute inset-y-0 left-0 bg-primary" style={{ width: large(n.paye) }} />
    </span>
  );
}

const Legende = ({ classe, texte }: { classe: string; texte: string }) => (
  <span className="flex items-center gap-1.5">
    <span className={cn("size-2 rounded-[2px]", classe)} aria-hidden /> {texte}
  </span>
);

export default function BandeauFinancier({
  annee,
  lien = true,
}: {
  annee: number | undefined;
  /** Faux sur la page Budgets, où le lien ramènerait au même endroit. */
  lien?: boolean;
}) {
  const { pret, erreur, exercice, de } = useIndices(annee);
  const [detail, setDetail] = useState<Detail | null>(null);
  if (erreur) return <EtatErreur titre="Budget indisponible" erreur={erreur} />;
  if (!pret || !exercice) return <EtatChargement libelle="Calcul du budget…" lignes={4} />;
  const i = de(exercice);
  const total = i.natures[0]!;
  const depasse = total.depassement > 0;
  const chiffres = [
    { label: "Budget", valeur: total.budget, note: null },
    { label: "Engagé", valeur: total.engage, note: `${part(total.engage, total.budget)} %` },
    { label: "Facturé", valeur: total.paye, note: `${part(total.paye, total.budget)} %` },
    { label: "Reste à facturer", valeur: total.aFacturer, note: null },
  ];
  const ouvrir = (titre: string, lignes: Detail["lignes"]) =>
    setDetail({ titre: `${titre} ${exercice}`, lignes });
  const ligne = "cursor-pointer border-t transition-colors hover:bg-muted/60";
  const nom =
    "whitespace-nowrap text-left font-medium underline-offset-4 hover:underline focus-visible:underline";

  return (
    <section
      aria-label={`Budget ${exercice}`}
      className="overflow-hidden rounded-lg border bg-card xl:grid xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      <div className="flex flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {depasse ? "Budget dépassé" : "Budget disponible"} {exercice}
          </h2>
          {lien ? (
            <Link
              to="/dashboard-travaux"
              search={{ commande: undefined, de: exercice, a: exercice }}
              className={cn(LIEN_PANNEAU, "inline-flex items-center gap-1")}
            >
              Ouvrir Budgets <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => ouvrir("Tout le budget", total.lignes)}
          className="group mt-2 cursor-pointer text-left"
        >
          <span
            className={cn(
              "tabnum block text-4xl font-semibold tracking-tight underline-offset-4 group-hover:underline",
              depasse && "text-destructive",
            )}
          >
            {money0(depasse ? total.depassement : total.aCommander)}
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            {depasse
              ? `engagés au-delà du budget (${part(total.engage, total.budget)} % engagé)`
              : `à engager, soit ${part(total.aCommander, total.budget)} % du budget`}
          </span>
        </button>
        <div className="mt-4">
          <Jauge n={total} haute />
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <Legende classe="bg-primary" texte="Facturé" />
            <Legende classe="bg-primary/40" texte="Engagé" />
            {depasse ? <Legende classe="bg-destructive/70" texte="Au-delà du budget" /> : null}
            {!depasse ? <Legende classe="bg-muted ring-1 ring-border" texte="Disponible" /> : null}
          </p>
        </div>
        <dl className="mt-auto grid grid-cols-2 gap-x-4 gap-y-3 pt-5">
          {chiffres.map((c) => (
            <div key={c.label}>
              <dt className="text-xs text-muted-foreground">{c.label}</dt>
              <dd className="tabnum text-base font-semibold">
                {money0(c.valeur)}
                {c.note ? (
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">{c.note}</span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="overflow-x-auto border-t xl:border-l xl:border-t-0">
        <table className="h-full w-full text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground [&_th]:h-10 [&_th]:whitespace-nowrap [&_th]:font-medium">
              <th scope="col" className="pl-5 text-left">
                Nature
              </th>
              <th scope="col" className="hidden px-3 text-right sm:table-cell">
                Budget
              </th>
              <th scope="col" className="hidden w-[24%] px-3 text-left sm:table-cell">
                Avancement
              </th>
              <th scope="col" className="px-3 text-right">
                Engagé
              </th>
              <th scope="col" className="pr-5 text-right">
                Disponible
              </th>
            </tr>
          </thead>
          <tbody className="[&_td]:h-12 [&_td]:align-middle">
            {i.natures.slice(1).map((n) => (
              <tr key={n.code} className={ligne} onClick={() => ouvrir(n.code, n.lignes)}>
                <td className="pl-5">
                  <button type="button" className={nom}>
                    {n.code}
                  </button>
                </td>
                <td className="tabnum hidden whitespace-nowrap px-3 text-right sm:table-cell">
                  {money0(n.budget)}
                </td>
                <td className="hidden px-3 sm:table-cell">
                  <Jauge n={n} />
                </td>
                <td className="tabnum whitespace-nowrap px-3 text-right">
                  {money0(n.engage)}
                  <span className="ml-2 inline-block w-11 text-xs text-muted-foreground">
                    {part(n.engage, n.budget)} %
                  </span>
                </td>
                <td
                  className={cn(
                    "tabnum whitespace-nowrap pr-5 text-right font-semibold",
                    n.depassement > 0 && "text-destructive",
                  )}
                >
                  {n.depassement > 0 ? `− ${money0(n.depassement)}` : money0(n.aCommander)}
                </td>
              </tr>
            ))}
            <tr className={ligne} onClick={() => ouvrir("Hors Prog", i.horsProg.lignes)}>
              <td className="pl-5">
                <button type="button" className={nom}>
                  Hors Prog
                </button>
              </td>
              <td colSpan={2} className="hidden px-3 text-xs text-muted-foreground sm:table-cell">
                {i.horsProg.reports
                  ? `Dont ${money0(i.horsProg.reports)} de reports, sans ligne budget`
                  : "Commandes sans ligne budget"}
              </td>
              <td className="tabnum whitespace-nowrap px-3 text-right">
                {money0(i.horsProg.montant)}
                <span className="ml-2 inline-block w-11 text-xs text-muted-foreground">
                  {part(i.horsProg.montant, i.budget)} %
                </span>
              </td>
              <td className="pr-5 text-right text-muted-foreground">
                <span className="sr-only">Sans objet</span>
                <span aria-hidden>–</span>
              </td>
            </tr>
            <tr className="border-t transition-colors hover:bg-muted/60">
              <td className="pl-5">
                <Link to="/factures" className={nom}>
                  Syndic et copro
                </Link>
              </td>
              <td colSpan={2} className="hidden px-3 text-xs text-muted-foreground sm:table-cell">
                {i.syndic.factures ? (
                  `Appels de fonds, ${i.syndic.factures} facture${i.syndic.factures > 1 ? "s" : ""}`
                ) : (
                  <Link
                    to="/fournisseurs"
                    search={{ vue: "factures" }}
                    className="text-primary hover:underline"
                  >
                    Aucun syndic repéré : les cocher dans Fournisseurs
                  </Link>
                )}
              </td>
              <td className="tabnum whitespace-nowrap px-3 text-right">
                {money0(i.syndic.montant)}
                <span className="ml-2 inline-block w-11 text-xs text-muted-foreground">
                  {part(i.syndic.montant, i.budget)} %
                </span>
              </td>
              <td className="pr-5 text-right text-muted-foreground">
                <span className="sr-only">Sans objet</span>
                <span aria-hidden>–</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <DetailLignes detail={detail} onFermer={() => setDetail(null)} />
    </section>
  );
}
