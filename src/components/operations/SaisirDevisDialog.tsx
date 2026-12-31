/** Saisie à la main d'un devis reçu : opération, entreprise, date, numéro, montant. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import PspFournisseurSearch, {
  type FournisseurSelection,
} from "@/components/preparation-psp/PspFournisseurSearch";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { messageErreur } from "@/lib/erreurs";
import { demandeOuverte, type OperationCandidate } from "@/lib/psp/devis.recus";
import { createPspDevis, updatePspDevis } from "@/lib/psp/prep.supabase.functions";

const aujourdhui = () => new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });

export default function SaisirDevisDialog({
  operations,
  operationInitiale,
  onFermer,
  onEnregistre,
}: {
  operations: OperationCandidate[];
  operationInitiale: string;
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const creer = useServerFn(createPspDevis);
  const completer = useServerFn(updatePspDevis);
  const [opId, setOpId] = useState(operationInitiale);
  const [entreprise, setEntreprise] = useState<FournisseurSelection | null>(null);
  const [date, setDate] = useState(aujourdhui);
  const [numero, setNumero] = useState("");
  const [montant, setMontant] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [enCours, setEnCours] = useState(false);
  // Repart à vide après « Enregistrer et saisir un autre ».
  const [saisie, setSaisie] = useState(0);

  const operation = operations.find((o) => o.id === opId);
  const valeur = Number(montant.replace(/\s/g, "").replace(",", "."));
  const complet = !!operation && !!entreprise?.nom && Number.isFinite(valeur) && valeur > 0;
  const consultees = [...new Set((operation?.demandes ?? []).map((d) => d.entreprise))].filter(
    Boolean,
  );

  const enregistrer = async (puisUnAutre: boolean) => {
    if (!complet) return;
    setEnCours(true);
    try {
      const devis = {
        entreprise: entreprise.nom.trim(),
        dateDevis: date || null,
        montant: valeur,
        statut: "recu" as const,
        documentReference: numero.trim() || null,
        ...(entreprise.id ? { fournisseurId: entreprise.id } : {}),
        ...(commentaire.trim() ? { commentaire: commentaire.trim() } : {}),
      };
      // Une demande en attente à cette entreprise est complétée plutôt que doublée.
      const demande = demandeOuverte(operation, entreprise.nom);
      if (demande) await completer({ data: { id: demande, ...devis } });
      else await creer({ data: { pspLigneId: operation.id, ...devis } });
      toast.success("Devis enregistré.");
      await onEnregistre();
      if (!puisUnAutre) return onFermer();
      setEntreprise(null);
      setNumero("");
      setMontant("");
      setCommentaire("");
      setSaisie((n) => n + 1);
    } catch (e) {
      toast.error(`Devis non enregistré. ${messageErreur(e).texte}`);
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,620px)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Saisir un devis reçu</DialogTitle>
          <DialogDescription>
            Si l'entreprise avait été consultée, sa demande est complétée.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <label className="block space-y-1">
            <span className="font-medium">Travaux</span>
            <select
              value={opId}
              onChange={(e) => setOpId(e.target.value)}
              className="block w-full rounded-md border bg-background px-2 py-2"
            >
              <option value="">Choisir les travaux…</option>
              {operations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.tranche} · {(o.nature ?? "Sans description").slice(0, 80)}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <span className="font-medium">Entreprise</span>
            {consultees.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {consultees.map((nom) => (
                  <Button
                    key={nom}
                    size="sm"
                    variant={entreprise?.nom === nom ? "default" : "outline"}
                    onClick={() => setEntreprise({ nom })}
                  >
                    {nom}
                  </Button>
                ))}
              </div>
            ) : null}
            <PspFournisseurSearch
              key={saisie}
              value={entreprise?.nom ?? ""}
              onSelect={setEntreprise}
              surTexte={(nom) => setEntreprise(nom.trim() ? { nom } : null)}
              placeholder="Chercher ou taper un nom d'entreprise…"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="font-medium">Date du devis</span>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">N° de devis</span>
              <Input value={numero} onChange={(e) => setNumero(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Montant (€)</span>
              <Input
                inputMode="decimal"
                value={montant}
                onChange={(e) => setMontant(e.target.value)}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-medium">Remarque (facultatif)</span>
            <Input value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
          </label>
        </div>
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            disabled={!complet || enCours}
            onClick={() => void enregistrer(true)}
          >
            Enregistrer et saisir un autre
          </Button>
          <Button disabled={!complet || enCours} onClick={() => void enregistrer(false)}>
            {enCours ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
