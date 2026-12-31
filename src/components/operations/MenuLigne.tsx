/** Actions d'une opération : l'étape suivante en clair, le reste dans un menu. */
import {
  CalendarRange,
  CircleCheck,
  FileInput,
  FileText,
  MapPin,
  MoreHorizontal,
  Paperclip,
  Send,
  Trash2,
  Undo2,
  ArrowRight,
} from "lucide-react";

import { useFiches } from "@/components/fiches/fiches";
import type { ActionsLigne } from "@/components/operations/CarteOperation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { estEcartee, type LigneOperation } from "@/lib/kanban/lignes";
import { RANG_COLONNE_KANBAN } from "@/lib/kanban/view";
import { cn } from "@/lib/utils";

const rang = (l: LigneOperation) => RANG_COLONNE_KANBAN[l.colonne];
/** Avant la commande : l'opération avance par le choix de l'étape suivante. */
const aFaireAvancer = (l: LigneOperation) =>
  l.kind === "op" && rang(l) <= RANG_COLONNE_KANBAN.commande_a_passer;
const aTerminer = (l: LigneOperation) =>
  !aFaireAvancer(l) && rang(l) < RANG_COLONNE_KANBAN.fin_des_travaux;

export function ActionPrincipale({
  l,
  actions,
  compacte = false,
}: {
  l: LigneOperation;
  actions: ActionsLigne;
  /** Dans le tableau : l'icône seule tant que l'écran est trop étroit pour le libellé. */
  compacte?: boolean;
}) {
  if (!aFaireAvancer(l) && !aTerminer(l)) return null;
  const avancer = aFaireAvancer(l);
  const [texte, titre, Icone] = avancer
    ? (["Étape suivante", "Étape suivante", ArrowRight] as const)
    : l.signaleeTerminee
      ? (["Pièces jointes", "Joindre facture ou PV", Paperclip] as const)
      : ([
          "Déclarer terminée",
          "Signaler la fin des travaux et joindre facture ou PV",
          CircleCheck,
        ] as const);
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("h-7 px-2", avancer && "text-primary")}
      title={titre}
      onClick={() => (avancer ? actions.surEtape(l) : actions.surDeclarer(l))}
    >
      <Icone className="size-3.5" aria-hidden />
      <span className={cn(compacte && "max-2xl:sr-only")}>{texte}</span>
    </Button>
  );
}

export function MenuLigne({ l, actions }: { l: LigneOperation; actions: ActionsLigne }) {
  const { ouvrir } = useFiches();
  const passee = l.kind === "op" ? l.carte.commandePassee : null;
  const saisie = passee && passee.statut !== "confirme" ? passee : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          aria-label={`Actions : ${l.tranche}, ${l.nature ?? "sans description"}`}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {l.kind === "op" ? (
          <DropdownMenuItem onSelect={() => actions.surFiche(l)}>
            <FileText aria-hidden /> Ouvrir la fiche
          </DropdownMenuItem>
        ) : null}
        {aFaireAvancer(l) ? (
          <DropdownMenuItem onSelect={() => actions.surEtape(l)}>
            <ArrowRight aria-hidden /> Étape suivante
          </DropdownMenuItem>
        ) : null}
        {aTerminer(l) || l.kind === "cmd" ? (
          <DropdownMenuItem onSelect={() => actions.surDeclarer(l)}>
            <CircleCheck aria-hidden />
            {l.signaleeTerminee || rang(l) >= RANG_COLONNE_KANBAN.fin_des_travaux
              ? "Pièces jointes"
              : "Déclarer terminée"}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => actions.surPlanifier(l)}>
          <CalendarRange aria-hidden /> Dates et points avant travaux
        </DropdownMenuItem>
        {aFaireAvancer(l) && !estEcartee(l) ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => actions.surDemanderDevis(l)}>
              <Send aria-hidden /> Demander un devis
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.surSaisirDevis(l)}>
              <FileInput aria-hidden /> Saisir un devis reçu
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => ouvrir({ type: "lieu", lieu: { tranche: l.tranche } })}>
          <MapPin aria-hidden /> Fiche de la tranche
        </DropdownMenuItem>
        {l.signaleeTerminee || saisie ? <DropdownMenuSeparator /> : null}
        {l.signaleeTerminee ? (
          <DropdownMenuItem onSelect={() => actions.surRetirerSignalement(l)}>
            <Undo2 aria-hidden /> Retirer le signalement de fin
          </DropdownMenuItem>
        ) : saisie ? (
          <DropdownMenuItem danger onSelect={() => actions.surSupprimerCommande(saisie.id)}>
            <Trash2 aria-hidden /> Supprimer la commande saisie
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
