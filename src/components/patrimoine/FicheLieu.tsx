/** Fiche complète d'un lieu, ouverte par-dessus n'importe quelle page. */
import { useMemo, useState } from "react";

import { EtatChargement, EtatErreur, EtatVide } from "@/components/commun/Etats";
import { useFiches } from "@/components/fiches/fiches";
import ArianeLieu from "@/components/patrimoine/ArianeLieu";
import FichePatrimoine, { type VueFiche } from "@/components/patrimoine/FichePatrimoine";
import { useDialoguesLieu } from "@/components/patrimoine/useDialoguesLieu";
import { usePatrimoine } from "@/components/patrimoine/usePatrimoine";
import { estGarage } from "@/lib/adresses";
import { completerLieu, construireArbre, lotsDuLieu, type Lieu } from "@/lib/patrimoine.arbre";

export default function FicheLieu({
  lieu: demande,
  surChoix,
}: {
  lieu: Lieu;
  surChoix: (lieu: Lieu) => void;
}) {
  const { ouvrir } = useFiches();
  const { patrimoine, lots, lignes, erreurLignes, reperes, exercice, infosTranche } =
    usePatrimoine();
  const { surLocataire, surTravaux, surEtiquette, etiquettes, dialogues } = useDialoguesLieu();
  const [vue, setVue] = useState<VueFiche | undefined>();

  const visibles = useMemo(() => lots.filter((l) => !estGarage(l)), [lots]);
  const arbre = useMemo(() => construireArbre(visibles), [visibles]);
  const lieu = useMemo(() => completerLieu(lots, demande), [lots, demande]);
  const lotsTous = useMemo(() => lotsDuLieu(lots, lieu), [lots, lieu]);
  const lotsVisibles = useMemo(() => lotsTous.filter((l) => !estGarage(l)), [lotsTous]);

  if (patrimoine.error)
    return (
      <EtatErreur
        titre="Impossible de charger le patrimoine"
        erreur={patrimoine.error}
        surReessayer={() => void patrimoine.refetch()}
      />
    );
  if (patrimoine.isPending) return <EtatChargement libelle="Chargement du patrimoine…" />;
  if (!lotsTous.length)
    return (
      <EtatVide
        titre={lieu.tranche ? `Tranche ${lieu.tranche} introuvable` : "Lieu introuvable"}
        texte="Aucun lot du patrimoine importé ne correspond."
      />
    );
  return (
    <>
      <FichePatrimoine
        lieu={lieu}
        arbre={arbre}
        lots={lotsVisibles}
        lotsTous={lotsTous}
        lignes={lignes}
        erreurLignes={erreurLignes}
        reperes={reperes}
        exercice={exercice}
        etiquettes={etiquettes}
        infosTranche={infosTranche(lieu)}
        vue={vue}
        surVue={setVue}
        surChoix={surChoix}
        surLot={(code) => ouvrir({ type: "lot", code })}
        surLocataire={surLocataire}
        surTravaux={surTravaux}
        surEtiquette={surEtiquette}
        surCommande={(id) => ouvrir({ type: "commande", id })}
        ariane={<ArianeLieu lieu={lieu} aller={surChoix} />}
      />
      {dialogues}
    </>
  );
}
