/** Fiche d'un lieu : secteur, ville, résidence (tranche) ou bâtiment (adresse). */
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ClipboardList, SquarePen, Wrench } from "lucide-react";

import { EtatErreur, EtatVide } from "@/components/commun/Etats";
import { RepereTravaux } from "@/components/commun/RepereTravaux";
import { Segments } from "@/components/commun/Segments";
import CartePatrimoine from "@/components/patrimoine/CartePatrimoine";
import { TravauxList, typeLotLabel } from "@/components/patrimoine/FichesLot";
import LignesLieu from "@/components/patrimoine/LignesLieu";
import DetailLignes, { type Detail } from "@/components/pilotage/DetailLignes";
import Panneau from "@/components/pilotage/Panneau";
import TableauExercices from "@/components/pilotage/TableauExercices";
import { EtiquetteTranche } from "@/components/tranches/EtiquetteTranche";
import { Button } from "@/components/ui/button";
import { entreeDe, type LotItem } from "@/lib/adresses";
import { money0 } from "@/lib/formats";
import type { TravauxScope } from "@/lib/isis/functions";
import {
  lignesDuLieu,
  numeroDe,
  parBatiment,
  resumerLieu,
  type Lieu,
  type VilleArbre,
} from "@/lib/patrimoine.arbre";
import { parExercice, type LigneAnalyse } from "@/lib/pilotage/analyse";
import { cleAdresse, type Repere, type Reperes } from "@/lib/travaux/indicateurs";
import { cleBudget } from "@/lib/travaux/suivi.stats";
import { cn } from "@/lib/utils";

export const VUES_FICHE = ["programmation", "commandes", "budget", "historique"] as const;
export type VueFiche = (typeof VUES_FICHE)[number];

export type InfosTranche = {
  libelle: string | null;
  copro: string | null;
  sousSecteur: string | null;
  cc: string | null;
};

const pluriel = (n: number, s: string) => `${n.toLocaleString("fr-FR")} ${s}${n > 1 ? "s" : ""}`;
const LIEN = "cursor-pointer text-left font-medium text-primary hover:underline";

export default function FichePatrimoine({
  lieu,
  arbre,
  lots,
  lotsTous,
  lignes,
  erreurLignes,
  reperes,
  exercice,
  etiquettes,
  infosTranche,
  vue,
  surVue,
  surChoix,
  surLot,
  surLocataire,
  surTravaux,
  surEtiquette,
  surCommande,
  ariane,
}: {
  lieu: Lieu;
  arbre: VilleArbre[];
  /** Lots du lieu tels qu'affichés, puis tous ses lots, garages compris. */
  lots: LotItem[];
  lotsTous: LotItem[];
  /** Budget et commandes du secteur ; absents pendant le chargement. */
  lignes: LigneAnalyse[] | undefined;
  erreurLignes: unknown;
  reperes: Reperes | undefined;
  exercice: number;
  etiquettes: Record<string, string | null>;
  infosTranche: InfosTranche | undefined;
  vue: VueFiche | undefined;
  surVue: (vue: VueFiche | undefined) => void;
  surChoix: (lieu: Lieu) => void;
  surLot: (code: string) => void;
  surLocataire: (lot: LotItem) => void;
  surTravaux: (scope: TravauxScope) => void;
  surEtiquette: (tranche: string) => void;
  surCommande: (id: string) => void;
  ariane: ReactNode;
}) {
  const { ville, tranche, rue } = lieu;
  const [detail, setDetail] = useState<Detail | null>(null);
  const resume = useMemo(() => resumerLieu(lotsTous), [lotsTous]);
  const rattachees = useMemo(
    () => lignesDuLieu(lignes ?? [], lieu, lotsTous),
    [lignes, lieu, lotsTous],
  );
  // Le budget se suit par tranche : une adresse montre celui de sa tranche.
  const duBudget = useMemo(
    () => (rue ? [...rattachees.directes, ...rattachees.tranche] : rattachees.directes),
    [rue, rattachees],
  );
  const exercices = useMemo(() => parExercice(duBudget), [duBudget]);
  const commandes = rattachees.directes.filter((l) => l.importee);
  const programmation = duBudget.filter((l) => l.annee >= exercice && !l.apart && !!cleBudget(l));

  const titre = rue ? entreeDe(rue) : tranche ? `Tranche ${tranche}` : (ville ?? "Tout le secteur");
  const nature = rue
    ? "Bâtiment"
    : tranche
      ? "Résidence"
      : ville
        ? "Ville"
        : pluriel(arbre.length, "ville");
  const repere: Repere | undefined = rue
    ? reperes?.adresses[cleAdresse(tranche ?? "", rue)]
    : tranche
      ? reperes?.tranches[tranche]
      : ville
        ? reperes?.villes[ville]
        : undefined;
  const scope: TravauxScope | null = rue
    ? { niveau: "adresse", label: `${rue} · ${ville}`, adresse: rue }
    : tranche
      ? { niveau: "tranche", label: `Tranche ${tranche}`, trancheCode: tranche }
      : ville
        ? { niveau: "ville", label: `Ville ${ville}`, ville }
        : null;
  const contenu = rue ? "Logements" : tranche ? "Adresses" : ville ? "Tranches" : "Villes";
  const vueVisible = vue === "historique" && !scope ? undefined : vue;

  const deLAnnee = exercices.find((e) => e.annee === exercice);
  const montant = (n: number | undefined) => (lignes ? money0(n ?? 0) : erreurLignes ? "–" : "…");
  const voirAnnee = (annee: number) =>
    setDetail({
      titre: `${rue ? `Tranche ${tranche}` : titre}, ${annee}`,
      lignes: duBudget.filter((l) => l.annee === annee && !l.apart),
    });
  const engageAdresse = commandes.reduce((s, l) => s + (l.engage ?? 0), 0);

  return (
    <div className="min-w-0 space-y-4">
      <section aria-label={titre} className="overflow-hidden rounded-lg border bg-card">
        <div className="px-4 pb-3 pt-3">
          {ariane}
          <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold leading-7 tracking-tight">
                {titre}
                {tranche && !rue ? <EtiquetteTranche etiquette={etiquettes[tranche]} /> : null}
                <RepereTravaux repere={repere} exercice={exercice} />
              </h2>
              <p className="text-sm text-muted-foreground">
                {[
                  (tranche && !rue && infosTranche?.libelle) || nature,
                  rue ? `Tranche ${tranche}` : null,
                  tranche ? ville : null,
                  lotsTous[0]?.code_postal && ville ? lotsTous[0].code_postal : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {tranche && !rue ? (
                <Button variant="outline" size="sm" onClick={() => surEtiquette(tranche)}>
                  <SquarePen className="size-4" />
                  {etiquettes[tranche] ? "Modifier l'étiquette" : "Ajouter une étiquette"}
                </Button>
              ) : null}
              {ville ? (
                <Button variant="outline" size="sm" asChild>
                  <Link to="/operations" search={{ q: tranche ?? ville }}>
                    <ClipboardList className="size-4" /> Opérations
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-[repeat(5,minmax(0,1fr))] [&>:last-child]:max-sm:col-span-2">
          <Chiffre
            label="Logements"
            valeur={resume.logements.toLocaleString("fr-FR")}
            note={resume.garages ? `et ${pluriel(resume.garages, "garage")}` : undefined}
          />
          {rue ? (
            <Chiffre
              label="Commandes ici"
              valeur={lignes ? commandes.length : "…"}
              note={lignes && commandes.length ? `${money0(engageAdresse)} au total` : undefined}
            />
          ) : (
            <Chiffre
              label="Adresses"
              valeur={resume.adresses.toLocaleString("fr-FR")}
              note={tranche ? undefined : pluriel(resume.tranches, "tranche")}
            />
          )}
          <Chiffre
            label={`Prévu ${exercice}`}
            valeur={montant(deLAnnee?.budget)}
            note={rue ? "sur la tranche" : undefined}
          />
          <Chiffre
            label={`Engagé ${exercice}`}
            valeur={montant(deLAnnee?.engage)}
            danger={!!deLAnnee && deLAnnee.budget > 0 && deLAnnee.engage > deLAnnee.budget}
            note={
              deLAnnee && deLAnnee.budget > 0 && deLAnnee.engage > deLAnnee.budget
                ? `${money0(deLAnnee.engage - deLAnnee.budget)} de dépassement`
                : deLAnnee && deLAnnee.budget > 0
                  ? `${Math.round((deLAnnee.engage / deLAnnee.budget) * 100)} % du prévu`
                  : undefined
            }
          />
          <Chiffre
            label={`Payé ${exercice}`}
            valeur={montant(deLAnnee?.paye)}
            note={
              deLAnnee ? (
                <button type="button" className={LIEN} onClick={() => voirAnnee(exercice)}>
                  Voir le détail
                </button>
              ) : undefined
            }
          />
        </dl>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section
          aria-label="Contenu de la fiche"
          className="min-w-0 overflow-hidden rounded-lg border bg-card"
        >
          <div className="border-b px-4">
            <Segments
              label="Contenu de la fiche"
              variante="onglets"
              className="gap-4"
              valeur={vueVisible ?? "contenu"}
              surChange={(v) => surVue(v === "contenu" ? undefined : (v as VueFiche))}
              options={[
                { valeur: "contenu", label: contenu },
                {
                  valeur: "programmation",
                  label: "Programmation",
                  ...(lignes ? { compte: programmation.length } : {}),
                },
                {
                  valeur: "commandes",
                  label: "Commandes",
                  ...(lignes ? { compte: commandes.length } : {}),
                },
                { valeur: "budget", label: "Budget" },
                ...(scope ? [{ valeur: "historique", label: "Historique" }] : []),
              ]}
            />
          </div>

          {!vueVisible ? (
            lots.length === 0 ? (
              <EtatVide
                className="border-0"
                titre="Aucun lot à afficher"
                texte="Aucun lot ne correspond à ce lieu et à ces filtres."
              />
            ) : (
              <Contenu
                {...{ lieu, arbre, lots, reperes, exercice, etiquettes }}
                {...{ surChoix, surLot, surLocataire, surTravaux, surEtiquette }}
              />
            )
          ) : vueVisible === "historique" && scope ? (
            <div className="p-4">
              {rue ? (
                <p className="mb-3 text-xs text-muted-foreground">
                  Tous les travaux enregistrés sur la tranche {tranche}, cette adresse comprise.
                </p>
              ) : null}
              <TravauxList scope={scope} onOpenCommande={(id) => id && surCommande(id)} />
            </div>
          ) : erreurLignes ? (
            <EtatErreur titre="Impossible de charger les travaux" erreur={erreurLignes} />
          ) : !lignes ? (
            <p className="p-4 text-sm text-muted-foreground">Chargement des travaux…</p>
          ) : vueVisible === "programmation" ? (
            <>
              {rue && programmation.length ? <NoteTranche tranche={tranche} /> : null}
              <LignesLieu
                key={`p-${titre}`}
                mode="programmation"
                lignes={programmation}
                vide={`Aucune ligne programmée à partir de ${exercice}`}
                surCommande={surCommande}
              />
            </>
          ) : vueVisible === "commandes" ? (
            <LignesLieu
              key={`c-${titre}`}
              mode="commandes"
              lignes={commandes}
              vide="Aucune commande rattachée à ce lieu"
              surCommande={surCommande}
            />
          ) : exercices.length ? (
            <>
              {rue ? <NoteTranche tranche={tranche} /> : null}
              <TableauExercices
                exercices={exercices}
                choisie={exercice}
                surAnnee={voirAnnee}
                className="rounded-none border-0"
              />
            </>
          ) : (
            <EtatVide className="border-0" titre="Aucun budget enregistré pour ce lieu" />
          )}
        </section>

        <div className="space-y-4">
          <Panneau titre="Carte">
            <CartePatrimoine
              lots={lots.length && ville ? lotsVille(arbre, ville) : lots}
              lieu={lieu}
              surChoix={surChoix}
            />
          </Panneau>
          <Panneau titre="Caractéristiques">
            <dl className="space-y-2 px-4 py-3 text-sm">
              {tranche ? (
                <>
                  <Ligne label="Chargé de clientèle" valeur={infosTranche?.cc ?? "Non renseigné"} />
                  {infosTranche?.sousSecteur ? (
                    <Ligne label="Sous-secteur" valeur={infosTranche.sousSecteur} />
                  ) : null}
                  {infosTranche?.copro ? (
                    <Ligne label="Copropriété" valeur={infosTranche.copro} />
                  ) : null}
                  {resume.batiments.length ? (
                    <Ligne
                      label={resume.batiments.length > 1 ? "Bâtiments" : "Bâtiment"}
                      valeur={resume.batiments.join(", ")}
                    />
                  ) : null}
                </>
              ) : null}
              <Ligne
                label="Surface moyenne"
                valeur={
                  resume.surface ? `${Math.round(resume.surface.moyenne)} m²` : "Non renseignée"
                }
                note={
                  resume.surface && resume.surface.renseignees < resume.logements
                    ? `sur ${resume.surface.renseignees} logements`
                    : undefined
                }
              />
            </dl>
            <RepartitionDpe dpe={resume.dpe} sans={resume.sansDpe} total={resume.logements} />
          </Panneau>
        </div>
      </div>
      <DetailLignes detail={detail} onFermer={() => setDetail(null)} />
    </div>
  );
}

const lotsVille = (arbre: VilleArbre[], ville: string): LotItem[] =>
  (arbre.find((v) => v.ville === ville)?.tranches ?? []).flatMap((t) =>
    t.rues.flatMap((r) => r.entrees.flatMap((e) => e.lots)),
  );

function NoteTranche({ tranche }: { tranche: string | undefined }) {
  return (
    <p className="border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
      Le budget se suit par tranche : voici celui de toute la tranche {tranche}.
    </p>
  );
}

function Chiffre({
  label,
  valeur,
  note,
  danger = false,
}: {
  label: string;
  valeur: ReactNode;
  note?: ReactNode;
  danger?: boolean;
}) {
  return (
    <div className="bg-card px-4 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>
        <span className={cn("tabnum block text-base font-semibold", danger && "text-destructive")}>
          {valeur}
        </span>
        {note ? <span className="block text-xs text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

function Ligne({
  label,
  valeur,
  note,
}: {
  label: string;
  valeur: string;
  note?: string | undefined;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium">
        {valeur}
        {note ? (
          <span className="block text-xs font-normal text-muted-foreground">{note}</span>
        ) : null}
      </dd>
    </div>
  );
}

/** Une seule teinte : la lettre et le nombre disent la classe, pas la couleur. */
function RepartitionDpe({
  dpe,
  sans,
  total,
}: {
  dpe: { classe: string; nombre: number }[];
  sans: number;
  total: number;
}) {
  if (total === 0) return null;
  const max = Math.max(1, ...dpe.map((d) => d.nombre));
  return (
    <div className="border-t px-4 py-3 text-sm">
      <h3 className="flex justify-between gap-2 text-muted-foreground">
        DPE <span className="text-xs">{sans ? `${pluriel(sans, "logement")} sans DPE` : ""}</span>
      </h3>
      <ul className="mt-2 space-y-1">
        {dpe.map((d) => (
          <li key={d.classe} className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-2">
            <span className="font-semibold">{d.classe}</span>
            <span
              className="h-2 rounded-sm bg-primary/70"
              style={{ width: `${(d.nombre / max) * 100}%` }}
            />
            <span className="tabnum text-right">{d.nombre}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Niveau suivant de l'arborescence : villes, tranches et adresses, adresses, ou logements. */
function Contenu({
  lieu,
  arbre,
  lots,
  reperes,
  exercice,
  etiquettes,
  surChoix,
  surLot,
  surLocataire,
  surTravaux,
  surEtiquette,
}: {
  lieu: Lieu;
  arbre: VilleArbre[];
  lots: LotItem[];
  reperes: Reperes | undefined;
  exercice: number;
  etiquettes: Record<string, string | null>;
  surChoix: (lieu: Lieu) => void;
  surLot: (code: string) => void;
  surLocataire: (lot: LotItem) => void;
  surTravaux: (scope: TravauxScope) => void;
  surEtiquette: (tranche: string) => void;
}) {
  const { ville, tranche, rue } = lieu;
  const travaux = (titre: string, scope: TravauxScope) => (
    <Button
      variant="ghost"
      size="icon"
      className="size-8"
      title={titre}
      aria-label={titre}
      onClick={() => surTravaux(scope)}
    >
      <Wrench className="size-4" />
    </Button>
  );
  const adresse = (code: string, a: string, libelle: string) => (
    <button
      type="button"
      onClick={() => surChoix({ ville, tranche: code, rue: a })}
      className={cn(LIEN, "inline-flex flex-wrap items-center gap-2")}
    >
      {libelle}
      <RepereTravaux repere={reperes?.adresses[cleAdresse(code, a)]} exercice={exercice} />
    </button>
  );
  const travauxAdresse = (a: string) =>
    travaux("Voir les travaux de cette adresse", {
      niveau: "adresse",
      label: `${a} · ${ville}`,
      adresse: a,
    });

  if (rue)
    return (
      <div className="tableau-cadre">
        <table className="tableau">
          <thead>
            <tr>
              <th>Lot</th>
              <th>Étage</th>
              <th>Porte</th>
              <th>Type</th>
              <th className="w-full">Locataire</th>
              <th className="text-right">Travaux</th>
            </tr>
          </thead>
          {parBatiment(lots).map((g) => (
            <tbody key={g.titre}>
              <LigneGroupe colonnes={6} titre={g.titre} note={pluriel(g.lots.length, "lot")} />
              {g.lots.map((l) => (
                <tr key={l.code_patrimoine}>
                  <td className="whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => surLot(l.code_patrimoine)}
                      className={cn(LIEN, "inline-flex items-center gap-2")}
                    >
                      {l.code_patrimoine}
                      <RepereTravaux
                        repere={reperes?.lots[l.code_patrimoine]}
                        exercice={exercice}
                      />
                    </button>
                  </td>
                  <td>{l.etage || "–"}</td>
                  <td>{l.porte || "–"}</td>
                  <td className="whitespace-nowrap text-muted-foreground">
                    {typeLotLabel(l.type_lot)}
                  </td>
                  <td>
                    {l.locataire_nom ? (
                      <button
                        type="button"
                        onClick={() => surLocataire(l)}
                        className="cursor-pointer text-left hover:text-primary hover:underline"
                      >
                        {l.locataire_nom}
                      </button>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className="py-0.5 text-right">
                    {travaux("Voir les travaux du lot", {
                      niveau: "lot",
                      label: `Lot ${l.code_patrimoine}`,
                      lotCode: l.code_patrimoine,
                      trancheCode: l.tranche_code,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    );

  const deVille = arbre.find((v) => v.ville === ville);
  const entete = (premiere: string, seconde?: string) => (
    <thead>
      <tr>
        <th className="w-full">{premiere}</th>
        {seconde ? <th className="text-right">{seconde}</th> : null}
        <th className="text-right">Lots</th>
        <th className="text-right">Travaux</th>
      </tr>
    </thead>
  );

  if (ville && tranche)
    return (
      <div className="tableau-cadre">
        <table className="tableau">
          {entete("Adresse")}
          {(deVille?.tranches.find((t) => t.code === tranche)?.rues ?? []).map((r) => (
            <tbody key={r.rue}>
              {r.entrees.length > 1 ? (
                <LigneGroupe
                  colonnes={3}
                  titre={r.rue}
                  note={`${pluriel(r.entrees.length, "entrée")}, ${pluriel(r.nbLots, "lot")}`}
                />
              ) : null}
              {r.entrees.map((e) => (
                <tr key={e.adresse}>
                  <td className={r.entrees.length > 1 ? "pl-8!" : undefined}>
                    {adresse(
                      tranche,
                      e.adresse,
                      r.entrees.length > 1 ? `Entrée ${numeroDe(e, r.rue)}` : e.libelle,
                    )}
                  </td>
                  <td className="tabnum text-right">{e.lots.length}</td>
                  <td className="py-0.5 text-right">{travauxAdresse(e.adresse)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    );

  if (ville)
    return (
      <div className="tableau-cadre">
        <table className="tableau">
          {entete("Tranche et adresses")}
          {(deVille?.tranches ?? []).map((t) => (
            <tbody key={t.code}>
              <tr className="bg-muted/60">
                <th scope="rowgroup" className="text-left">
                  <span className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => surChoix({ ville, tranche: t.code })}
                      className={LIEN}
                    >
                      Tranche {t.code}
                    </button>
                    <EtiquetteTranche etiquette={etiquettes[t.code]} />
                    <RepereTravaux repere={reperes?.tranches[t.code]} exercice={exercice} />
                    <span className="text-xs font-normal text-muted-foreground">
                      {pluriel(t.nbAdresses, "adresse")}
                    </span>
                  </span>
                </th>
                <td className="tabnum text-right font-medium">{t.nbLots}</td>
                <td className="whitespace-nowrap py-0.5 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    title="Ajouter ou modifier l'étiquette de la tranche"
                    aria-label={`Étiquette de la tranche ${t.code}`}
                    onClick={() => surEtiquette(t.code)}
                  >
                    <SquarePen className="size-4" />
                  </Button>
                  {travaux("Voir les travaux de la tranche", {
                    niveau: "tranche",
                    label: `Tranche ${t.code}`,
                    trancheCode: t.code,
                  })}
                </td>
              </tr>
              {t.rues
                .flatMap((r) => r.entrees)
                .map((e) => (
                  <tr key={e.adresse}>
                    <td className="pl-8!">{adresse(t.code, e.adresse, e.libelle)}</td>
                    <td className="tabnum text-right">{e.lots.length}</td>
                    <td className="py-0.5 text-right">{travauxAdresse(e.adresse)}</td>
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      </div>
    );

  return (
    <div className="tableau-cadre">
      <table className="tableau">
        {entete("Ville", "Tranches")}
        <tbody>
          {arbre.map((v) => (
            <tr key={v.ville}>
              <td>
                <button
                  type="button"
                  onClick={() => surChoix({ ville: v.ville })}
                  className={cn(LIEN, "inline-flex flex-wrap items-center gap-2")}
                >
                  {v.ville}
                  <RepereTravaux repere={reperes?.villes[v.ville]} exercice={exercice} />
                </button>
              </td>
              <td className="tabnum text-right">{v.tranches.length}</td>
              <td className="tabnum text-right">{v.nbLots}</td>
              <td className="py-0.5 text-right">
                {travaux("Voir les travaux de la ville", {
                  niveau: "ville",
                  label: `Ville ${v.ville}`,
                  ville: v.ville,
                })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LigneGroupe({ colonnes, titre, note }: { colonnes: number; titre: string; note: string }) {
  return (
    <tr className="bg-muted/60">
      <th scope="rowgroup" colSpan={colonnes} className="text-left font-medium">
        {titre}
        <span className="ml-2 text-xs font-normal text-muted-foreground">{note}</span>
      </th>
    </tr>
  );
}
