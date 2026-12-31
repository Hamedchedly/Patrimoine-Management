/** Ajout de fournisseurs en cochant ceux qui ont envoyé des factures, entreprises ou syndics. */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { messageErreur } from "@/lib/erreurs";
import { fournisseursDesFactures } from "@/lib/factures";
import { ajouterDepuisFactures, getFactures } from "@/lib/factures/functions";
import { getFournisseursList } from "@/lib/fournisseurs/functions";
import { money0 } from "@/lib/formats";

export default function ChoisirDepuisFactures({ surFini }: { surFini: () => void }) {
  const lire = useServerFn(getFactures);
  const lireFiches = useServerFn(getFournisseursList);
  const ajouter = useServerFn(ajouterDepuisFactures);
  const cache = useQueryClient();
  const factures = useQuery({ queryKey: ["factures"], queryFn: () => lire(), retry: false });
  const fiches = useQuery({
    queryKey: ["fournisseurs", "fiches"],
    queryFn: () => lireFiches({ data: {} }),
  });

  const [recherche, setRecherche] = useState("");
  const [horsSecteur, setHorsSecteur] = useState(false);
  const [coches, setCoches] = useState<ReadonlySet<string>>(new Set());

  const tous = useMemo(() => {
    const connus = new Set(
      (fiches.data?.fournisseurs ?? []).flatMap((f) => (f.id ? f.identifiants : [])),
    );
    // Ceux qui manquent d'abord : c'est eux qu'on vient ajouter.
    return fournisseursDesFactures(factures.data ?? [])
      .map((f) => ({ ...f, present: connus.has(f.cle) }))
      .sort((a, b) => Number(a.present) - Number(b.present));
  }, [factures.data, fiches.data]);
  const q = recherche.trim().toLowerCase();
  const affiches = tous.filter(
    (f) =>
      (horsSecteur || f.secteur) &&
      (!q || f.nom.toLowerCase().includes(q) || (f.numero ?? "").includes(q)),
  );
  const choisis = tous.filter((f) => coches.has(f.cle));
  const tousCoches = affiches.length > 0 && affiches.every((f) => coches.has(f.cle));
  const cocher = (cles: string[], oui: boolean) =>
    setCoches((avant) => {
      const apres = new Set(avant);
      for (const c of cles)
        if (oui) apres.add(c);
        else apres.delete(c);
      return apres;
    });

  const enregistrer = useMutation({
    mutationFn: (syndic: boolean) =>
      ajouter({
        data: {
          syndic,
          fournisseurs: choisis.map((f) => ({ nom: f.nom, numero: f.numero })),
          factures: choisis.flatMap((f) => f.factures.map((x) => x.id)),
        },
      }),
    onSuccess: async ({ crees }, syndic) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["factures"] }),
        cache.invalidateQueries({ queryKey: ["fournisseurs"] }),
      ]);
      const n = choisis.length;
      toast.success(
        `${n} fournisseur${n > 1 ? "s" : ""} enregistré${n > 1 ? "s" : ""} comme ${syndic ? "syndic" : "entreprise"}${n > 1 ? "s" : ""}, dont ${crees} ajouté${crees > 1 ? "s" : ""} à la liste.`,
      );
      surFini();
    },
    onError: (e) => toast.error(messageErreur(e).texte),
  });

  const erreur = factures.error ?? fiches.error;
  if (erreur)
    return (
      <EtatErreur
        erreur={erreur}
        surReessayer={() => {
          void factures.refetch();
          void fiches.refetch();
        }}
      />
    );
  if (factures.isPending || fiches.isPending)
    return <EtatChargement libelle="Chargement des factures…" />;
  if (!tous.length)
    return (
      <EtatVide
        titre="Aucune facture"
        texte="Déposez un export dans Facturation, ou saisissez le fournisseur à la main."
      />
    );

  return (
    <div className="min-w-0 space-y-3">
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
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={horsSecteur} onCheckedChange={(v) => setHorsSecteur(v === true)} />
          Inclure les autres secteurs
        </label>
      </div>
      <div className="overflow-hidden rounded-lg border">
        <label className="flex cursor-pointer items-center gap-3 border-b bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
          <Checkbox
            checked={tousCoches}
            onCheckedChange={(v) =>
              cocher(
                affiches.map((f) => f.cle),
                v === true,
              )
            }
          />
          Tout cocher
        </label>
        <ul className="max-h-[42vh] divide-y overflow-y-auto">
          {affiches.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">
              Aucun fournisseur ne correspond.
            </li>
          ) : null}
          {affiches.map((f) => (
            <li key={f.cle}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted">
                <Checkbox
                  checked={coches.has(f.cle)}
                  onCheckedChange={(v) => cocher([f.cle], v === true)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium [overflow-wrap:anywhere]">{f.nom}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[
                      f.numero ?? "Sans numéro, pas de fiche possible",
                      `${f.factures.length} facture${f.factures.length > 1 ? "s" : ""}`,
                    ].join(" · ")}
                  </span>
                </span>
                {f.secteur ? null : <Badge variant="neutre">Autre secteur</Badge>}
                {f.syndic === "syndic" ? <Badge variant="info">Syndic</Badge> : null}
                {f.syndic === "mixte" ? <Badge variant="attention">Syndic en partie</Badge> : null}
                {f.present ? <Badge variant="neutre">Dans la liste</Badge> : null}
                <span className="tabnum w-20 shrink-0 text-right">{money0(f.total)}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-muted-foreground">
        Les factures d'un syndic comptent en appels de fonds, et plus dans le suivi des travaux.
        Pour changer d'avis, cochez-le de nouveau et enregistrez-le comme entreprise.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span role="status" className="mr-auto text-sm">
          {choisis.length} coché{choisis.length > 1 ? "s" : ""}
        </span>
        <Button
          variant="outline"
          disabled={!choisis.length || enregistrer.isPending}
          onClick={() => enregistrer.mutate(true)}
        >
          Enregistrer comme syndics
        </Button>
        <Button
          disabled={!choisis.length || enregistrer.isPending}
          onClick={() => enregistrer.mutate(false)}
        >
          Enregistrer comme entreprises
        </Button>
      </div>
    </div>
  );
}
