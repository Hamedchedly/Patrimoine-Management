/** Fenêtres ouvertes depuis la fiche d'un lieu : locataire, travaux, étiquette de tranche. */
import { useState } from "react";

import { useFiches } from "@/components/fiches/fiches";
import { FicheLocataire, TravauxDialog } from "@/components/patrimoine/FichesLot";
import { EtiquetteTrancheEditeur } from "@/components/tranches/EtiquetteTranche";
import type { LotItem } from "@/lib/adresses";
import type { TravauxScope } from "@/lib/isis/functions";
import { useEtiquettesTranches } from "@/lib/tranches/etiquettes.hooks";

export function useDialoguesLieu() {
  const { ouvrir } = useFiches();
  const [locataire, setLocataire] = useState<LotItem | null>(null);
  const [travaux, setTravaux] = useState<TravauxScope | null>(null);
  const [etiquette, setEtiquette] = useState<string | null>(null);
  const { etiquettesParTranche, refetch } = useEtiquettesTranches();
  return {
    surLocataire: setLocataire,
    surTravaux: setTravaux,
    surEtiquette: setEtiquette,
    etiquettes: etiquettesParTranche,
    dialogues: (
      <>
        <EtiquetteTrancheEditeur
          open={!!etiquette}
          trancheCode={etiquette}
          etiquette={etiquette ? etiquettesParTranche[etiquette] : undefined}
          onOpenChange={(o) => {
            if (!o) setEtiquette(null);
          }}
          onSaved={() => void refetch()}
        />
        <FicheLocataire lot={locataire} onClose={() => setLocataire(null)} />
        <TravauxDialog
          scope={travaux}
          onClose={() => setTravaux(null)}
          onOpenCommande={(id) => id && ouvrir({ type: "commande", id })}
        />
      </>
    ),
  };
}
