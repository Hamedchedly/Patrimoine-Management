import { createFileRoute } from "@tanstack/react-router";

import ArbitragesPage from "@/components/arbitrages/ArbitragesPage";

export const Route = createFileRoute("/arbitrages")({
  head: () => ({ meta: [{ title: "Arbitrages — Programmation PSP 2027-2031" }] }),
  component: ArbitragesPage,
});
