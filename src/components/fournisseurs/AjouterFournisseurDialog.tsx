import { useState, type ChangeEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Segments } from "@/components/commun/Segments";
import ChoisirDepuisFactures from "@/components/fournisseurs/ChoisirDepuisFactures";
import Labeled from "@/components/Labeled";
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
import { Label } from "@/components/ui/label";

export default function AjouterFournisseurDialog({
  open,
  onClose,
  onSave,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const [mode, setMode] = useState<"factures" | "saisie">("factures");
  const [form, setForm] = useState({
    nom: "",
    adresse: "",
    complementAdresse: "",
    codePostal: "",
    ville: "",
    pays: "",
    siteWeb: "",
    notes: "",
    contact1Nom: "",
    contact1Fonction: "",
    contact1Email: "",
    contact1Telephone: "",
    contact2Nom: "",
    contact2Fonction: "",
    contact2Email: "",
    contact2Telephone: "",
    aliasSuivi: "",
    aliasPsp: "",
  });
  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    if (!form.nom.trim()) {
      toast.error("Le nom est obligatoire.");
      return;
    }
    const contacts = [
      {
        nom: form.contact1Nom,
        fonction: form.contact1Fonction,
        email: form.contact1Email,
        telephone: form.contact1Telephone,
      },
      {
        nom: form.contact2Nom,
        fonction: form.contact2Fonction,
        email: form.contact2Email,
        telephone: form.contact2Telephone,
      },
    ]
      .filter((c) => c.nom.trim() !== "")
      .map((c) => ({
        nom: c.nom.trim(),
        fonction: c.fonction.trim() || null,
        email: c.email.trim() || null,
        telephone: c.telephone.trim() || null,
      }));
    const aliases: {
      source: "travaux_commandes" | "psp_import_rows";
      identifiantSource: string;
    }[] = [];
    if (form.aliasSuivi.trim())
      aliases.push({ source: "travaux_commandes", identifiantSource: form.aliasSuivi.trim() });
    if (form.aliasPsp.trim())
      aliases.push({ source: "psp_import_rows", identifiantSource: form.aliasPsp.trim() });

    onSave({
      nom: form.nom.trim(),
      adresse: form.adresse.trim() || null,
      complementAdresse: form.complementAdresse.trim() || null,
      codePostal: form.codePostal.trim() || null,
      ville: form.ville.trim() || null,
      pays: form.pays.trim() || null,
      siteWeb: form.siteWeb.trim() || null,
      notes: form.notes.trim() || null,
      contacts,
      aliases,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl grid-cols-[minmax(0,1fr)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="size-4" /> Ajouter des fournisseurs
          </DialogTitle>
          <DialogDescription>
            {mode === "factures"
              ? "Cochez ceux qui ont facturé, puis enregistrez-les comme entreprises ou comme syndics."
              : "Les identifiants du suivi annuel et de l'historique des commandes relient la fiche à ses commandes."}
          </DialogDescription>
        </DialogHeader>
        <Segments
          label="Façon d'ajouter"
          valeur={mode}
          surChange={setMode}
          className="justify-self-start"
          options={[
            { valeur: "factures", label: "Depuis les factures" },
            { valeur: "saisie", label: "Saisie manuelle" },
          ]}
        />
        {mode === "factures" ? (
          <ChoisirDepuisFactures surFini={onClose} />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Labeled label="Nom *">
                <Input value={form.nom} onChange={set("nom")} placeholder="Entreprise Dupont" />
              </Labeled>
              <div className="space-y-1">
                <Label className="text-xs">Identifiants sources (alias)</Label>
                <div className="grid grid-cols-1 gap-2">
                  <Input
                    value={form.aliasSuivi}
                    onChange={set("aliasSuivi")}
                    placeholder="Suivi annuel — ex. 12562"
                  />
                  <Input
                    value={form.aliasPsp}
                    onChange={set("aliasPsp")}
                    placeholder="Historique CMD (FRAN_NUM) — ex. 218021"
                  />
                </div>
              </div>
              <Labeled label="Adresse">
                <Input value={form.adresse} onChange={set("adresse")} />
              </Labeled>
              <Labeled label="Complément adresse">
                <Input value={form.complementAdresse} onChange={set("complementAdresse")} />
              </Labeled>
              <Labeled label="Code postal">
                <Input value={form.codePostal} onChange={set("codePostal")} />
              </Labeled>
              <Labeled label="Ville">
                <Input value={form.ville} onChange={set("ville")} />
              </Labeled>
              <Labeled label="Pays">
                <Input value={form.pays} onChange={set("pays")} />
              </Labeled>
              <Labeled label="Site web">
                <Input value={form.siteWeb} onChange={set("siteWeb")} />
              </Labeled>
              <div className="sm:col-span-2">
                <Labeled label="Notes">
                  <Input value={form.notes} onChange={set("notes")} />
                </Labeled>
              </div>
              <div className="space-y-3 rounded-lg border p-3 sm:col-span-2">
                <p className="text-xs font-semibold text-muted-foreground">Responsable 1</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Labeled label="Nom">
                    <Input value={form.contact1Nom} onChange={set("contact1Nom")} />
                  </Labeled>
                  <Labeled label="Fonction">
                    <Input value={form.contact1Fonction} onChange={set("contact1Fonction")} />
                  </Labeled>
                  <Labeled label="Email">
                    <Input value={form.contact1Email} onChange={set("contact1Email")} />
                  </Labeled>
                  <Labeled label="Téléphone">
                    <Input value={form.contact1Telephone} onChange={set("contact1Telephone")} />
                  </Labeled>
                </div>
                <p className="pt-2 text-xs font-semibold text-muted-foreground">Responsable 2</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Labeled label="Nom">
                    <Input value={form.contact2Nom} onChange={set("contact2Nom")} />
                  </Labeled>
                  <Labeled label="Fonction">
                    <Input value={form.contact2Fonction} onChange={set("contact2Fonction")} />
                  </Labeled>
                  <Labeled label="Email">
                    <Input value={form.contact2Email} onChange={set("contact2Email")} />
                  </Labeled>
                  <Labeled label="Téléphone">
                    <Input value={form.contact2Telephone} onChange={set("contact2Telephone")} />
                  </Labeled>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Annuler
              </Button>
              <Button onClick={submit} disabled={pending}>
                {pending ? "Création…" : "Créer le fournisseur"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
