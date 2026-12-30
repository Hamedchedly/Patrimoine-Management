import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";

import PageHeader from "@/components/PageHeader";
import { EtatErreur, EtatVide } from "@/components/commun/Etats";
import { CarteChiffre } from "@/components/commun/Indicateurs";
import { Segments } from "@/components/commun/Segments";
import ZoneImport from "@/components/imports/ZoneImport";
import SuiviEntreprises from "@/components/pilotage/SuiviEntreprises";
import { estEchue } from "@/lib/pilotage/entreprises";
import { etatFacture, LIBELLE_ETAT, parseFacturesWorkbook } from "@/lib/factures";
import { getFactures, importerFactures, type FactureSuivie } from "@/lib/factures/functions";
import { money2 } from "@/lib/formats";

export const Route = createFileRoute("/factures")({
  head: () => ({
    meta: [
      { title: "Facturation" },
      { name: "description", content: "Factures des travaux : à viser, en attente, payées." },
    ],
  }),
  component: FacturesPage,
});

type Vue = "a_suivre" | "payees" | "toutes";

const jour = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
const somme = (liste: FactureSuivie[]) => liste.reduce((t, f) => t + (f.montant ?? 0), 0);

function FacturesPage() {
  const lire = useServerFn(getFactures);
  const importer = useServerFn(importerFactures);
  const cache = useQueryClient();
  const factures = useQuery({ queryKey: ["factures"], queryFn: () => lire(), retry: false });

  const [occupe, setOccupe] = useState(false);
  const [bilan, setBilan] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [vue, setVue] = useState<Vue>("a_suivre");
  const [secteurSeul, setSecteurSeul] = useState(false);

  const deposer = async (fichier: File) => {
    setOccupe(true);
    setBilan(null);
    setErreur(null);
    try {
      const lues = await parseFacturesWorkbook(await fichier.arrayBuffer());
      const r = await importer({ data: { fichier: fichier.name, factures: lues } });
      setBilan(
        `${lues.length} factures lues : ${r.nouvelles} nouvelles, ${r.modifiees} mises à jour, ${r.inchangees} inchangées.`,
      );
      await cache.invalidateQueries({ queryKey: ["factures"] });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Import impossible.");
    } finally {
      setOccupe(false);
    }
  };

  // Filtre facultatif : la commande figure dans le suivi annuel.
  const perimetre = useMemo(
    () => (factures.data ?? []).filter((f) => !secteurSeul || f.commande),
    [factures.data, secteurSeul],
  );
  const de = (etat: ReturnType<typeof etatFacture>) =>
    perimetre.filter((f) => etatFacture(f) === etat);
  const aViser = de("a_viser");
  const enAttente = de("en_validation");
  const payees = de("payee");
  const aujourdhui = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
  const echues = perimetre.filter((f) => estEchue(f, aujourdhui));
  const affichees = useMemo(() => {
    const liste =
      vue === "toutes"
        ? [...perimetre]
        : perimetre.filter((f) => {
            const e = etatFacture(f);
            return vue === "payees" ? e === "payee" : e === "a_viser" || e === "en_validation";
          });
    return liste.sort((a, b) => (a.date_echeance ?? "").localeCompare(b.date_echeance ?? ""));
  }, [perimetre, vue]);

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Facturation"
        subtitle="Déposez l'export des factures. Chaque facture est rattachée à sa commande, et un nouvel import met à jour son stade."
      />
      <main className="w-full space-y-5 px-4 py-6 sm:px-6">
        <ZoneImport
          aide="Export Excel des factures (.xlsx ou .xls)"
          etapes={["Choisir le fichier", "Rattacher aux commandes", "Suivre ce qui reste"]}
          occupe={occupe}
          surFichier={(f) => void deposer(f)}
        />
        {occupe ? <p className="text-sm text-muted-foreground">Import en cours…</p> : null}
        {bilan ? (
          <p role="status" className="rounded-lg border bg-card p-3 text-sm">
            {bilan}
          </p>
        ) : null}
        {erreur ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {erreur}
          </p>
        ) : null}

        {factures.isError ? (
          <EtatErreur erreur={factures.error} surReessayer={() => void factures.refetch()} />
        ) : factures.isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement des factures…</p>
        ) : !factures.data?.length ? (
          <EtatVide titre="Aucune facture" texte="Déposez un export des factures pour commencer." />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <CarteChiffre
                label="Échéance dépassée"
                valeur={money2(somme(echues))}
                note={`${echues.length} facture(s)`}
                ton={echues.length ? "alerte" : "neutre"}
              />
              <CarteChiffre
                label="À viser"
                valeur={money2(somme(aViser))}
                note={`${aViser.length} facture(s)`}
                ton={aViser.length ? "alerte" : "neutre"}
              />
              <CarteChiffre
                label="Visées, en attente"
                valeur={money2(somme(enAttente))}
                note={`${enAttente.length} facture(s)`}
              />
              <CarteChiffre
                label="Payées"
                valeur={money2(somme(payees))}
                note={`${payees.length} facture(s)`}
                ton="succes"
              />
            </section>
            <SuiviEntreprises factures={perimetre} aujourdhui={aujourdhui} />
            <div className="flex flex-wrap items-center gap-3">
              <Segments<Vue>
                label="Factures affichées"
                valeur={vue}
                surChange={setVue}
                options={[
                  {
                    valeur: "a_suivre",
                    label: "À suivre",
                    compte: aViser.length + enAttente.length,
                  },
                  { valeur: "payees", label: "Payées", compte: payees.length },
                  { valeur: "toutes", label: "Toutes", compte: perimetre.length },
                ]}
              />
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={secteurSeul}
                  onChange={(e) => setSecteurSeul(e.target.checked)}
                />
                Seulement les commandes du suivi
              </label>
            </div>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    {[
                      "Facture",
                      "Commande",
                      "Objet",
                      "Entreprise",
                      "Montant",
                      "État",
                      "Échéance",
                    ].map((t) => (
                      <th key={t} className="whitespace-nowrap px-3 py-2 font-medium">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {affichees.map((f) => (
                    <tr key={f.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap px-3 py-2">
                        {f.reference ?? f.numero_facture}
                      </td>
                      <td className="tabnum px-3 py-2">{f.numero_commande}</td>
                      <td className="px-3 py-2">
                        {f.commande ? (
                          `${f.commande.tranche_code ?? ""} ${f.commande.descriptif ?? ""}`
                        ) : (
                          <span className="text-muted-foreground">Commande hors suivi</span>
                        )}
                      </td>
                      <td className="px-3 py-2">{f.fournisseur}</td>
                      <td className="tabnum whitespace-nowrap px-3 py-2">{money2(f.montant)}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {LIBELLE_ETAT[etatFacture(f)]}
                      </td>
                      <td
                        className={`tabnum px-3 py-2 ${estEchue(f, aujourdhui) ? "font-semibold text-destructive" : ""}`}
                      >
                        {jour(f.date_echeance)}
                        {estEchue(f, aujourdhui) ? " · échue" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {affichees.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">Aucune facture dans cette vue.</p>
              ) : null}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
