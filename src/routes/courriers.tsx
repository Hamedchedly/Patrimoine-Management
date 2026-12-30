/** Courriers au chargé de clientèle de chaque sous-secteur, et bilan de l'année à exporter. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Download, Mail } from "lucide-react";
import { toast } from "sonner";

import PageHeader from "@/components/PageHeader";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { useLignesOperations } from "@/components/operations/useLignesOperations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exerciceCourant } from "@/lib/dates";
import { messageErreur } from "@/lib/erreurs";
import {
  lienCourrier,
  texteCourrier,
  type Destinataires,
  type LigneCourrier,
} from "@/lib/pilotage/courriers";
import { enregistrerDestinataires, getDestinataires } from "@/lib/pilotage/courriers.functions";
import { datesDe, PASTILLES } from "@/lib/pilotage/pastille";
import type { LigneRegistreAnnuel } from "@/lib/psp/suivi.view";
import { chargerXlsx } from "@/lib/xlsx";

export const Route = createFileRoute("/courriers")({
  head: () => ({ meta: [{ title: "Courriers et bilan · Patrimoine S11" }] }),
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
    // Les travaux déjà réalisés ne sont plus à annoncer.
    for (const l of lignes) {
      const c = pastilles.get(l.ligne.key)?.couleur;
      if (c === "bleu" || c === "gris") continue;
      m.set(l.sousSecteur, [...(m.get(l.sousSecteur) ?? []), l]);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0], "fr", { numeric: true }));
  }, [lignes, pastilles]);

  const exporter = async () => {
    const XLSX = await chargerXlsx();
    const entetes = [
      "Sous-secteur",
      "Chargé de clientèle",
      "Tranche",
      "Adresse",
      "Ville",
      "Travaux",
      "Ligne budget",
      "Budget",
      "Entreprise",
      "N° commande",
      "Engagé",
      "Payé",
      "Suivi",
      "Début",
      "Fin",
    ];
    const feuille = XLSX.utils.aoa_to_sheet([
      entetes,
      ...lignes.map(({ ligne: l, ...x }) => [
        x.sousSecteur,
        x.cc,
        x.tranche,
        x.adresse,
        x.ville,
        x.nature,
        l.ligne_budget,
        l.montant,
        l.entreprise,
        l.numero,
        l.engage,
        l.paye,
        PASTILLES.find((p) => p.code === pastilles.get(l.key)?.couleur)?.label,
        x.debut,
        x.fin,
      ]),
    ]);
    feuille["!autofilter"] = { ref: `A1:O${lignes.length + 1}` };
    feuille["!cols"] = entetes.map((e) => ({ wch: Math.max(14, e.length + 2) }));
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, feuille, `Bilan ${annee}`);
    XLSX.writeFile(classeur, `bilan-travaux-${annee}.xlsx`);
  };

  const erreur = ops.error ?? registre.error;
  const parSousSecteur = new Map((destinataires.data ?? []).map((d) => [d.sous_secteur, d]));

  return (
    <div className="pb-12">
      <PageHeader
        title="Courriers et bilan"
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
        <Button disabled={lignes.length === 0} onClick={() => void exporter()}>
          <Download className="size-4" /> Exporter le bilan {annee}
        </Button>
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
            />
          ))
        )}
      </main>
    </div>
  );
}

const CHAMPS = [
  ["charge_nom", "Chargé de clientèle", "text"],
  ["charge_email", "Son e-mail", "email"],
  ["responsable_nom", "Responsable", "text"],
  ["responsable_email", "E-mail de la responsable", "email"],
] as const;

function Courrier({
  annee,
  sousSecteur,
  lignes,
  destinataires,
}: {
  annee: number;
  sousSecteur: string;
  lignes: LigneCourrier[];
  destinataires: Destinataires | undefined;
}) {
  const queryClient = useQueryClient();
  const enregistrer = useServerFn(enregistrerDestinataires);
  const [champs, setChamps] = useState({
    charge_nom: destinataires?.charge_nom ?? lignes.find((l) => l.cc)?.cc ?? "",
    charge_email: destinataires?.charge_email ?? "",
    responsable_nom: destinataires?.responsable_nom ?? "",
    responsable_email: destinataires?.responsable_email ?? "",
  });
  const valeurs = {
    sous_secteur: sousSecteur,
    charge_nom: champs.charge_nom.trim() || null,
    charge_email: champs.charge_email.trim() || null,
    responsable_nom: champs.responsable_nom.trim() || null,
    responsable_email: champs.responsable_email.trim() || null,
  };
  const { sujet, corps } = texteCourrier(annee, sousSecteur, valeurs.charge_nom, lignes);
  const lien = lienCourrier(valeurs, sujet, corps);
  const sauver = async () => {
    try {
      await enregistrer({ data: valeurs });
      await queryClient.invalidateQueries({ queryKey: CLE });
      toast.success("Destinataires enregistrés.");
    } catch (e) {
      toast.error(messageErreur(e).texte);
    }
  };
  return (
    <section aria-label={`Sous-secteur ${sousSecteur}`} className="rounded-xl border bg-card p-4">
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
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto]">
        {CHAMPS.map(([cle, libelle, type]) => (
          <label key={cle} className="text-xs text-muted-foreground">
            {libelle}
            <Input
              type={type}
              value={champs[cle]}
              onChange={(e) => setChamps((c) => ({ ...c, [cle]: e.target.value }))}
              className="h-9 text-sm text-foreground"
            />
          </label>
        ))}
        <Button variant="secondary" size="sm" className="self-end" onClick={() => void sauver()}>
          Enregistrer
        </Button>
      </div>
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
