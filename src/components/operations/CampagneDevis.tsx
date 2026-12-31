/** Campagne de devis : les travaux à consulter, rangés par lot, cochés par lot ou un à un. */
import { useState } from "react";
import { ChevronRight, Send } from "lucide-react";

import { RepereDemande } from "@/components/operations/CarteOperation";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import { estEcartee, type LigneOperation } from "@/lib/kanban/lignes";
import { RANG_COLONNE_KANBAN } from "@/lib/kanban/view";
import { grouperParLot } from "@/lib/psp/devis.groupes";

type OperationKanban = Extract<LigneOperation, { kind: "op" }>;

const etatConsultation = (l: OperationKanban) =>
  l.carte.entreprisesConsultees.length === 0
    ? "Aucune demande"
    : `${l.carte.entreprisesConsultees.length} consultée(s), ${l.carte.nb_devis_recus} devis reçu(s)`;

export default function CampagneDevis({
  lignes,
  surPreparer,
  surSaisir,
  surFiche,
}: {
  lignes: LigneOperation[];
  surPreparer: (cles: string[]) => void;
  surSaisir: (cle: string) => void;
  surFiche: (l: LigneOperation) => void;
}) {
  const [sansDemande, setSansDemande] = useState(true);
  const [coches, setCoches] = useState<ReadonlySet<string>>(new Set());
  const [replies, setReplies] = useState<ReadonlySet<string>>(new Set());

  // Avant commande seulement : après, il n'y a plus rien à consulter.
  const aConsulter = lignes.filter(
    (l): l is OperationKanban =>
      l.kind === "op" &&
      !estEcartee(l) &&
      !l.numero &&
      RANG_COLONNE_KANBAN[l.colonne] <= RANG_COLONNE_KANBAN.commande_a_passer,
  );
  const affichees = sansDemande ? aConsulter.filter((l) => l.colonne === "sans_devis") : aConsulter;
  const lots = grouperParLot(affichees.map((l) => ({ ...l, pspLigneId: l.key, operation: l })));
  const choisies = affichees.filter((l) => coches.has(l.key));
  const nbLots = lots.filter((g) => g.operations.some((o) => coches.has(o.key))).length;

  const cocher = (cles: string[], oui: boolean) =>
    setCoches((avant) => {
      const apres = new Set(avant);
      for (const c of cles)
        if (oui) apres.add(c);
        else apres.delete(c);
      return apres;
    });
  const caseDe = (cles: string[], libelle: string) => {
    const n = cles.filter((c) => coches.has(c)).length;
    return (
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-primary"
        aria-label={libelle}
        checked={n > 0 && n === cles.length}
        ref={(el) => {
          if (el) el.indeterminate = n > 0 && n < cles.length;
        }}
        onChange={(e) => cocher(cles, e.target.checked)}
      />
    );
  };

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 text-sm">
        <label className="flex cursor-pointer items-center gap-2 font-medium">
          {caseDe(
            affichees.map((l) => l.key),
            "Tout cocher",
          )}
          Tout cocher
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={sansDemande}
            onChange={(e) => setSansDemande(e.target.checked)}
          />
          Seulement les travaux sans demande
        </label>
        <span className="text-muted-foreground">
          {choisies.length === 0
            ? "1. Cochez un lot entier ou des lignes. 2. Vérifiez les entreprises. 3. Ouvrez les mails."
            : `${choisies.length} ligne(s) cochée(s) dans ${nbLots} lot(s), un mail par lot.`}
        </span>
        <Button
          className="ml-auto"
          disabled={choisies.length === 0}
          onClick={() => surPreparer(choisies.map((l) => l.key))}
        >
          <Send className="size-4" /> Préparer les demandes ({choisies.length})
        </Button>
      </div>

      {lots.length === 0 ? (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          {sansDemande && aConsulter.length > 0
            ? "Tous les travaux à commander ont déjà une demande. Décochez le filtre pour consulter d'autres entreprises."
            : "Aucun travaux à consulter avec ces filtres."}
        </p>
      ) : null}

      {lots.map((g) => {
        const ouvert = !replies.has(g.cle);
        const total = g.operations.reduce((t, o) => t + (o.operation.montant ?? 0), 0);
        const nom = g.corps_etat ?? "Sans corps d'état";
        return (
          <section key={g.cle} className="rounded-lg border bg-card">
            <h2 className="flex items-center gap-3 px-3 py-2.5 text-sm">
              {caseDe(
                g.operations.map((o) => o.key),
                `Cocher le lot ${nom}`,
              )}
              <button
                type="button"
                aria-expanded={ouvert}
                className="flex flex-1 cursor-pointer items-center gap-2 text-left font-semibold"
                onClick={() =>
                  setReplies((r) => {
                    const n = new Set(r);
                    if (!n.delete(g.cle)) n.add(g.cle);
                    return n;
                  })
                }
              >
                <ChevronRight
                  className={`size-4 transition-transform ${ouvert ? "rotate-90" : ""}`}
                  aria-hidden
                />
                {nom}
                <span className="tabnum font-normal text-muted-foreground">
                  {g.operations.length} ligne(s), {money0(total)}
                </span>
              </button>
            </h2>
            {ouvert ? (
              <ul className="divide-y border-t">
                {g.operations.map(({ key, operation: l }) => (
                  <li key={key} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                    {caseDe([key], `Cocher la tranche ${l.tranche}, ${l.nature ?? ""}`)}
                    <span className="tabnum w-14 shrink-0 font-semibold">{l.tranche}</span>
                    <span className="min-w-0 flex-1 basis-64">
                      <button
                        type="button"
                        className="cursor-pointer text-left hover:underline"
                        onClick={() => surFiche(l)}
                      >
                        {l.nature ?? "Sans description"}
                      </button>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[l.adresse, l.ville].filter(Boolean).join(", ")}
                      </span>
                      <RepereDemande ligne={l} />
                    </span>
                    <span className="tabnum w-24 text-right">
                      {l.montant ? money0(l.montant) : "À chiffrer"}
                    </span>
                    <span className="w-56 text-xs text-muted-foreground">
                      {etatConsultation(l)}
                    </span>
                    <Button size="sm" variant="outline" onClick={() => surSaisir(key)}>
                      Saisir un devis
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
