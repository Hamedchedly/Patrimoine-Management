import { RotateCcw } from "lucide-react";

import NiveauBadge from "@/components/NiveauBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ORDRE_NIVEAU, type ActiviteEffective } from "@/lib/fournisseurs/analyse";

export default function ReinitialiserActivitesDialog({
  open,
  onClose,
  activites,
  onConfirmer,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  activites: ActiviteEffective[];
  onConfirmer: () => void;
  pending: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="size-4" /> Réinitialiser les niveaux d'activité ?
          </DialogTitle>
          <DialogDescription>
            Les décisions manuelles seront supprimées et le calcul automatique reprendra le dessus.
            Les coordonnées, contacts et notes ne sont pas concernés.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Corps d'état</TableHead>
                <TableHead>Actuel</TableHead>
                <TableHead>Calcul automatique</TableHead>
                <TableHead>Effet</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activites.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-4 text-center text-sm text-muted-foreground">
                    Aucune activité.
                  </TableCell>
                </TableRow>
              ) : (
                activites.map((a) => {
                  const actuel = a.niveau;
                  const auto = a.niveau_auto;
                  let effet: string;
                  let classe = "text-muted-foreground";
                  if (auto == null) {
                    effet = "Sera retirée du profil automatique";
                    classe = "text-destructive";
                  } else if (actuel === auto) {
                    effet = "Inchangée";
                    classe = "text-muted-foreground";
                  } else if (
                    (ORDRE_NIVEAU[actuel ?? "occasionnel"] ?? 3) < (ORDRE_NIVEAU[auto] ?? 3)
                  ) {
                    effet = "Descendra";
                    classe = "text-destructive";
                  } else {
                    effet = "Montera";
                    classe = "text-success";
                  }
                  return (
                    <TableRow key={a.code}>
                      <TableCell className="whitespace-nowrap text-xs">{a.corps_etat}</TableCell>
                      <TableCell>
                        <NiveauBadge niveau={actuel} />
                      </TableCell>
                      <TableCell>
                        {auto ? (
                          <NiveauBadge niveau={auto} />
                        ) : (
                          <span className="text-xs text-muted-foreground">Aucun historique</span>
                        )}
                      </TableCell>
                      <TableCell className={`text-xs font-semibold ${classe}`}>{effet}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Annuler
          </Button>
          <Button variant="destructive" onClick={onConfirmer} disabled={pending}>
            <RotateCcw className="size-4" /> Réinitialiser
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
