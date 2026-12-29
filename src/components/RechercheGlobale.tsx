/** Recherche globale (Ctrl+K) : pages, tranches, adresses, logements, entreprises, commandes. */
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Command } from "cmdk";
import { Search } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { construireSearchAdresses } from "@/lib/adresses";
import { messageErreur } from "@/lib/erreurs";
import { LABELS, ROUTES } from "@/lib/navigation";
import { rechercherSite } from "@/lib/site.functions";

const PAGES = (Object.keys(ROUTES) as (keyof typeof ROUTES)[]).map((k) => ({
  to: ROUTES[k],
  label: LABELS[k],
}));

const sansAccent = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function RechercheGlobale({
  ouvert,
  surOuvert,
}: {
  ouvert: boolean;
  surOuvert: (o: boolean) => void;
}) {
  const [saisie, setSaisie] = useState("");
  const [q, setQ] = useState("");
  const naviguer = useNavigate();
  const chercher = useServerFn(rechercherSite);

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        surOuvert(true);
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [surOuvert]);

  useEffect(() => {
    const t = setTimeout(() => setQ(saisie.trim()), 220);
    return () => clearTimeout(t);
  }, [saisie]);

  const active = ouvert && q.length >= 2;
  const { data, isFetching, error } = useQuery({
    queryKey: ["recherche-site", q],
    queryFn: () => chercher({ data: { q } }),
    enabled: active,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const aller = (to: string, search?: unknown, params?: unknown) => {
    surOuvert(false);
    setSaisie("");
    void naviguer({ to, search, params } as never);
  };

  const pages = PAGES.filter((p) => sansAccent(p.label).includes(sansAccent(saisie.trim())));
  const r = active ? data : undefined;
  const nb = r ? Object.values(r).reduce((s, l) => s + l.length, 0) : 0;

  return (
    <Dialog open={ouvert} onOpenChange={surOuvert}>
      <DialogContent className="top-[12vh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:p-0">
        <DialogTitle className="sr-only">Rechercher dans le site</DialogTitle>
        <DialogDescription className="sr-only">
          Tapez au moins deux caractères, puis choisissez avec les flèches et Entrée.
        </DialogDescription>
        <Command shouldFilter={false} label="Rechercher dans le site">
          <div className="flex items-center gap-2 border-b px-4 pr-12">
            <Search className="size-4 text-muted-foreground" aria-hidden />
            <Command.Input
              value={saisie}
              onValueChange={setSaisie}
              placeholder="Tranche, adresse, locataire, entreprise, n° de commande…"
              className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </div>
          <Command.List className="max-h-[60vh] overflow-y-auto overscroll-contain p-2">
            {active && error ? (
              <p className="p-3 text-sm text-destructive">{messageErreur(error).texte}</p>
            ) : active && !isFetching && nb === 0 && pages.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">
                Aucun résultat pour « {saisie} ». Essayez un numéro de tranche ou une partie du nom.
              </p>
            ) : null}
            <Groupe titre="Pages" n={pages.length}>
              {pages.map((p) => (
                <Ligne
                  key={p.to}
                  id={`page-${p.to}`}
                  titre={p.label}
                  surChoix={() => aller(p.to)}
                />
              ))}
            </Groupe>
            <Groupe titre="Tranches" n={r?.tranches.length}>
              {r?.tranches.map((t) => (
                <Ligne
                  key={t.code}
                  id={`tr-${t.code}`}
                  titre={`Tranche ${t.code}`}
                  detail={t.ville}
                  surChoix={() =>
                    aller(
                      ROUTES.adresses,
                      construireSearchAdresses({ ville: t.ville, tranche: t.code }),
                    )
                  }
                />
              ))}
            </Groupe>
            <Groupe titre="Adresses" n={r?.adresses.length}>
              {r?.adresses.map((a) => (
                <Ligne
                  key={`${a.adresse}${a.tranche}`}
                  id={`ad-${a.adresse}-${a.ville}-${a.tranche}`}
                  titre={a.adresse}
                  detail={`${a.ville} · TR ${a.tranche}`}
                  surChoix={() =>
                    aller(
                      ROUTES.adresses,
                      construireSearchAdresses({
                        ville: a.ville,
                        tranche: a.tranche,
                        rue: a.adresse,
                      }),
                    )
                  }
                />
              ))}
            </Groupe>
            <Groupe titre="Logements" n={r?.logements.length}>
              {r?.logements.map((l) => (
                <Ligne
                  key={l.code}
                  id={`lo-${l.code}`}
                  titre={l.code}
                  detail={`${l.adresse} · ${l.ville}`}
                  surChoix={() => aller(ROUTES.adresses, { lot: l.code })}
                />
              ))}
            </Groupe>
            <Groupe titre="Opérations" n={r?.operations.length}>
              {r?.operations.map((o) => (
                <Ligne
                  key={o.id}
                  id={`op-${o.id}`}
                  titre={o.nature || "Opération sans description"}
                  detail={`TR ${o.tranche}`}
                  surChoix={() => aller(ROUTES.operations, { op: o.id })}
                />
              ))}
            </Groupe>
            <Groupe titre="Commandes" n={r?.commandes.length}>
              {r?.commandes.map((c) => (
                <Ligne
                  key={`${c.numero}${c.exercice}`}
                  id={`co-${c.numero}-${c.exercice}`}
                  titre={`${c.numero} · ${c.fournisseur}`}
                  detail={`${c.exercice ?? ""} ${c.descriptif}`}
                  surChoix={() => aller(ROUTES.dashboard, { commande: c.numero })}
                />
              ))}
            </Groupe>
            <Groupe titre="Entreprises" n={r?.fournisseurs.length}>
              {r?.fournisseurs.map((f) => (
                <Ligne
                  key={f.id}
                  id={`fo-${f.id}`}
                  titre={f.nom}
                  surChoix={() =>
                    aller("/fournisseurs/$fournisseurId", {}, { fournisseurId: f.id })
                  }
                />
              ))}
            </Groupe>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function Groupe({
  titre,
  n,
  children,
}: {
  titre: string;
  n: number | undefined;
  children: ReactNode;
}) {
  if (!n) return null;
  return (
    <Command.Group
      heading={titre}
      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground"
    >
      {children}
    </Command.Group>
  );
}

function Ligne({
  id,
  titre,
  detail,
  surChoix,
}: {
  id: string;
  titre: string;
  detail?: string;
  surChoix: () => void;
}) {
  return (
    <Command.Item
      value={id}
      onSelect={surChoix}
      className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm data-[selected=true]:bg-accent"
    >
      <span className="min-w-0 flex-1 truncate font-medium">{titre}</span>
      {detail ? (
        <span className="max-w-[55%] truncate text-xs text-muted-foreground">{detail}</span>
      ) : null}
    </Command.Item>
  );
}
