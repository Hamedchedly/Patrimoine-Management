/**
 * V9 — FOURNISSEURS PAR LOT DE TRAVAUX.
 *
 * Pour chaque corps d'état rencontré dans les commandes réelles : les
 * entreprises qui le réalisent, classées (habituelles d'abord), avec le nombre
 * de commandes sur ce lot et la présence d'un e-mail (indispensable pour les
 * demandes de devis groupées). Même moteur de classement que les suggestions
 * du Suivi : ce que l'on voit ici est ce qui sera proposé à l'envoi.
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";

import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import Panneau from "@/components/pilotage/Panneau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getEntreprisesParLot } from "@/lib/psp/prep.supabase.functions";
import { libelleEntrepriseAvecNumero } from "@/lib/psp/prep.v7";

const sansAccents = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function FournisseursParLot() {
  const fetchLots = useServerFn(getEntreprisesParLot);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["fournisseurs-par-lot"],
    queryFn: () => fetchLots(),
    staleTime: 1000 * 60 * 10,
  });
  const [filtre, setFiltre] = useState("");
  const [ouverts, setOuverts] = useState<Record<string, boolean>>({});

  const lots = useMemo(() => {
    const q = sansAccents(filtre.trim());
    return (data ?? [])
      .filter((l) => l.entreprises.length > 0)
      .filter(
        (l) =>
          q === "" ||
          sansAccents(l.corps_etat).includes(q) ||
          l.entreprises.some((e) => sansAccents(e.nom ?? "").includes(q)),
      );
  }, [data, filtre]);

  if (error) return <EtatErreur erreur={error} surReessayer={() => void refetch()} />;
  if (isLoading) return <EtatChargement libelle="Chargement du classement…" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Lot ou entreprise"
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            placeholder="Lot (ex. plomberie) ou entreprise"
            className="pl-9"
          />
        </div>
        <p className="max-w-3xl flex-1 basis-80 text-xs text-muted-foreground">
          Une entreprise figure dans un lot si elle y a eu une commande, ou si vous l'y avez ajoutée
          sur sa fiche. Le lot vient de l'objet de la commande, puis de son corps d'état. Les
          demandes de devis groupées cochent d'office les premières de chaque lot qui ont un e-mail.
        </p>
      </div>

      {lots.length === 0 ? <EtatVide titre="Aucun lot ne correspond" /> : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {lots.map((lot) => {
          const ouvert = ouverts[lot.corps_etat] ?? false;
          const visibles = ouvert ? lot.entreprises : lot.entreprises.slice(0, 5);
          const sansEmail = lot.entreprises.filter((e) => !e.email).length;
          return (
            <Panneau
              key={lot.corps_etat}
              titre={lot.corps_etat}
              compte={lot.entreprises.length}
              action={
                sansEmail > 0 ? (
                  <span className="text-xs font-medium text-warning-text">
                    {sansEmail} sans e-mail
                  </span>
                ) : null
              }
            >
              <ol className="divide-y text-sm">
                {visibles.map((e, i) => (
                  <li key={e.fournisseur_id} className="flex items-baseline gap-3 px-4 py-2">
                    <span className="tabnum w-4 shrink-0 text-xs text-muted-foreground">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <Link
                        to="/fournisseurs/$fournisseurId"
                        params={{ fournisseurId: e.fournisseur_id }}
                        search={{ cmd: undefined, annee: undefined }}
                        className="font-medium text-primary hover:underline"
                      >
                        {libelleEntrepriseAvecNumero(e.nom, e.numero)}
                      </Link>
                      <span className="block break-all text-xs text-muted-foreground">
                        {e.email ?? (
                          <span className="font-medium text-warning-text">E-mail manquant</span>
                        )}
                      </span>
                    </span>
                    {e.ajoutee ? (
                      <Badge variant="info">Choisie sur la fiche</Badge>
                    ) : e.correspondance === "forte" && e.commandes_corps_etat > 1 ? (
                      <Badge variant="succes">Habituelle</Badge>
                    ) : null}
                    <span className="tabnum shrink-0 text-right text-xs text-muted-foreground">
                      {e.commandes_corps_etat > 0
                        ? `${e.commandes_corps_etat} commande${e.commandes_corps_etat > 1 ? "s" : ""}`
                        : "Aucune commande"}
                    </span>
                  </li>
                ))}
              </ol>
              {lot.entreprises.length > 5 ? (
                <button
                  type="button"
                  aria-expanded={ouvert}
                  className="cursor-pointer border-t px-4 py-2 text-left text-sm font-medium text-primary hover:underline"
                  onClick={() => setOuverts((p) => ({ ...p, [lot.corps_etat]: !ouvert }))}
                >
                  {ouvert ? "Réduire" : `Voir les ${lot.entreprises.length} entreprises`}
                </button>
              ) : null}
            </Panneau>
          );
        })}
      </div>
    </div>
  );
}
