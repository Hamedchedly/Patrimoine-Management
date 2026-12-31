/** Arborescence du patrimoine : ville, tranche, rue, entrée. Le nom choisit, la flèche déplie. */
import { useEffect, useState, type ReactNode } from "react";
import { Building2, ChevronRight, DoorOpen, Layers, MapPin, Signpost } from "lucide-react";

import { numeroDe, type Lieu, type VilleArbre } from "@/lib/patrimoine.arbre";
import { rueDe } from "@/lib/adresses";
import { cn } from "@/lib/utils";

const cle = (...parties: string[]) => parties.join("|");

export default function ArbrePatrimoine({
  arbre,
  lieu,
  surChoix,
}: {
  arbre: VilleArbre[];
  /** Lieu affiché ; absent pendant une recherche. */
  lieu: Lieu | undefined;
  surChoix: (lieu: Lieu) => void;
}) {
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const { ville, tranche, rue } = lieu ?? {};

  // Le lieu affiché est toujours visible dans l'arbre, quel que soit le chemin pour y arriver.
  useEffect(() => {
    if (!ville) return;
    setOuverts((avant) => {
      const suivant = new Set(avant).add(ville);
      if (tranche) suivant.add(cle(ville, tranche));
      if (tranche && rue) suivant.add(cle(ville, tranche, rueDe(rue)));
      return suivant;
    });
  }, [ville, tranche, rue]);

  const basculer = (k: string) =>
    setOuverts((avant) => {
      const suivant = new Set(avant);
      if (!suivant.delete(k)) suivant.add(k);
      return suivant;
    });

  return (
    <nav aria-label="Arborescence du patrimoine" className="p-1.5 text-sm">
      <Noeud
        niveau={0}
        icone={<Layers />}
        libelle="Tout le secteur"
        compte={arbre.reduce((s, v) => s + v.nbLots, 0)}
        actif={!!lieu && !ville}
        surChoix={() => surChoix({})}
      />
      {arbre.map((v) => (
        <Noeud
          key={v.ville}
          niveau={0}
          icone={<MapPin />}
          libelle={v.ville}
          compte={v.nbLots}
          actif={ville === v.ville && !tranche}
          ouvert={ouverts.has(v.ville)}
          surBascule={() => basculer(v.ville)}
          surChoix={() => surChoix({ ville: v.ville })}
        >
          {v.tranches.map((t) => {
            const ici = { ville: v.ville, tranche: t.code };
            return (
              <Noeud
                key={t.code}
                niveau={1}
                icone={<Building2 />}
                libelle={`Tranche ${t.code}`}
                compte={t.nbLots}
                actif={ville === v.ville && tranche === t.code && !rue}
                ouvert={ouverts.has(cle(v.ville, t.code))}
                surBascule={() => basculer(cle(v.ville, t.code))}
                surChoix={() => surChoix(ici)}
              >
                {t.rues.map((r) => {
                  const entree = (
                    e: (typeof r.entrees)[number],
                    niveau: number,
                    libelle: string,
                  ) => (
                    <Noeud
                      key={e.adresse}
                      niveau={niveau}
                      icone={<DoorOpen />}
                      libelle={libelle}
                      titre={e.libelle}
                      compte={e.lots.length}
                      actif={ville === v.ville && tranche === t.code && rue === e.adresse}
                      surChoix={() => surChoix({ ...ici, rue: e.adresse })}
                    />
                  );
                  if (r.entrees.length === 1)
                    return entree(r.entrees[0]!, 2, r.entrees[0]!.libelle);
                  const k = cle(v.ville, t.code, r.rue);
                  return (
                    <Noeud
                      key={r.rue}
                      niveau={2}
                      icone={<Signpost />}
                      libelle={r.rue}
                      compte={r.nbLots}
                      ouvert={ouverts.has(k)}
                      surBascule={() => basculer(k)}
                      surChoix={() => basculer(k)}
                    >
                      {r.entrees.map((e) => entree(e, 3, numeroDe(e, r.rue)))}
                    </Noeud>
                  );
                })}
              </Noeud>
            );
          })}
        </Noeud>
      ))}
    </nav>
  );
}

function Noeud({
  niveau,
  icone,
  libelle,
  titre,
  compte,
  actif = false,
  ouvert,
  surBascule,
  surChoix,
  children,
}: {
  niveau: number;
  icone: ReactNode;
  libelle: string;
  titre?: string;
  compte: number;
  actif?: boolean;
  ouvert?: boolean;
  surBascule?: () => void;
  surChoix: () => void;
  children?: ReactNode;
}) {
  return (
    <>
      <div
        className={cn(
          "flex items-center rounded-md pr-2 hover:bg-muted",
          actif && "bg-accent font-medium text-accent-foreground hover:bg-accent",
        )}
        style={{ paddingLeft: niveau * 14 }}
      >
        {surBascule ? (
          <button
            type="button"
            aria-expanded={!!ouvert}
            aria-label={`${ouvert ? "Replier" : "Déplier"} ${libelle}`}
            onClick={surBascule}
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <ChevronRight className={cn("size-3.5 transition-transform", ouvert && "rotate-90")} />
          </button>
        ) : (
          <span className="w-7 shrink-0" />
        )}
        <button
          type="button"
          title={titre ?? libelle}
          aria-current={actif ? "true" : undefined}
          onClick={surChoix}
          className="flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
        >
          {icone}
          <span className="truncate">{libelle}</span>
        </button>
        <span className="tabnum shrink-0 pl-2 text-xs font-normal text-muted-foreground">
          {compte}
        </span>
      </div>
      {ouvert ? children : null}
    </>
  );
}
