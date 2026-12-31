import { useEffect, useState, type ChangeEvent } from "react";
import { Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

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
import { Textarea } from "@/components/ui/textarea";
import type { Fournisseur, FournisseurContact } from "@/lib/fournisseurs";

export default function ModifierFournisseurDialog({
  open,
  onClose,
  fournisseur,
  contacts,
  onSave,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  fournisseur: Fournisseur | null;
  contacts: FournisseurContact[];
  onSave: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const [form, setForm] = useState(() => ({
    nom: fournisseur?.nom ?? "",
    adresse: fournisseur?.adresse ?? "",
    complementAdresse: fournisseur?.complement_adresse ?? "",
    codePostal: fournisseur?.code_postal ?? "",
    ville: fournisseur?.ville ?? "",
    pays: fournisseur?.pays ?? "",
    siteWeb: fournisseur?.site_web ?? "",
    notes: fournisseur?.notes ?? "",
    contacts: (contacts ?? []).map((c) => ({
      id: c.id as string | null,
      nom: c.nom,
      fonction: c.fonction ?? "",
      email: c.email ?? "",
      telephone: c.telephone ?? "",
    })),
  }));

  // Réinitialise le formulaire à chaque ouverture (données rechargées depuis la base).
  useEffect(() => {
    if (!open) return;
    setForm({
      nom: fournisseur?.nom ?? "",
      adresse: fournisseur?.adresse ?? "",
      complementAdresse: fournisseur?.complement_adresse ?? "",
      codePostal: fournisseur?.code_postal ?? "",
      ville: fournisseur?.ville ?? "",
      pays: fournisseur?.pays ?? "",
      siteWeb: fournisseur?.site_web ?? "",
      notes: fournisseur?.notes ?? "",
      contacts: (contacts ?? []).map((c) => ({
        id: c.id as string | null,
        nom: c.nom,
        fonction: c.fonction ?? "",
        email: c.email ?? "",
        telephone: c.telephone ?? "",
      })),
    });
  }, [open, fournisseur, contacts]);

  const setField =
    (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((p) => ({ ...p, [k]: e.target.value }));

  const setContact =
    (i: number, k: "nom" | "fonction" | "email" | "telephone") =>
    (e: ChangeEvent<HTMLInputElement>) =>
      setForm((p) => ({
        ...p,
        contacts: p.contacts.map((c, idx) => (idx === i ? { ...c, [k]: e.target.value } : c)),
      }));

  const addContact = () =>
    setForm((p) => ({
      ...p,
      contacts: [...p.contacts, { id: null, nom: "", fonction: "", email: "", telephone: "" }],
    }));

  const removeContact = (i: number) =>
    setForm((p) => ({ ...p, contacts: p.contacts.filter((_, idx) => idx !== i) }));

  const submit = () => {
    if (!fournisseur) return;
    if (!form.nom.trim()) {
      toast.error("Le nom est obligatoire.");
      return;
    }
    onSave({
      id: fournisseur.id,
      nom: form.nom.trim(),
      adresse: form.adresse.trim() || null,
      complementAdresse: form.complementAdresse.trim() || null,
      codePostal: form.codePostal.trim() || null,
      ville: form.ville.trim() || null,
      pays: form.pays.trim() || null,
      siteWeb: form.siteWeb.trim() || null,
      notes: form.notes.trim() || null,
      contacts: form.contacts
        .filter((c) => c.nom.trim() !== "")
        .map((c) => ({
          id: c.id || undefined,
          nom: c.nom.trim(),
          fonction: c.fonction.trim() || null,
          email: c.email.trim() || null,
          telephone: c.telephone.trim() || null,
        })),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-4" /> Modifier les informations
          </DialogTitle>
          <DialogDescription>
            Données enregistrées dans le référentiel fournisseur (fournisseurs,
            fournisseurs_contacts). Les tables sources restent immuables.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Identité</p>
            <Labeled label="Nom entreprise *">
              <Input value={form.nom} onChange={setField("nom")} placeholder="Entreprise Dupont" />
            </Labeled>
          </div>

          <div className="sm:col-span-2">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Coordonnées</p>
          </div>
          <Labeled label="Adresse">
            <Input value={form.adresse} onChange={setField("adresse")} />
          </Labeled>
          <Labeled label="Complément d'adresse">
            <Input value={form.complementAdresse} onChange={setField("complementAdresse")} />
          </Labeled>
          <Labeled label="Code postal">
            <Input value={form.codePostal} onChange={setField("codePostal")} />
          </Labeled>
          <Labeled label="Ville">
            <Input value={form.ville} onChange={setField("ville")} />
          </Labeled>
          <Labeled label="Pays">
            <Input value={form.pays} onChange={setField("pays")} />
          </Labeled>
          <Labeled label="Site web">
            <Input value={form.siteWeb} onChange={setField("siteWeb")} />
          </Labeled>

          <div className="space-y-3 sm:col-span-2">
            <p className="text-xs font-semibold text-muted-foreground">Contacts</p>
            {form.contacts.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucun contact. Cliquez sur « Ajouter un contact ».
              </p>
            ) : (
              form.contacts.map((c, i) => (
                <div key={c.id ?? `nouveau-${i}`} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-muted-foreground">Contact {i + 1}</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-destructive"
                      onClick={() => removeContact(i)}
                    >
                      <Trash2 className="size-3.5" /> Supprimer
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Labeled label="Nom *">
                      <Input
                        value={c.nom}
                        onChange={setContact(i, "nom")}
                        placeholder="Jean DUPONT"
                      />
                    </Labeled>
                    <Labeled label="Fonction">
                      <Input
                        value={c.fonction}
                        onChange={setContact(i, "fonction")}
                        placeholder="Directeur"
                      />
                    </Labeled>
                    <Labeled label="Email">
                      <Input
                        value={c.email}
                        onChange={setContact(i, "email")}
                        placeholder="contact@entreprise.fr"
                      />
                    </Labeled>
                    <Labeled label="Téléphone">
                      <Input
                        value={c.telephone}
                        onChange={setContact(i, "telephone")}
                        placeholder="01 23 45 67 89"
                      />
                    </Labeled>
                  </div>
                </div>
              ))
            )}
            <Button size="sm" variant="outline" onClick={addContact}>
              <Plus className="size-3.5" /> Ajouter un contact
            </Button>
          </div>

          <div className="sm:col-span-2">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Notes</p>
            <Labeled label="Notes internes">
              <Textarea
                value={form.notes}
                onChange={setField("notes")}
                rows={3}
                placeholder="Notes internes…"
              />
            </Labeled>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={pending}>
            <Save className="size-4" /> {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
