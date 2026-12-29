/**
 * V9 — IMPORT DE LA PROGRAMMATION : aperçu avant enregistrement.
 *
 * Après lecture du fichier Excel : combien de lignes seront créées, combien
 * sont déjà dans la programmation, combien ont une TR inconnue. L'utilisateur
 * enregistre en un clic (lignes « à créer » uniquement) ou garde l'ancien
 * comportement (affichage local, rien d'enregistré).
 */
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { money0 } from "@/lib/formats";
import type { DecisionImport, PlanImport } from "@/lib/psp/import.programmation";

const DECISION: Record<DecisionImport, { label: string; classe: string }> = {
  creer: { label: "À créer", classe: "bg-emerald-600 text-white" },
  doublon: { label: "Déjà présente", classe: "bg-slate-200 text-slate-700" },
  tranche_inconnue: { label: "TR inconnue", classe: "bg-amber-100 text-amber-800" },
};

export default function ImportProgrammationDialog({
  fichier,
  plan,
  erreursLecture,
  ouvert,
  onFermer,
  onEnregistrer,
  onAfficherSeulement,
}: {
  fichier: string;
  plan: PlanImport | null;
  erreursLecture: string[];
  ouvert: boolean;
  onFermer: () => void;
  onEnregistrer: () => Promise<void>;
  onAfficherSeulement: () => void;
}) {
  const [filtre, setFiltre] = useState<DecisionImport | "toutes">("toutes");
  const [enCours, setEnCours] = useState(false);
  if (!plan) return null;
  const visibles = plan.lignes.filter((l) => filtre === "toutes" || l.decision === filtre);

  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,980px)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm">Importer la programmation : {fichier}</DialogTitle>
          <DialogDescription>
            {plan.lignes.length} ligne(s) lue(s). Seules les lignes « À créer » seront enregistrées
            dans la programmation (origine « esquisse »). Elles restent modifiables ensuite.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 sm:grid-cols-4">
          {(
            [
              ["creer", plan.aCreer, `${money0(plan.totalACreer)} programmés`],
              ["doublon", plan.doublons, "même TR, corps d'état et nature"],
              ["tranche_inconnue", plan.tranchesInconnues, "absentes du patrimoine"],
            ] as const
          ).map(([d, n, aide]) => (
            <button
              key={d}
              type="button"
              onClick={() => setFiltre(filtre === d ? "toutes" : d)}
              className={`rounded-lg border p-2 text-left ${filtre === d ? "ring-2 ring-primary" : ""}`}
            >
              <span className="block text-[10px] font-semibold uppercase text-muted-foreground">
                {DECISION[d].label}
              </span>
              <span className="block text-lg font-bold">{n}</span>
              <span className="block text-[10px] text-muted-foreground">{aide}</span>
            </button>
          ))}
          <div className="rounded-lg border p-2 text-[10px] text-muted-foreground">
            {erreursLecture.length === 0 ? (
              "Aucune anomalie de lecture."
            ) : (
              <>
                <span className="block font-semibold text-amber-800">
                  {erreursLecture.length} anomalie(s) de lecture
                </span>
                {erreursLecture.slice(0, 3).map((e) => (
                  <span key={e} className="block">
                    {e}
                  </span>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[760px] text-[11px]">
            <thead className="bg-muted/50 text-left text-[10px] uppercase text-muted-foreground">
              <tr>
                <th className="px-2 py-1">Ligne</th>
                <th className="px-2 py-1">TR</th>
                <th className="px-2 py-1">C</th>
                <th className="px-2 py-1">Corps d'état</th>
                <th className="px-2 py-1">Nature des travaux</th>
                <th className="px-2 py-1 text-right">Total</th>
                <th className="px-2 py-1">Décision</th>
              </tr>
            </thead>
            <tbody>
              {visibles.slice(0, 300).map((l) => (
                <tr key={l.ligne} className="border-t">
                  <td className="px-2 py-1 text-muted-foreground">{l.ligne}</td>
                  <td className="px-2 py-1 font-semibold">{l.tranche}</td>
                  <td className="px-2 py-1">
                    {l.categorie}
                    {l.categorie_deduite && (
                      <span
                        className="ml-1 text-[9px] text-amber-700"
                        title="C déduite du corps d'état"
                      >
                        (déduite)
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-1">{l.corps_etat ?? "—"}</td>
                  <td className="px-2 py-1">{l.nature_travaux}</td>
                  <td className="px-2 py-1 text-right">{l.total > 0 ? money0(l.total) : "—"}</td>
                  <td className="px-2 py-1">
                    <Badge className={`${DECISION[l.decision].classe} text-[9px]`}>
                      {DECISION[l.decision].label}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length > 300 && (
            <p className="p-2 text-[10px] text-muted-foreground">
              300 premières lignes affichées sur {visibles.length}.
            </p>
          )}
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={enCours}
            onClick={onAfficherSeulement}
            title="Affiche le fichier dans le tableau sans rien enregistrer (comme avant)"
          >
            Afficher sans enregistrer
          </Button>
          <Button
            size="sm"
            disabled={enCours || plan.aCreer === 0}
            onClick={async () => {
              setEnCours(true);
              try {
                await onEnregistrer();
              } finally {
                setEnCours(false);
              }
            }}
          >
            {enCours ? "Enregistrement…" : `Enregistrer ${plan.aCreer} opération(s)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
