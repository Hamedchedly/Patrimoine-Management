/** Vos tâches à cocher et vos notes libres. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import Panneau from "@/components/pilotage/Panneau";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { messageErreur } from "@/lib/erreurs";
import {
  enregistrerNote,
  getNotes,
  type Note,
  type SaisieNote,
} from "@/lib/pilotage/notes.functions";

export default function Notes() {
  const lire = useServerFn(getNotes);
  const ecrire = useServerFn(enregistrerNote);
  const cache = useQueryClient();
  const notes = useQuery({ queryKey: ["notes-accueil"], queryFn: () => lire(), retry: false });
  const [texte, setTexte] = useState("");

  const envoyer = async (data: SaisieNote) => {
    try {
      await ecrire({ data });
      await cache.invalidateQueries({ queryKey: ["notes-accueil"] });
      return true;
    } catch (e) {
      toast.error(messageErreur(e).texte);
      return false;
    }
  };
  const ajouter = async (tache: boolean) => {
    if (texte.trim() && (await envoyer({ texte, tache }))) setTexte("");
  };

  const ligne = (n: Note) => (
    <li key={n.id} className="flex items-start gap-2 py-1.5 text-sm">
      {n.tache ? (
        <input
          type="checkbox"
          className="mt-1 size-4 accent-primary"
          aria-label={`Fait : ${n.texte}`}
          checked={n.fait}
          onChange={(e) => void envoyer({ id: n.id, fait: e.target.checked })}
        />
      ) : null}
      <span
        className={`flex-1 whitespace-pre-wrap ${n.fait ? "text-muted-foreground line-through" : ""}`}
      >
        {n.texte}
      </span>
      <button
        type="button"
        aria-label={`Supprimer : ${n.texte}`}
        className="cursor-pointer text-muted-foreground hover:text-destructive"
        onClick={() => void envoyer({ id: n.id, supprimer: true })}
      >
        <Trash2 className="size-3.5" />
      </button>
    </li>
  );
  const liste = notes.data ?? [];

  return (
    <Panneau titre="Mes tâches et notes">
      <div className="p-4">
        {notes.isError ? (
          <p className="text-sm text-muted-foreground">
            Les notes ne sont pas encore activées dans la base.
          </p>
        ) : (
          <>
            <Textarea
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              rows={2}
              aria-label="Nouvelle tâche ou note"
              placeholder="Écrire une tâche ou une note…"
            />
            <div className="mt-2 flex gap-2">
              <Button size="sm" disabled={!texte.trim()} onClick={() => void ajouter(true)}>
                Ajouter une tâche
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!texte.trim()}
                onClick={() => void ajouter(false)}
              >
                Ajouter une note
              </Button>
            </div>
            {liste.length ? (
              <ul className="mt-2 max-h-72 divide-y overflow-auto">{liste.map(ligne)}</ul>
            ) : null}
          </>
        )}
      </div>
    </Panneau>
  );
}
