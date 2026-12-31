/** Courriers au chargé de clientèle de chaque sous-secteur. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Mail } from "lucide-react";
import { toast } from "sonner";

import PageHeader, { LARGEUR_PAGE } from "@/components/PageHeader";
import { ParametresDialog } from "@/components/ParametresDialog";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { Button } from "@/components/ui/button";
import { exerciceCourant } from "@/lib/dates";
import {
  lienCourrier,
  texteCourrier,
  type Destinataires,
  type LigneCourrier,
} from "@/lib/pilotage/courriers";
import { getDestinataires } from "@/lib/pilotage/courriers.functions";
import { getPspChargesClientele } from "@/lib/psp/prep.data.functions";
import { datesDe } from "@/lib/pilotage/pastille";
import { cn } from "@/lib/utils";
import type { LigneRegistreAnnuel } from "@/lib/psp/suivi.view";

export const Route = createFileRoute("/courriers")({
  head: () => ({ meta: [{ title: "Courriers · Patrimoine S11" }] }),
  component: CourriersPage,
});

const CLE = ["destinataires"] as const;

function CourriersPage() {
  const courant = exerciceCourant();
  const [annee, setAnnee] = useState(courant);
  const { ops, registre, toutes, lignesRegistre, planningParOp, pastilles } =
    useLignesOperations(annee);
  const lire = useServerFn(getDestinataires);
  const destinataires = useQuery({ queryKey: CLE, queryFn: () => lire(), retry: false });
  const lireCharges = useServerFn(getPspChargesClientele);
  const charges = useQuery({ queryKey: ["charges-clientele"], queryFn: () => lireCharges() });
  const nomParSousSecteur = new Map(
    (charges.data ?? []).filter((c) => c.actif).map((c) => [c.sous_secteur, c.charge_clientele]),
  );
  const queryClient = useQueryClient();
  const [parametres, setParametres] = useState(false);
  const [choix, setChoix] = useState<string | null>(null);

  const lignes = useMemo(() => {
    const parTranche = new Map(
      (lignesRegistre as LigneRegistreAnnuel[]).map((l) => [l.tranche, l.sous_secteur]),
    );
    return toutes.map((l) => {
      const dates = datesDe(l, planningParOp.get(l.key));
      return {
        ligne: l,
        sousSecteur: parTranche.get(l.tranche) || "Non renseigné",
        cc: l.cc,
        tranche: l.tranche,
        adresse: l.adresse,
        ville: l.ville,
        nature: l.nature,
        debut: dates?.debut ?? null,
        fin: dates?.fin ?? null,
      };
    });
  }, [toutes, lignesRegistre, planningParOp]);
  const groupes = useMemo(() => {
    const m = new Map<string, LigneCourrier[]>();
    // Ni les travaux réalisés, ni les non réalisés ne sont à annoncer.
    for (const l of lignes) {
      const c = pastilles.get(l.ligne.key)?.couleur;
      if (c === "bleu" || c === "gris" || c === "violet" || c === "vide") continue;
      m.set(l.sousSecteur, [...(m.get(l.sousSecteur) ?? []), l]);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0], "fr", { numeric: true }));
  }, [lignes, pastilles]);

  const erreur = ops.error ?? registre.error;
  const parSousSecteur = new Map((destinataires.data ?? []).map((d) => [d.sous_secteur, d]));

  const courrier = groupes.find(([k]) => k === choix) ?? groupes[0];

  return (
    <div className="pb-12">
      <PageHeader
        largeur="large"
        title="Courriers"
        subtitle="Un courrier par sous-secteur. Il s'ouvre dans votre messagerie : rien ne part sans vous."
      >
        <Segments
          label="Année"
          valeur={String(annee)}
          surChange={(v) => setAnnee(Number(v))}
          options={[courant - 1, courant, courant + 1].map((a) => ({
            valeur: String(a),
            label: String(a),
          }))}
        />
      </PageHeader>
      <main className={cn(LARGEUR_PAGE.large, "py-4")}>
        {erreur || destinataires.error ? (
          <EtatErreur erreur={erreur ?? destinataires.error} />
        ) : !ops.data || !registre.data || !destinataires.data ? (
          <EtatChargement libelle="Préparation des courriers…" lignes={4} />
        ) : groupes.length === 0 ? (
          <EtatVide titre="Rien à annoncer" texte={`Aucun travail à venir en ${annee}.`} />
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[17rem_minmax(0,1fr)]">
            <nav
              aria-label="Sous-secteurs"
              className="flex gap-1 overflow-x-auto rounded-lg border bg-card p-1.5 md:sticky md:top-16 md:flex-col"
            >
              {groupes.map(([sousSecteur, liste]) => {
                const nom = nomParSousSecteur.get(sousSecteur) ?? liste.find((l) => l.cc)?.cc;
                const choisi = sousSecteur === courrier?.[0];
                return (
                  <button
                    key={sousSecteur}
                    type="button"
                    aria-pressed={choisi}
                    onClick={() => setChoix(sousSecteur)}
                    className={cn(
                      "min-w-48 shrink-0 cursor-pointer rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                      choisi ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                    )}
                  >
                    <span className="flex justify-between gap-2 font-medium">
                      Sous-secteur {sousSecteur}
                      <span className="tabnum text-xs font-normal text-muted-foreground">
                        {liste.length} travaux
                      </span>
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {nom ?? "Chargé de clientèle à renseigner"}
                    </span>
                    {parSousSecteur.get(sousSecteur)?.charge_email ? null : (
                      <span className="block text-xs font-medium text-warning-text">
                        E-mail à saisir
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            {courrier ? (
              <Courrier
                annee={annee}
                sousSecteur={courrier[0]}
                lignes={courrier[1]}
                destinataires={parSousSecteur.get(courrier[0])}
                nom={nomParSousSecteur.get(courrier[0]) ?? null}
                surModifier={() => setParametres(true)}
              />
            ) : null}
          </div>
        )}
      </main>
      {parametres ? (
        <ParametresDialog
          open
          onClose={() => {
            setParametres(false);
            void queryClient.invalidateQueries({ queryKey: ["charges-clientele"] });
          }}
        />
      ) : null}
    </div>
  );
}

function Courrier({
  annee,
  sousSecteur,
  lignes,
  destinataires,
  nom,
  surModifier,
}: {
  annee: number;
  sousSecteur: string;
  lignes: LigneCourrier[];
  destinataires: Destinataires | undefined;
  nom: string | null;
  surModifier: () => void;
}) {
  const valeurs = {
    sous_secteur: sousSecteur,
    charge_nom: nom ?? lignes.find((l) => l.cc)?.cc ?? null,
    charge_email: destinataires?.charge_email ?? null,
    responsable_nom: destinataires?.responsable_nom ?? null,
    responsable_email: destinataires?.responsable_email ?? null,
  };
  const { sujet, corps } = texteCourrier(annee, sousSecteur, valeurs.charge_nom, lignes);
  const lien = lienCourrier(valeurs, sujet, corps);
  return (
    <section
      aria-label={`Sous-secteur ${sousSecteur}`}
      className="min-w-0 overflow-hidden rounded-lg border bg-card"
    >
      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <h2 className="mr-auto text-sm font-semibold">
          Sous-secteur {sousSecteur} · {lignes.length} travaux
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void navigator.clipboard.writeText(corps).then(() => toast.success("Texte copié."))
          }
        >
          <Copy className="size-4" /> Copier le texte
        </Button>
        <Button asChild size="sm">
          <a href={lien.href}>
            <Mail className="size-4" /> Ouvrir le courrier
          </a>
        </Button>
      </header>
      <dl className="grid grid-cols-[4rem_minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-b px-4 py-3 text-sm">
        <dt className="text-muted-foreground">À</dt>
        <dd>
          <Personne nom={valeurs.charge_nom} email={valeurs.charge_email} />
        </dd>
        <button
          type="button"
          onClick={surModifier}
          className="cursor-pointer font-medium text-primary hover:underline"
        >
          Modifier
        </button>
        <dt className="text-muted-foreground">Copie</dt>
        <dd className="col-span-2">
          <Personne nom={valeurs.responsable_nom} email={valeurs.responsable_email} />
        </dd>
        <dt className="text-muted-foreground">Objet</dt>
        <dd className="col-span-2">{sujet}</dd>
      </dl>
      {!lien.complet ? (
        <p className="border-b bg-warning/10 px-4 py-2 text-sm">
          La liste est longue : copiez le texte, puis collez-le dans le courrier ouvert.
        </p>
      ) : null}
      <pre className="whitespace-pre-wrap px-4 py-4 font-sans text-sm leading-relaxed">{corps}</pre>
    </section>
  );
}

function Personne({ nom, email }: { nom: string | null; email: string | null }) {
  return (
    <span className="font-medium">
      {nom ?? "à renseigner"}
      <span className="font-normal text-muted-foreground"> ({email ?? "e-mail à saisir"})</span>
    </span>
  );
}
