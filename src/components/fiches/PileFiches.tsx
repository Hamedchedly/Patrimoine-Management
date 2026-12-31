/** Affiche les fiches ouvertes par-dessus la page (voir `fiches.tsx`). */
import { useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import CommandeFicheDialog from "@/components/CommandeFicheDialog";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { PANNEAU_LATERAL } from "@/components/commun/panneau";
import { pageDeFiche, useFiches, usePileFiches, type Fiche } from "@/components/fiches/fiches";
import FicheFournisseur, {
  type RechercheFicheFournisseur,
} from "@/components/fournisseurs/FicheFournisseur";
import { CLES_OPERATIONS, useLignesOperations } from "@/components/operations/useLignesOperations";
import FicheLieu from "@/components/patrimoine/FicheLieu";
import { FicheLogement } from "@/components/patrimoine/FichesLot";
import { useDialoguesLieu } from "@/components/patrimoine/useDialoguesLieu";
import { usePatrimoine } from "@/components/patrimoine/usePatrimoine";
import SuiviOperationFiche from "@/components/suivi/SuiviOperationFiche";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import type { LotItem } from "@/lib/adresses";
import { getFournisseursList } from "@/lib/fournisseurs/functions";
import { trouverCommande } from "@/lib/travaux/dashboard.functions";
import { cn } from "@/lib/utils";

type Props<T extends Fiche["type"]> = {
  fiche: Extract<Fiche, { type: T }>;
  fermer: () => void;
};

export default function PileFiches() {
  const pile = usePileFiches();
  const { fermer } = useFiches();
  return pile.map((f, i) => {
    // La place dans la pile, et non le contenu : une fiche peut changer de lieu sans se refermer.
    const cle = `${i}-${f.type}-${f.type === "lieu" ? "" : JSON.stringify(f)}`;
    switch (f.type) {
      case "commande":
        return <Commande key={cle} fiche={f} fermer={fermer} />;
      case "fournisseur":
        return <Fournisseur key={cle} fiche={f} fermer={fermer} />;
      case "operation":
        return <Operation key={cle} fiche={f} fermer={fermer} />;
      case "lieu":
        return <LieuOuvert key={cle} fiche={f} fermer={fermer} />;
      case "lot":
        return <Lot key={cle} fiche={f} fermer={fermer} />;
    }
  });
}

/** Panneau latéral d'une fiche : son contenu défile, la page reste derrière. */
function PanneauFiche({
  titre,
  fiche,
  fermer,
  large,
  children,
}: {
  titre: string;
  fiche: Fiche;
  fermer: () => void;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && fermer()}>
      <DialogContent className={cn(PANNEAU_LATERAL, large ? "max-w-5xl sm:w-[94%]" : "max-w-2xl")}>
        <div className="flex min-h-12 shrink-0 items-center gap-4 border-b py-2 pl-5 pr-12">
          <DialogTitle className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">
            {titre}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Fiche ouverte sur la page en cours
          </DialogDescription>
          <Link
            {...pageDeFiche(fiche)}
            className="shrink-0 text-xs font-medium text-primary hover:underline"
          >
            Ouvrir en pleine page
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-background">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

function Commande({ fiche, fermer }: Props<"commande">) {
  const chercher = useServerFn(trouverCommande);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["commande-par-numero", fiche.numero],
    queryFn: () => chercher({ data: { numero: fiche.numero ?? "" } }),
    enabled: !fiche.id && !!fiche.numero,
    staleTime: 60_000,
  });
  const id = fiche.id ?? data?.id ?? null;
  if (!id && !data?.exportee)
    return (
      <PanneauFiche titre={`Commande ${fiche.numero ?? ""}`} fiche={fiche} fermer={fermer}>
        <div className="p-5">
          {error ? (
            <EtatErreur erreur={error} surReessayer={() => void refetch()} />
          ) : isPending ? (
            <EtatChargement libelle="Chargement de la commande…" />
          ) : (
            <EtatVide
              titre={`Commande ${fiche.numero} introuvable`}
              texte="Elle n'est ni dans le suivi annuel ni dans l'export des commandes importés."
            />
          )}
        </div>
      </PanneauFiche>
    );
  return (
    <CommandeFicheDialog
      open
      commandeId={id}
      commande={data?.exportee ?? null}
      numero={fiche.numero}
      fournisseur={data?.fournisseur ?? null}
      onClose={fermer}
      readOnly
    />
  );
}

const memeNom = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), "fr", { sensitivity: "base" }) === 0;

function Fournisseur({ fiche, fermer }: Props<"fournisseur">) {
  const lister = useServerFn(getFournisseursList);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["fournisseurs", "fiches"],
    queryFn: () => lister({ data: {} }),
    enabled: !fiche.id,
    staleTime: 60_000,
  });
  const { nom, numero } = fiche;
  const trouve = useMemo(() => {
    const avecFiche = (data?.fournisseurs ?? []).filter((f) => f.id);
    return (
      (numero && avecFiche.find((f) => f.identifiants.includes(numero))) ||
      (nom && avecFiche.find((f) => memeNom(f.nom, nom))) ||
      null
    );
  }, [data, nom, numero]);
  const id = fiche.id ?? trouve?.id;
  const [recherche, setRecherche] = useState<RechercheFicheFournisseur>({});
  return (
    <PanneauFiche
      titre="Fiche fournisseur"
      fiche={id ? { ...fiche, id } : fiche}
      fermer={fermer}
      large
    >
      {id ? (
        <FicheFournisseur
          fournisseurId={id}
          recherche={recherche}
          surRecherche={(patch) => setRecherche((r) => ({ ...r, ...patch }))}
          enPanneau
        />
      ) : (
        <div className="p-5">
          {error ? (
            <EtatErreur erreur={error} surReessayer={() => void refetch()} />
          ) : isPending ? (
            <EtatChargement libelle="Chargement du fournisseur…" />
          ) : (
            <EtatVide
              titre={`Pas encore de fiche pour ${nom ?? `le fournisseur ${numero}`}`}
              texte="Vous pouvez la créer à partir de ses factures ou à la main."
              action={
                <Button asChild variant="outline">
                  <Link to="/fournisseurs" search={{ ajouter: true }}>
                    Ajouter des fournisseurs
                  </Link>
                </Button>
              }
            />
          )}
        </div>
      )}
    </PanneauFiche>
  );
}

function Operation({ fiche, fermer }: Props<"operation">) {
  const cache = useQueryClient();
  const { ops, parId } = useLignesOperations();
  const operation = parId.get(fiche.id);
  if (operation)
    return (
      <SuiviOperationFiche
        operation={operation}
        onClose={fermer}
        onRefresh={async () => {
          await Promise.all(CLES_OPERATIONS.map((k) => cache.invalidateQueries({ queryKey: [k] })));
        }}
      />
    );
  return (
    <PanneauFiche titre="Opération" fiche={fiche} fermer={fermer}>
      <div className="p-5">
        {ops.error ? (
          <EtatErreur erreur={ops.error} surReessayer={() => void ops.refetch()} />
        ) : ops.isPending ? (
          <EtatChargement libelle="Chargement de l'opération…" />
        ) : (
          <EtatVide titre="Opération introuvable" texte="Elle a peut-être été supprimée." />
        )}
      </div>
    </PanneauFiche>
  );
}

function LieuOuvert({ fiche, fermer }: Props<"lieu">) {
  const { remplacer } = useFiches();
  return (
    <PanneauFiche titre="Fiche patrimoine" fiche={fiche} fermer={fermer} large>
      <div className="p-4">
        <FicheLieu lieu={fiche.lieu} surChoix={(lieu) => remplacer({ type: "lieu", lieu })} />
      </div>
    </PanneauFiche>
  );
}

function Lot({ fiche, fermer }: Props<"lot">) {
  const { ouvrir } = useFiches();
  const { patrimoine, lots } = usePatrimoine();
  const { surLocataire, dialogues } = useDialoguesLieu();
  const lot: LotItem | undefined = lots.find((l) => l.code_patrimoine === fiche.code);
  if (!lot)
    return (
      <PanneauFiche titre={`Lot ${fiche.code}`} fiche={fiche} fermer={fermer}>
        <div className="p-5">
          {patrimoine.error ? (
            <EtatErreur erreur={patrimoine.error} surReessayer={() => void patrimoine.refetch()} />
          ) : patrimoine.isPending ? (
            <EtatChargement libelle="Chargement du logement…" />
          ) : (
            <EtatVide
              titre={`Lot ${fiche.code} introuvable`}
              texte="Ce code ne correspond à aucun lot du patrimoine."
              action={
                <Button asChild variant="outline">
                  <Link to="/adresses" search={{ q: fiche.code }}>
                    Chercher dans Patrimoine
                  </Link>
                </Button>
              }
            />
          )}
        </div>
      </PanneauFiche>
    );
  return (
    <>
      <FicheLogement
        lot={lot}
        onClose={fermer}
        onOpenCommande={(id) => id && ouvrir({ type: "commande", id })}
        onOpenLocataire={() => surLocataire(lot)}
      />
      {dialogues}
    </>
  );
}
