/** Courriers au chargé de clientèle de chaque sous-secteur. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Mail } from "lucide-react";
import { toast } from "sonner";

import PageHeader from "@/components/PageHeader";
import { ParametresDialog } from "@/components/ParametresDialog";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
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

  return (
    <div className="pb-12">
      <PageHeader
        title="Courriers"
        subtitle="Un courrier par sous-secteur, au chargé de clientèle avec sa responsable en copie. Il s'ouvre dans votre messagerie : rien ne part sans vous."
      >
        <select
          aria-label="Année"
          className="h-9 rounded-md border bg-card px-2 text-sm"
          value={annee}
          onChange={(e) => setAnnee(Number(e.target.value))}
        >
          {[courant - 1, courant, courant + 1].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </PageHeader>
      <main className="w-full space-y-4 px-4 py-6 sm:px-6">
        {erreur || destinataires.error ? (
          <EtatErreur erreur={erreur ?? destinataires.error} />
        ) : !ops.data || !registre.data || !destinataires.data ? (
          <EtatChargement libelle="Préparation des courriers…" lignes={4} />
        ) : groupes.length === 0 ? (
          <EtatVide titre="Rien à annoncer" texte={`Aucun travail à venir en ${annee}.`} />
        ) : (
          groupes.map(([sousSecteur, liste]) => (
            <Courrier
              key={`${sousSecteur}-${parSousSecteur.has(sousSecteur)}`}
              annee={annee}
              sousSecteur={sousSecteur}
              lignes={liste}
              destinataires={parSousSecteur.get(sousSecteur)}
              nom={nomParSousSecteur.get(sousSecteur) ?? null}
              surModifier={() => setParametres(true)}
            />
          ))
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
    <section aria-label={`Sous-secteur ${sousSecteur}`} className="rounded-lg border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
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
      <p className="text-sm">
        À : <Personne nom={valeurs.charge_nom} email={valeurs.charge_email} />. Copie :{" "}
        <Personne nom={valeurs.responsable_nom} email={valeurs.responsable_email} />.{" "}
        <button
          type="button"
          onClick={surModifier}
          className="cursor-pointer underline underline-offset-2"
        >
          Modifier
        </button>
      </p>
      {!lien.complet ? (
        <p className="mt-2 text-xs text-muted-foreground">
          La liste est longue : copiez le texte, puis collez-le dans le courrier ouvert.
        </p>
      ) : null}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Lire le courrier</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-md bg-muted p-3 font-sans text-sm">
          {corps}
        </pre>
      </details>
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
