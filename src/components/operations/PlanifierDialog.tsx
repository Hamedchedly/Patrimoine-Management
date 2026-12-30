/** Planification d'une ligne : ce qui manque, les dates et les points avant travaux. */
import AvantTravaux from "@/components/operations/AvantTravaux";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { LigneOperation } from "@/lib/kanban/lignes";
import { PASTILLES, type Pastille } from "@/lib/pilotage/pastille";

export default function PlanifierDialog({
  ligne,
  pastille,
  onFermer,
}: {
  ligne: LigneOperation | null;
  pastille: Pastille | undefined;
  onFermer: () => void;
}) {
  const style = PASTILLES.find((p) => p.code === pastille?.couleur);
  return (
    <Dialog open={ligne !== null} onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogTitle className="text-base">
          {ligne?.tranche} · {ligne?.nature ?? "Sans description"}
        </DialogTitle>
        <DialogDescription>
          {style?.label}
          {pastille?.manques.length ? ` : ${pastille.manques.join(", ")}` : ""}
        </DialogDescription>
        {ligne?.kind === "op" ? (
          <AvantTravaux key={ligne.key} pspLigneId={ligne.key} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Cette commande vient du suivi importé : ses dates se mettent à jour au prochain import.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
