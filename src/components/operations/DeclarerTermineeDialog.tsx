import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ajouterFichierCloture,
  declarerTerminee,
  getUrlFichierCloture,
  supprimerFichierCloture,
  type ClotureKanban,
  type FichierCloture,
} from "@/lib/kanban/functions";
import type { CibleCloture } from "@/lib/kanban/reelles";

function Case({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded border border-border bg-card px-2 py-1.5 text-xs">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
        className="size-3.5 accent-primary"
      />
      {label}
    </label>
  );
}

/** Lit un fichier en base64 (pour le téléversement côté serveur). */
function lireFichierB64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error("Lecture du fichier impossible."));
    r.onload = () => {
      const data = typeof r.result === "string" ? r.result : "";
      resolve(data.slice(data.indexOf(",") + 1));
    };
    r.readAsDataURL(file);
  });
}

/** Taille lisible d'un fichier (Ko/Mo). */
const tailleLisible = (n: number): string =>
  n < 1_048_576 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1_048_576).toFixed(1)} Mo`;

/**
 * V8.28 — « Déclarer terminée » : signalement manuel de fin de travaux, en attente
 * de confirmation par l'import. Cases (facturé / PV de réception / rapport) +
 * note + pièces jointes (Supabase Storage, bucket « kanban-clotures »).
 */
export default function DeclarerTermineeDialog({
  cible,
  exercice,
  cloture,
  onClose,
  onSaved,
}: {
  cible: CibleCloture;
  exercice: number;
  cloture: ClotureKanban | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const declarer = useServerFn(declarerTerminee);
  const ajouterFichier = useServerFn(ajouterFichierCloture);
  const supprFichier = useServerFn(supprimerFichierCloture);
  const urlFichier = useServerFn(getUrlFichierCloture);

  const [facture, setFacture] = useState(cloture?.facture ?? false);
  const [pvReception, setPvReception] = useState(cloture?.pv_reception ?? false);
  const [rapport, setRapport] = useState(cloture?.rapport ?? false);
  const [note, setNote] = useState(cloture?.note ?? "");
  const [fichiers, setFichiers] = useState<FichierCloture[]>(cloture?.fichiers ?? []);
  const [pending, setPending] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const titre =
    cible.kind === "op"
      ? `TR ${cible.carte.tranche} · ${cible.carte.categorie}`
      : `TR ${cible.carte.tranche}${cible.carte.numeroCommande ? ` · n° ${cible.carte.numeroCommande}` : ""}`;
  const sousTitre =
    cible.kind === "op"
      ? [cible.carte.adresse, cible.carte.nature].filter(Boolean).join(" — ") || "—"
      : [cible.carte.adresse, cible.carte.ville, cible.carte.nature].filter(Boolean).join(" — ") ||
        "—";

  const commandeId =
    cible.kind === "cmd"
      ? cible.carte.key.startsWith("cmd:")
        ? cible.carte.key.slice(4)
        : undefined
      : undefined;

  const ouvrirFichier = async (f: FichierCloture) => {
    try {
      const u = await urlFichier({ data: { chemin: f.chemin } });
      window.open(u, "_blank", "noopener");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Ouverture du fichier impossible.");
    }
  };

  const retirerFichierExistant = async (f: FichierCloture) => {
    if (!cloture?.id) return;
    try {
      const r = await supprFichier({ data: { id: cloture.id, chemin: f.chemin } });
      setFichiers(r.fichiers);
      toast.success("Pièce jointe supprimée.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Suppression impossible.");
    }
  };

  const choisirFichiers = (files: FileList | null) => {
    if (!files) return;
    const places = 5 - fichiers.length - pending.length;
    if (places <= 0) return;
    const arr = Array.from(files).slice(0, places);
    setPending((p) => [...p, ...arr]);
  };

  const enregistrer = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const payload =
        cible.kind === "op"
          ? {
              exercice,
              pspLigneId: cible.carte.psp_ligne_id,
              facture,
              pvReception,
              rapport,
              note: note.trim() || null,
            }
          : { exercice, commandeId, facture, pvReception, rapport, note: note.trim() || null };
      const row = await declarer({ data: payload });
      for (const file of pending) {
        const b64 = await lireFichierB64(file);
        const r = await ajouterFichier({
          data: {
            id: row.id,
            nom: file.name,
            type: file.type || null,
            taille: file.size,
            contenuB64: b64,
          },
        });
        setFichiers(r.fichiers);
      }
      toast.success(
        cloture
          ? "Signalement « terminée » mis à jour."
          : "Travaux signalés terminés — à confirmer à l'import.",
      );
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,640px)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="size-4 text-success" /> Déclarer terminée — {titre}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {sousTitre} · exercice {exercice}. Signalement manuel, confirmé par le prochain import
            (l'état réel « Terminée »).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
              Éléments de clôture
            </p>
            <div className="flex flex-wrap gap-2">
              <Case label="Facturé" value={facture} onChange={setFacture} />
              <Case label="PV de réception" value={pvReception} onChange={setPvReception} />
              <Case label="Rapport" value={rapport} onChange={setRapport} />
            </div>
          </div>

          <div>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">Note (facultatif)</p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="w-full rounded-md border border-input bg-card px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-ring"
              placeholder="Commentaire de clôture…"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted-foreground">
                Pièces jointes ({fichiers.length + pending.length}/5)
              </p>
              <Button
                variant="outline"
                size="sm"
                className="h-6 text-xs"
                onClick={() => inputRef.current?.click()}
                disabled={busy || fichiers.length + pending.length >= 5}
              >
                <Paperclip className="size-3" /> Ajouter des fichiers
              </Button>
              <input
                ref={inputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  choisirFichiers(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {fichiers.length + pending.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucune pièce jointe (facture, PV de réception, rapport…).
              </p>
            ) : (
              <ul className="space-y-1">
                {fichiers.map((f) => (
                  <li
                    key={f.chemin}
                    className="flex items-center gap-2 rounded border border-border bg-card px-2 py-1 text-xs"
                  >
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate font-medium" title={f.nom}>
                      {f.nom}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {tailleLisible(f.taille)}
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void ouvrirFichier(f)}
                        className="rounded px-1 py-0.5 text-success hover:bg-success/10"
                        title="Ouvrir"
                      >
                        Ouvrir
                      </button>
                      <button
                        type="button"
                        onClick={() => void retirerFichierExistant(f)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                        title="Supprimer"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
                {pending.map((file, i) => (
                  <li
                    key={`${file.name}-${i}`}
                    className="flex items-center gap-2 rounded border border-dashed border-success/40 bg-success/10 px-2 py-1 text-xs"
                  >
                    <FileText className="size-3.5 shrink-0 text-success" />
                    <span className="truncate font-medium">{file.name}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {tailleLisible(file.size)} · à envoyer
                    </span>
                    <button
                      type="button"
                      onClick={() => setPending((p) => p.filter((_, j) => j !== i))}
                      className="ml-auto rounded p-0.5 text-muted-foreground hover:text-destructive"
                      title="Retirer"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button size="sm" onClick={() => void enregistrer()} disabled={busy}>
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {cloture ? "Mettre à jour" : "Déclarer terminée"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
