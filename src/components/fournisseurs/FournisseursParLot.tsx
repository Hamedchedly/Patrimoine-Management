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
import { ChevronDown, ChevronRight, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  const { data, isLoading, error } = useQuery({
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

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Classement des entreprises…</p>;
  }
  if (error) {
    return (
      <p className="text-sm text-destructive">
        Classement indisponible : {(error as Error).message}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            placeholder="Lot (ex. plomberie) ou entreprise…"
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {lots.length} lot(s). Classement d'après les commandes passées et les activités ajustées
          sur les fiches. Les entreprises cochées d'office dans les demandes de devis groupées sont
          les premières de chaque lot qui ont un e-mail.
        </p>
      </div>

      {lots.length === 0 && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            Aucun lot ne correspond.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {lots.map((lot) => {
          const ouvert = ouverts[lot.corps_etat] ?? false;
          const visibles = ouvert ? lot.entreprises : lot.entreprises.slice(0, 5);
          const sansEmail = lot.entreprises.filter((e) => !e.email).length;
          return (
            <Card key={lot.corps_etat}>
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{lot.corps_etat}</span>
                  <Badge variant="secondary">{lot.entreprises.length} entreprise(s)</Badge>
                  {sansEmail > 0 && (
                    <Badge variant="outline" className="border-warning/40 text-warning-text">
                      {sansEmail} sans e-mail
                    </Badge>
                  )}
                </div>
                <ol className="space-y-1">
                  {visibles.map((e, i) => (
                    <li
                      key={e.fournisseur_id}
                      className="flex flex-wrap items-center gap-2 rounded border px-2 py-1 text-sm"
                    >
                      <span className="w-5 text-xs text-muted-foreground">{i + 1}.</span>
                      <Link
                        to="/fournisseurs/$fournisseurId"
                        params={{ fournisseurId: e.fournisseur_id }}
                        search={{ cmd: undefined, annee: undefined }}
                        className="font-medium hover:underline"
                      >
                        {libelleEntrepriseAvecNumero(e.nom, e.numero)}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {e.commandes_corps_etat > 0
                          ? `${e.commandes_corps_etat} commande(s) sur ce lot`
                          : "activité compatible"}
                      </span>
                      {e.correspondance === "forte" && (
                        <Badge className="bg-success text-xs text-success-foreground">
                          Habituelle
                        </Badge>
                      )}
                      <span className="ml-auto text-xs">
                        {e.email ? (
                          <span className="text-muted-foreground">{e.email}</span>
                        ) : (
                          <span className="font-semibold text-warning-text">e-mail manquant</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
                {lot.entreprises.length > 5 && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    onClick={() => setOuverts((p) => ({ ...p, [lot.corps_etat]: !ouvert }))}
                  >
                    {ouvert ? (
                      <ChevronDown className="size-3" />
                    ) : (
                      <ChevronRight className="size-3" />
                    )}
                    {ouvert ? "Réduire" : `Voir les ${lot.entreprises.length} entreprises`}
                  </button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
