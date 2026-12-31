/** Fournisseurs qui ont envoyé des factures sur le secteur, avec le repère « syndic » à cocher. */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { EnTeteTri, type Tri } from "@/components/commun/EnTeteTri";
import { BandeauChiffres } from "@/components/commun/Indicateurs";
import { Segments } from "@/components/commun/Segments";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { messageErreur } from "@/lib/erreurs";
import { fournisseursDesFactures, type FournisseurFactures } from "@/lib/factures";
import { classerFactures, getFactures, type FactureSuivie } from "@/lib/factures/functions";
import { trierLignes } from "@/lib/fournisseurs/analyse";
import { getFournisseursList } from "@/lib/fournisseurs/functions";
import { money0 } from "@/lib/formats";

type Ligne = FournisseurFactures<FactureSuivie>;
type Filtre = "tous" | "entreprises" | "syndics";

const COLONNES: Array<[cle: string, label: string, droite: boolean]> = [
  ["nom", "Fournisseur", false],
  ["nombre", "Factures", true],
  ["commandes", "Commandes", true],
  ["total", "Montant facturé", true],
  ["reste", "Pas encore payé", true],
  ["derniere", "Dernière facture", false],
];
const valeur = (l: Ligne, cle: string): string | number | null =>
  cle === "nombre"
    ? l.factures.length
    : cle === "reste"
      ? l.aViser + l.enAttente
      : (l[cle as "nom" | "commandes" | "total" | "derniere"] ?? null);
const dateFr = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "–");

export default function FournisseursFactures() {
  const lire = useServerFn(getFactures);
  const classer = useServerFn(classerFactures);
  const lireFiches = useServerFn(getFournisseursList);
  const cache = useQueryClient();
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["factures"],
    queryFn: () => lire(),
    retry: false,
  });
  const fiches = useQuery({
    queryKey: ["fournisseurs", "fiches"],
    queryFn: () => lireFiches({ data: {} }),
  });
  const ficheParNumero = useMemo(
    () =>
      new Map(
        (fiches.data?.fournisseurs ?? []).flatMap((f) =>
          f.id ? f.identifiants.map((n) => [n, f.id as string] as const) : [],
        ),
      ),
    [fiches.data],
  );

  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [horsSecteur, setHorsSecteur] = useState(false);
  const [tri, setTri] = useState<Tri>({ key: "total", direction: "desc" });

  const tous = useMemo(() => fournisseursDesFactures(data ?? []), [data]);
  const perimetre = tous.filter((l) => horsSecteur || l.secteur);
  const syndics = perimetre.filter((l) => l.syndic === "syndic");
  const q = recherche.trim().toLowerCase();
  const affiches = trierLignes(
    perimetre.filter(
      (l) =>
        (filtre === "tous" || (l.syndic === "syndic") === (filtre === "syndics")) &&
        (!q || l.nom.toLowerCase().includes(q) || (l.numero ?? "").includes(q)),
    ),
    (l) => valeur(l, tri?.key ?? "total"),
    tri?.direction ?? "desc",
  );

  const marquer = useMutation({
    mutationFn: ({ ligne, syndic }: { ligne: Ligne; syndic: boolean }) =>
      classer({ data: { ids: ligne.factures.map((f) => f.id), syndic } }),
    onSuccess: async (_, { ligne, syndic }) => {
      await cache.invalidateQueries({ queryKey: ["factures"] });
      toast.success(
        syndic
          ? `${ligne.nom} est repéré comme syndic. Ses factures passent en appels de fonds.`
          : `${ligne.nom} n'est plus un syndic. Ses factures reviennent dans le suivi.`,
      );
    },
    onError: (e) => toast.error(messageErreur(e).texte),
  });
  const trier = (cle: string) =>
    setTri((t) => ({
      key: cle,
      direction: t?.key === cle && t.direction === "desc" ? "asc" : "desc",
    }));

  if (error) return <EtatErreur erreur={error} surReessayer={() => void refetch()} />;
  if (isPending) return <EtatChargement libelle="Chargement des factures…" />;
  if (!tous.length)
    return (
      <EtatVide
        titre="Aucune facture"
        texte="Déposez un export des factures dans Facturation pour voir qui a facturé."
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-60">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Fournisseur ou numéro"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Fournisseur ou numéro"
            className="pl-9"
          />
        </div>
        <Segments<Filtre>
          label="Type de fournisseur"
          valeur={filtre}
          surChange={setFiltre}
          options={[
            { valeur: "tous", label: "Tous", compte: perimetre.length },
            {
              valeur: "entreprises",
              label: "Entreprises",
              compte: perimetre.length - syndics.length,
            },
            { valeur: "syndics", label: "Syndics", compte: syndics.length },
          ]}
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={horsSecteur} onCheckedChange={(v) => setHorsSecteur(v === true)} />
          Inclure ceux qui ont facturé un autre secteur
        </label>
      </div>
      <BandeauChiffres
        className="overflow-hidden rounded-lg border"
        chiffres={[
          { label: "Fournisseurs", valeur: affiches.length },
          { label: "Factures", valeur: affiches.reduce((n, l) => n + l.factures.length, 0) },
          {
            label: "Montant facturé",
            valeur: money0(affiches.reduce((n, l) => n + l.total, 0)),
          },
          {
            label: "Pas encore payé",
            valeur: money0(affiches.reduce((n, l) => n + l.aViser + l.enAttente, 0)),
          },
        ]}
      />
      <section
        aria-label="Fournisseurs qui ont facturé"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <p className="border-b px-4 py-2 text-xs text-muted-foreground">
          Cochez « Syndic » pour classer toutes les factures du fournisseur en appels de fonds :
          elles comptent alors dans « Syndic et copro » et plus dans le suivi des travaux. Ses
          prochaines factures importées suivront.
        </p>
        <div className="tableau-cadre">
          <table className="tableau">
            <thead>
              <tr>
                <th>Syndic</th>
                {COLONNES.map(([cle, label, droite]) => (
                  <EnTeteTri key={cle} cle={cle} tri={tri} surTri={trier} droite={droite}>
                    {label}
                  </EnTeteTri>
                ))}
              </tr>
            </thead>
            <tbody>
              {affiches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8! text-center text-muted-foreground">
                    {filtre === "syndics"
                      ? "Aucun syndic repéré pour l'instant."
                      : "Aucun fournisseur ne correspond."}
                  </td>
                </tr>
              ) : null}
              {affiches.map((l) => {
                const fiche = l.numero ? ficheParNumero.get(l.numero) : undefined;
                return (
                  <tr key={l.cle}>
                    <td className="w-16">
                      <Checkbox
                        aria-label={`${l.nom} est un syndic`}
                        disabled={marquer.isPending}
                        checked={l.syndic === "mixte" ? "indeterminate" : l.syndic === "syndic"}
                        onCheckedChange={(v) => marquer.mutate({ ligne: l, syndic: v === true })}
                      />
                    </td>
                    <td className="min-w-52">
                      {fiche ? (
                        <Link
                          to="/fournisseurs/$fournisseurId"
                          params={{ fournisseurId: fiche }}
                          search={{ cmd: undefined, annee: undefined }}
                          className="font-medium text-primary hover:underline"
                        >
                          {l.nom}
                        </Link>
                      ) : (
                        <span className="font-medium">{l.nom}</span>
                      )}
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {l.numero}
                        {l.syndic === "syndic" ? <Badge variant="info">Syndic</Badge> : null}
                        {l.syndic === "mixte" ? (
                          <Badge variant="attention">Syndic en partie</Badge>
                        ) : null}
                        {l.secteur ? null : <Badge variant="neutre">Autre secteur</Badge>}
                      </span>
                    </td>
                    <td className="tabnum text-right">{l.factures.length}</td>
                    <td className="tabnum text-right">{l.commandes}</td>
                    <td className="tabnum whitespace-nowrap text-right font-medium">
                      {money0(l.total)}
                    </td>
                    <td className="tabnum whitespace-nowrap text-right">
                      {l.aViser + l.enAttente ? money0(l.aViser + l.enAttente) : "–"}
                    </td>
                    <td className="tabnum whitespace-nowrap">{dateFr(l.derniere)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
