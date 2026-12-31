/** Résultats d'une recherche dans le patrimoine, groupés par nature. */
import { Building2, Info as InfoIcon, KeyRound, MapPin, Search, User } from "lucide-react";

import { RepereTravaux } from "@/components/commun/RepereTravaux";
import { Button } from "@/components/ui/button";
import type { LotItem, ResultatsRecherche as Resultats } from "@/lib/adresses";
import type { Lieu } from "@/lib/patrimoine.arbre";
import { cleAdresse, type Reperes } from "@/lib/travaux/indicateurs";

export default function ResultatsRecherche({
  q,
  resultatsRecherche,
  visibleLots,
  reperes,
  exercice,
  navigate,
  ouvrirFicheLot,
  setSelectedLocataire,
  handleSearch,
}: {
  q: string | undefined;
  resultatsRecherche: Resultats;
  visibleLots: LotItem[];
  reperes: Reperes | undefined;
  exercice: number;
  navigate: (o: { search: Lieu }) => void;
  ouvrirFicheLot: (code: string) => void;
  setSelectedLocataire: (lot: LotItem) => void;
  handleSearch: (q: string) => void;
}) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Search className="size-4 text-primary" /> Résultats pour « {q} »
        </h2>
        <span className="text-xs text-muted-foreground">
          {resultatsRecherche.villes.length +
            resultatsRecherche.adresses.length +
            resultatsRecherche.locataires.length +
            resultatsRecherche.ers.length +
            resultatsRecherche.tranches.length}{" "}
          résultat(s)
        </span>
      </header>

      {/* VILLES */}
      {resultatsRecherche.villes.length > 0 && (
        <section className="overflow-hidden rounded-lg border bg-card">
          <header className="border-b bg-muted/50 px-4 py-2.5">
            <h3 className="text-sm font-semibold">Villes</h3>
          </header>
          <div className="divide-y">
            {resultatsRecherche.villes.map((row) => (
              <button
                key={row.ville}
                onClick={() => navigate({ search: { ville: row.ville } })}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <span className="flex items-center gap-2 font-medium text-primary">
                  <MapPin className="size-4 shrink-0" /> {row.ville}
                  <RepereTravaux repere={reperes?.villes[row.ville]} exercice={exercice} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {row.tranches} tranche{row.tranches > 1 ? "s" : ""} · {row.lots} lots
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ADRESSES */}
      {resultatsRecherche.adresses.length > 0 && (
        <section className="overflow-hidden rounded-lg border bg-card">
          <header className="border-b bg-muted/50 px-4 py-2.5">
            <h3 className="text-sm font-semibold">Adresses</h3>
          </header>
          <div className="divide-y">
            {resultatsRecherche.adresses.map((row) => (
              <button
                key={`${row.ville}|${row.tranche}|${row.adresse}`}
                onClick={() =>
                  navigate({
                    search: { ville: row.ville, tranche: row.tranche, rue: row.adresse },
                  })
                }
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-2 font-medium text-primary">
                    <MapPin className="size-4 shrink-0" /> {row.adresse}
                    <RepereTravaux
                      repere={reperes?.adresses[cleAdresse(row.tranche, row.adresse)]}
                      exercice={exercice}
                    />
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {row.ville} · Tranche {row.tranche} · {row.lots} lots
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* TRANCHES (V8.16q — recherche par numéro de tranche) */}
      {resultatsRecherche.tranches.length > 0 && (
        <section className="overflow-hidden rounded-lg border bg-card">
          <header className="border-b bg-muted/50 px-4 py-2.5">
            <h3 className="text-sm font-semibold">Tranches</h3>
          </header>
          <div className="divide-y">
            {resultatsRecherche.tranches.map((row) => (
              <button
                key={`${row.ville}|${row.tranche}`}
                onClick={() =>
                  navigate({
                    search: { ville: row.ville || undefined, tranche: row.tranche },
                  })
                }
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <span className="flex items-center gap-2 font-medium text-primary">
                  <Building2 className="size-4 shrink-0" /> Tranche {row.tranche}
                  <RepereTravaux repere={reperes?.tranches[row.tranche]} exercice={exercice} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {row.ville ? `${row.ville} · ` : ""}
                  {row.lots} lot{row.lots > 1 ? "s" : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* LOCATAIRES */}
      {resultatsRecherche.locataires.length > 0 && (
        <section className="overflow-hidden rounded-lg border bg-card">
          <header className="border-b bg-muted/50 px-4 py-2.5">
            <h3 className="text-sm font-semibold">Locataires</h3>
          </header>
          <div className="divide-y">
            {resultatsRecherche.locataires.map((row) => (
              <button
                key={`${row.nom}|${row.ville}|${row.tranche}|${row.adresse}`}
                onClick={() => {
                  // V8.16x — un résultat LOCATAIRE ouvre la FICHE LOCATAIRE
                  // (retrouve le 1er lot correspondant) ; repli = liste adresse.
                  const lot = visibleLots.find(
                    (l) =>
                      (l.locataire_nom ?? "") === row.nom &&
                      (l.adresse ?? "") === row.adresse &&
                      (l.ville ?? "") === row.ville &&
                      (l.tranche_code ?? "") === row.tranche,
                  );
                  if (lot) setSelectedLocataire(lot);
                  else
                    navigate({
                      search: {
                        ville: row.ville,
                        tranche: row.tranche,
                        rue: row.adresse,
                      },
                    });
                }}
                className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <User className="size-4 shrink-0 text-primary" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{row.nom}</span>
                  <span className="text-xs text-muted-foreground">
                    {row.adresse} · {row.ville} · Tranche {row.tranche}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ER (identifiants patrimoine) */}
      {resultatsRecherche.ers.length > 0 && (
        <section className="overflow-hidden rounded-lg border bg-card">
          <header className="border-b bg-muted/50 px-4 py-2.5">
            <h3 className="text-sm font-semibold">ER</h3>
          </header>
          <div className="divide-y">
            {resultatsRecherche.ers.map((row) => (
              <button
                key={row.code}
                onClick={() => ouvrirFicheLot(row.code)}
                className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <KeyRound className="size-4 shrink-0 text-primary" />
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-2 font-mono font-semibold">
                    {row.code}
                    <RepereTravaux repere={reperes?.lots[row.code]} exercice={exercice} />
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {row.adresse} · {row.ville} · Tranche {row.tranche}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Aucun résultat */}
      {resultatsRecherche.villes.length +
        resultatsRecherche.adresses.length +
        resultatsRecherche.locataires.length +
        resultatsRecherche.ers.length +
        resultatsRecherche.tranches.length ===
        0 && (
        <div className="flex h-40 flex-col items-center justify-center gap-2 text-center">
          <InfoIcon className="size-8 text-muted-foreground" />
          <h2 className="text-lg font-medium">Aucun résultat</h2>
          <p className="text-sm text-muted-foreground">
            Aucune ville, adresse, tranche, ER ou locataire ne correspond à « {q} ».
          </p>
          <Button variant="outline" className="whitespace-nowrap" onClick={() => handleSearch("")}>
            Réinitialiser la recherche
          </Button>
        </div>
      )}
    </div>
  );
}
