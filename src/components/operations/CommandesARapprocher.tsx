/**
 * Écran unique « À rapprocher » : commandes importées sans opération, avec la meilleure
 * proposition du moteur de rapprochement. Celles qui portent la tranche, le n° de ligne et la
 * nature de leur ligne budgétaire sont rattachées d'office ; les autres attendent une validation.
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";

import { ficheFournisseur } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { Segments } from "@/components/commun/Segments";
import PspCorrespondanceCommandeDialog from "@/components/suivi/PspCorrespondanceCommandeDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { TonStatut } from "@/lib/statuts";
import { money0 } from "@/lib/formats";
import { getPspCommandesARapprocher } from "@/lib/psp/prep.supabase.functions";

type Etat = "proposition_forte" | "a_confirmer" | "faible" | "sans_correspondance";
const ETATS: Record<Etat, { label: string; ton: TonStatut }> = {
  proposition_forte: { label: "Proposition sûre", ton: "succes" },
  a_confirmer: { label: "À confirmer", ton: "attention" },
  faible: { label: "Piste faible", ton: "neutre" },
  sans_correspondance: { label: "Aucune piste", ton: "neutre" },
};
const PAGE = 60;

export default function CommandesARapprocher({
  exercice,
  q,
  surFiche,
}: {
  exercice: number;
  q: string;
  surFiche: (pspLigneId: string) => void;
}) {
  const charger = useServerFn(getPspCommandesARapprocher);
  const queryClient = useQueryClient();
  const { data, error, refetch } = useQuery({
    queryKey: ["commandes-a-rapprocher"],
    queryFn: () => charger({ data: {} }),
    staleTime: 60_000,
    retry: 1,
  });
  const [etat, setEtat] = useState<Etat | "toutes">("toutes");
  const [limite, setLimite] = useState(PAGE);
  const [commandeId, setCommandeId] = useState<string | null>(null);

  const aTraiter = useMemo(() => {
    const mot = q.trim().toLowerCase();
    return (data?.commandes ?? []).filter(
      (c) =>
        c.etat !== "deja_rattachee" &&
        c.commande.annee_exercice === exercice &&
        (!mot ||
          [
            c.commande.numero_commande,
            c.commande.tranche_code,
            c.commande.adresse,
            c.commande.descriptif,
            c.commande.fournisseur,
          ]
            .join(" ")
            .toLowerCase()
            .includes(mot)),
    );
  }, [data, exercice, q]);
  const visibles = etat === "toutes" ? aTraiter : aTraiter.filter((c) => c.etat === etat);

  if (error)
    return (
      <EtatErreur
        titre="Impossible de charger les commandes à rapprocher"
        erreur={error}
        surReessayer={() => void refetch()}
      />
    );
  if (!data) return <EtatChargement libelle="Recherche des correspondances…" />;
  if (aTraiter.length === 0)
    return (
      <EtatVide
        icone={CheckCircle2}
        titre={
          q.trim()
            ? `Aucune commande ${exercice} ne correspond à « ${q.trim()} »`
            : `Toutes les commandes ${exercice} sont rattachées`
        }
        texte="Les prochaines commandes sans opération apparaîtront ici après un import du suivi annuel."
      />
    );

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Une commande avec la même tranche, le même n° de ligne budget et la même nature est
        rattachée d'office, quel que soit son montant. Restent ici les autres.
      </p>
      <Segments
        label="Qualité de la proposition"
        valeur={etat}
        surChange={setEtat}
        options={[
          { valeur: "toutes" as const, label: "Toutes", compte: aTraiter.length },
          ...(Object.keys(ETATS) as Etat[]).map((e) => ({
            valeur: e,
            label: ETATS[e].label,
            compte: aTraiter.filter((c) => c.etat === e).length,
          })),
        ]}
      />
      <ul className="divide-y rounded-lg border bg-card">
        {visibles.slice(0, limite).map((c) => {
          const cible = c.meilleure_proposition?.operation;
          const e = ETATS[c.etat as Etat];
          return (
            <li
              key={c.commande.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm"
            >
              <div className="min-w-60 flex-1">
                <p className="font-medium">
                  <LienFiche
                    fiche={{
                      type: "commande",
                      id: c.commande.id,
                      numero: c.commande.numero_commande ?? undefined,
                    }}
                    className="tabnum text-primary hover:underline"
                  >
                    {c.commande.numero_commande ?? "Sans numéro"}
                  </LienFiche>
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    · TR {c.commande.tranche_code ?? "?"} ·{" "}
                    <LienFiche
                      fiche={ficheFournisseur(c.commande.fournisseur)}
                      className="hover:underline"
                    >
                      {c.commande.fournisseur ?? "?"}
                    </LienFiche>
                  </span>
                </p>
                <p className="line-clamp-1 text-muted-foreground">
                  {c.commande.descriptif ?? c.commande.adresse}
                </p>
              </div>
              <span className="tabnum w-24 text-right">{money0(c.commande.budget)}</span>
              <div className="min-w-52 flex-1">
                <Badge variant={e.ton}>{e.label}</Badge>
                {cible ? (
                  <button
                    type="button"
                    className="mt-1 line-clamp-1 block cursor-pointer text-left text-xs text-muted-foreground hover:underline"
                    onClick={() => surFiche(cible.id)}
                  >
                    TR {cible.tranche_code} · {cible.nature_travaux ?? "voir l'opération"}
                  </button>
                ) : null}
              </div>
              <Button size="sm" variant="outline" onClick={() => setCommandeId(c.commande.id)}>
                {cible ? "Vérifier et rattacher" : "Chercher une opération"}
              </Button>
            </li>
          );
        })}
      </ul>
      {visibles.length > limite ? (
        <Button variant="outline" size="sm" onClick={() => setLimite((n) => n + PAGE)}>
          Afficher la suite ({visibles.length - limite} restantes)
        </Button>
      ) : null}
      {commandeId ? (
        <PspCorrespondanceCommandeDialog
          commandeId={commandeId}
          open
          onClose={() => setCommandeId(null)}
          onRattache={async () => {
            await Promise.all(
              [
                "commandes-a-rapprocher",
                "etat-site",
                "psp-suivi-annuel",
                "psp-suivi-operations",
              ].map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
            );
          }}
        />
      ) : null}
    </div>
  );
}
