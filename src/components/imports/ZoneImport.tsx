/** Dépôt d'un fichier Excel, commun aux imports : étapes, clic ou glisser-déposer. */
import { useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { FileSpreadsheet, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { fichierEnAttente, oublierFichier } from "@/lib/imports/detecter";
import { cn } from "@/lib/utils";

export default function ZoneImport({
  aide,
  etapes,
  occupe,
  surFichier,
  children,
}: {
  aide: string;
  /** Ce qui va se passer, dans l'ordre. */
  etapes: string[];
  occupe: boolean;
  surFichier: (fichier: File) => void;
  /** Réglage à faire avant de choisir le fichier. */
  children?: ReactNode;
}) {
  const champ = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const chemin = useRouterState({ select: (r) => r.location.pathname });
  // Fichier venu de « Déposer un fichier » : proposé ici, lancé seulement sur demande.
  const [pret, setPret] = useState(() => (chemin === "/imports" ? null : fichierEnAttente()));
  return (
    <div className="space-y-3">
      <ol className="grid gap-2 sm:grid-cols-3">
        {etapes.map((e, i) => (
          <li
            key={e}
            className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
          >
            <span className="tabnum flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
              {i + 1}
            </span>
            {e}
          </li>
        ))}
      </ol>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!occupe) setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSurvol(false);
          const f = e.dataTransfer.files[0];
          if (f && !occupe) surFichier(f);
        }}
        className={cn(
          "space-y-5 rounded-lg border border-dashed bg-card p-8 text-center",
          survol && "border-primary bg-primary/5",
        )}
      >
        {children}
        {pret ? (
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-primary bg-primary/5 p-3 text-sm">
            <span>
              Fichier prêt : <strong>{pret.name}</strong>
            </span>
            <Button
              size="sm"
              disabled={occupe}
              onClick={() => {
                oublierFichier();
                setPret(null);
                surFichier(pret);
              }}
            >
              Lancer l'import
            </Button>
          </div>
        ) : null}
        <FileSpreadsheet className="mx-auto size-8 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{aide}</p>
        <input
          ref={champ}
          type="file"
          accept=".xlsx,.xls"
          aria-label="Fichier Excel"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) surFichier(f);
          }}
        />
        <Button disabled={occupe} onClick={() => champ.current?.click()}>
          <Upload className="size-4" /> Choisir le fichier
        </Button>
        <p className="text-xs text-muted-foreground">ou glissez-le ici</p>
      </div>
    </div>
  );
}
