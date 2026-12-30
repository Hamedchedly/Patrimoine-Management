import { createFileRoute, redirect } from "@tanstack/react-router";

/** Ancienne adresse, conservée pour les favoris. */
export const Route = createFileRoute("/arbitrages")({
  beforeLoad: () => {
    throw redirect({ to: "/preparation-psp" });
  },
});
