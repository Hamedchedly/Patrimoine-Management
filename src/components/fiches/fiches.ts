/**
 * Fiches par-dessus l'écran en cours. Toute mention d'une commande, d'un fournisseur, d'une
 * opération, d'un lieu ou d'un logement passe par `LienFiche` : la fiche s'ouvre sans quitter la
 * page, et Ctrl + clic garde la page complète dans un nouvel onglet.
 *
 * Les fiches ouvertes sont empilées dans l'historique du navigateur : « Retour » ferme la dernière.
 */
import { useMemo } from "react";
import {
  linkOptions,
  useHydrated,
  useRouter,
  useRouterState,
  type LinkProps,
} from "@tanstack/react-router";

import type { LigneOperation } from "@/lib/kanban/lignes";
import type { Lieu } from "@/lib/patrimoine.arbre";

export type Fiche =
  | { type: "commande"; id?: string | undefined; numero?: string | undefined }
  | {
      type: "fournisseur";
      id?: string | undefined;
      numero?: string | undefined;
      nom?: string | undefined;
    }
  | { type: "operation"; id: string }
  | { type: "lieu"; lieu: Lieu }
  | { type: "lot"; code: string };

declare module "@tanstack/history" {
  interface HistoryState {
    fiches?: Fiche[];
  }
}

const VIDE: Fiche[] = [];

/** Fiches ouvertes, de la première à la dernière. */
export function usePileFiches(): Fiche[] {
  const pile = useRouterState({ select: (s) => s.location.state.fiches });
  // Le serveur ne connaît pas l'historique du navigateur.
  return useHydrated() ? (pile ?? VIDE) : VIDE;
}

export function useFiches() {
  const router = useRouter();
  return useMemo(() => {
    const poser = (fiches: Fiche[], replace: boolean) =>
      void router.navigate({
        to: ".",
        search: true,
        hash: true,
        state: (s: object) => ({ ...s, fiches }),
        replace,
        resetScroll: false,
      } as never);
    const pile = () => router.state.location.state.fiches ?? VIDE;
    return {
      ouvrir: (f: Fiche) => poser([...pile(), f], false),
      /** Change la dernière fiche sans en empiler une autre. */
      remplacer: (f: Fiche) => poser([...pile().slice(0, -1), f], true),
      fermer: () => router.history.back(),
    };
  }, [router]);
}

/** La page complète qui correspond à une fiche. */
export function pageDeFiche(f: Fiche): LinkProps {
  switch (f.type) {
    case "commande":
      return linkOptions({
        to: "/dashboard-travaux",
        search: { commande: f.numero, de: undefined, a: undefined },
      }) as LinkProps;
    case "fournisseur":
      return (
        f.id
          ? linkOptions({
              to: "/fournisseurs/$fournisseurId",
              params: { fournisseurId: f.id },
              search: { cmd: undefined, annee: undefined },
            })
          : linkOptions({ to: "/fournisseurs", search: { q: f.numero ?? f.nom } })
      ) as LinkProps;
    case "operation":
      return linkOptions({ to: "/operations", search: { op: f.id } }) as LinkProps;
    case "lieu":
      return linkOptions({ to: "/adresses", search: { ...f.lieu } }) as LinkProps;
    case "lot":
      return linkOptions({ to: "/adresses", search: { lot: f.code } }) as LinkProps;
  }
}

export const ficheCommande = (numero: string | null | undefined): Fiche | null =>
  numero ? { type: "commande", numero } : null;

export const ficheFournisseur = (
  nom: string | null | undefined,
  numero?: string | null | undefined,
): Fiche | null =>
  nom || numero
    ? { type: "fournisseur", nom: nom ?? undefined, numero: numero?.trim() || undefined }
    : null;

export const ficheTranche = (tranche: string | null | undefined): Fiche | null =>
  tranche ? { type: "lieu", lieu: { tranche } } : null;

/** La fiche d'une ligne d'opérations : l'opération, ou sa commande quand elle est hors PSP. */
export const ficheDeLigne = (l: LigneOperation): Fiche | null =>
  l.kind === "op" ? { type: "operation", id: l.key } : ficheCommande(l.numero);
