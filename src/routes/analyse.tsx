import { createFileRoute, redirect } from "@tanstack/react-router";

/** Ancienne adresse, conservée pour les favoris. */
export const Route = createFileRoute("/analyse")({
  beforeLoad: () => {
    throw redirect({
      to: "/dashboard-travaux",
      search: { commande: undefined, de: undefined, a: undefined },
    });
  },
});
