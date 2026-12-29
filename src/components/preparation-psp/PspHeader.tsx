import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, Download, HelpCircle, Plus, Settings2, Upload } from "lucide-react";

import PageHeader from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ANNEES_PSP_OFFICIEL } from "@/lib/psp/prep";

const COLONNES_FICHIER = [
  "TR (numéro de tranche)",
  "Arl/sect (référence ou secteur)",
  "ADRESSE",
  "Ville",
  "C (GT, GE ou CP)",
  "CORPS D'ÉTAT",
  "Ch. Op. (chargé d'opération)",
  "Ligne budgétaire",
  "NATURE TRAVAUX",
  "Remarques",
  ...ANNEES_PSP_OFFICIEL.map(String),
];

/** En-tête de la préparation : une action principale, le reste dans le menu « Fichier ». */
export default function PspHeader({
  onAjouter,
  onParametres,
  onExporter,
  onChargerEsquisse,
  figee,
  bas,
}: {
  /** Absent tant qu'aucune programmation n'existe ou quand elle est figée. */
  onAjouter: (() => void) | undefined;
  onParametres: () => void;
  onExporter: () => void;
  onChargerEsquisse: (file: File) => void;
  figee: boolean;
  bas?: ReactNode;
}) {
  const fichierRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const [aide, setAide] = useState(false);
  const choisir = (action: () => void) => () => {
    setMenu(false);
    action();
  };

  return (
    <>
      <PageHeader
        largeur="large"
        title={
          <>
            Préparation PSP {ANNEES_PSP_OFFICIEL[0]}-{ANNEES_PSP_OFFICIEL.at(-1)}
            <Badge variant={figee ? "secondary" : "outline"}>{figee ? "Figée" : "Brouillon"}</Badge>
          </>
        }
        subtitle="Programmation des travaux sur cinq ans, et préparation de l'année suivante."
        bas={bas}
      >
        <input
          ref={fichierRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          aria-label="Fichier de programmation"
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            if (fichier) onChargerEsquisse(fichier);
            e.target.value = "";
          }}
        />
        <Button variant="ghost" size="sm" onClick={onParametres}>
          <Settings2 className="size-4" />
          Paramètres
        </Button>
        <Popover open={menu} onOpenChange={setMenu}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">
              Fichier
              <ChevronDown className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-1">
            <EntreeMenu onClick={choisir(() => fichierRef.current?.click())}>
              <Upload /> Importer une programmation
            </EntreeMenu>
            <EntreeMenu onClick={choisir(onExporter)}>
              <Download /> Exporter en Excel
            </EntreeMenu>
            <EntreeMenu onClick={choisir(() => setAide(true))}>
              <HelpCircle /> Colonnes attendues à l'import
            </EntreeMenu>
          </PopoverContent>
        </Popover>
        {onAjouter ? (
          <Button size="sm" onClick={onAjouter}>
            <Plus className="size-4" />
            Ajouter une opération
          </Button>
        ) : null}
      </PageHeader>

      <Dialog open={aide} onOpenChange={setAide}>
        <DialogContent className="w-[min(94vw,480px)] sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Colonnes attendues à l'import</DialogTitle>
            <DialogDescription>
              Le fichier Excel doit contenir une ligne d'en-tête avec « TR », puis ces colonnes dans
              cet ordre.
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-1 pl-6 text-sm marker:text-muted-foreground">
            {COLONNES_FICHIER.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EntreeMenu({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground"
    >
      {children}
    </button>
  );
}
