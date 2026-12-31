import { Badge } from "@/components/ui/badge";
import { NIVEAU_LABEL, NIVEAU_TON, type ProfilNiveau } from "@/lib/fournisseurs/analyse";

/**
 * Badge de niveau d'activité (principal / secondaire / occasionnel) — couleur et
 * libellé centralisés (NIVEAU_LABEL / NIVEAU_TON). Même rendu partout.
 */
export default function NiveauBadge({ niveau }: { niveau: ProfilNiveau | null | undefined }) {
  const cle = niveau ?? "occasionnel";
  return <Badge variant={NIVEAU_TON[cle] ?? "neutre"}>{NIVEAU_LABEL[cle]}</Badge>;
}
