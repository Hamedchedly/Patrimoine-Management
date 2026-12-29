/** Vues enregistrées : un jeu de filtres nommé, gardé dans ce navigateur. */
import { useEffect, useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Vue<T> = { nom: string; filtres: T };

export function VuesEnregistrees<T>({
  cle,
  actuelle,
  surAppliquer,
}: {
  cle: string;
  actuelle: T;
  surAppliquer: (filtres: T) => void;
}) {
  const stockage = `vues:${cle}`;
  const [vues, setVues] = useState<Vue<T>[]>([]);
  const [nom, setNom] = useState("");
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    try {
      setVues(JSON.parse(localStorage.getItem(stockage) ?? "[]") as Vue<T>[]);
    } catch {
      setVues([]);
    }
  }, [stockage]);

  const garder = (suite: Vue<T>[]) => {
    setVues(suite);
    localStorage.setItem(stockage, JSON.stringify(suite));
  };

  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9">
          <Bookmark className="size-4" /> Vues{vues.length ? ` (${vues.length})` : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-2 p-3">
        {vues.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Réglez vos filtres, puis donnez-leur un nom pour les retrouver en un clic.
          </p>
        ) : (
          <ul className="space-y-1">
            {vues.map((v) => (
              <li key={v.nom} className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-w-0 flex-1 justify-start"
                  onClick={() => {
                    surAppliquer(v.filtres);
                    setOuvert(false);
                  }}
                >
                  <span className="truncate">{v.nom}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Supprimer la vue ${v.nom}`}
                  onClick={() => garder(vues.filter((x) => x.nom !== v.nom))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex gap-2 border-t pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = nom.trim();
            if (!n) return;
            garder([...vues.filter((v) => v.nom !== n), { nom: n, filtres: actuelle }]);
            setNom("");
          }}
        >
          <Input
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Nom de la vue"
            aria-label="Nom de la vue"
            className="h-8"
          />
          <Button type="submit" size="sm" disabled={!nom.trim()}>
            Enregistrer
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
