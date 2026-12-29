import { createFileRoute, redirect } from "@tanstack/react-router";

/** Ancienne adresse, conservée pour les favoris. */
export const Route = createFileRoute("/pilotage")({
  beforeLoad: () => {
    throw redirect({ to: "/operations", search: { vue: "kanban" } });
  },
});
