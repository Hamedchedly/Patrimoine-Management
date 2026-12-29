import { lazy, Suspense, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Menu, Search, X } from "lucide-react";

import { signalerBug } from "@/components/bugs/BugReportWidget";
import { RechercheGlobale } from "@/components/RechercheGlobale";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { construireSearchAdresses } from "@/lib/adresses";
import { LABELS, ROUTES } from "@/lib/navigation";
import { getEtatSite } from "@/lib/site.functions";
import { cn } from "@/lib/utils";

// Écrans d'administration : chargés seulement à l'ouverture.
const ParametresDialog = lazy(() =>
  import("@/components/ParametresDialog").then((m) => ({ default: m.ParametresDialog })),
);
const BugReportsDashboard = lazy(() =>
  import("@/components/bugs/BugReportsDashboard").then((m) => ({ default: m.BugReportsDashboard })),
);
const ModeleMailEditor = lazy(() => import("@/components/preparation-psp/ModeleMailEditor"));

type Panneau = "parametres" | "mails" | "signalements" | null;
type Lien = { to: string; label: string; search?: unknown; exact?: boolean };

const PRINCIPAUX: Lien[] = [
  { to: ROUTES.accueil, label: LABELS.accueil, exact: true },
  { to: ROUTES.dashboard, label: LABELS.dashboard },
  { to: ROUTES.preparation, label: LABELS.preparation },
  { to: ROUTES.arbitrages, label: LABELS.arbitrages },
  { to: ROUTES.operations, label: LABELS.operations },
];
const REFERENTIELS: Lien[] = [
  { to: ROUTES.adresses, label: LABELS.adresses, search: construireSearchAdresses({}) },
  { to: ROUTES.fournisseurs, label: LABELS.fournisseurs },
  { to: ROUTES.donnees, label: LABELS.donnees },
];
const IMPORTS: Lien[] = [
  { to: ROUTES.importSuivi, label: LABELS.importSuivi },
  { to: ROUTES.importPatrimoine, label: LABELS.importPatrimoine },
  { to: ROUTES.importCmd, label: LABELS.importCmd },
];

const CLASSE_LIEN =
  "flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
const CLASSE_ACTIF = "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary";
const CLASSE_ITEM =
  "flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted";

function MenuDeroulant({
  label,
  align = "start",
  children,
}: {
  label: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <button type="button" className={CLASSE_LIEN}>
          {label}
          <ChevronDown className="size-3.5" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-72 p-1.5" onClick={() => setOuvert(false)}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

const ItemsLiens = ({ liens }: { liens: Lien[] }) => (
  <>
    {liens.map((l) => (
      <Link
        key={l.to}
        to={l.to as never}
        search={(l.search ?? {}) as never}
        className={CLASSE_ITEM}
        activeProps={{ className: cn(CLASSE_ITEM, "bg-primary/10 font-medium text-primary") }}
        activeOptions={{ exact: l.exact ?? false, includeSearch: false }}
      >
        {l.label}
      </Link>
    ))}
  </>
);

/** Barre de navigation globale : cinq écrans de travail, référentiels, administration. */
export default function AppNavigation() {
  const [panneau, setPanneau] = useState<Panneau>(null);
  const [recherche, setRecherche] = useState(false);
  const [menuMobile, setMenuMobile] = useState(false);
  const fetchEtat = useServerFn(getEtatSite);
  const { data: etat } = useQuery({
    queryKey: ["etat-site"],
    queryFn: () => fetchEtat(),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  const dateImport = etat?.dernierImport ? new Date(etat.dernierImport) : null;
  const anciennete = dateImport ? (Date.now() - dateImport.getTime()) / 86_400_000 : 0;

  const actionsAdmin = (
    <>
      <div className="my-1 border-t" />
      <button type="button" className={CLASSE_ITEM} onClick={() => setPanneau("parametres")}>
        Paramètres
      </button>
      <button type="button" className={CLASSE_ITEM} onClick={() => setPanneau("mails")}>
        Modèles de mail
      </button>
      <div className="my-1 border-t" />
      <button type="button" className={CLASSE_ITEM} onClick={signalerBug}>
        Signaler un problème sur cette page
      </button>
      <button type="button" className={CLASSE_ITEM} onClick={() => setPanneau("signalements")}>
        Voir les signalements
      </button>
    </>
  );

  const compteur = etat?.aRapprocher ? (
    <span
      className="tabnum rounded-full bg-warning/20 px-1.5 text-xs font-medium text-warning-text"
      title={`${etat.aRapprocher} commandes ${etat.exercice} à rapprocher d'une opération`}
    >
      {etat.aRapprocher}
    </span>
  ) : null;

  return (
    <nav aria-label="Navigation principale" className="sticky top-0 z-40 border-b bg-card">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Aller au contenu
      </a>
      <div className="mx-auto flex h-14 max-w-[1900px] items-center gap-1 px-4 sm:px-6">
        <Link to="/" className="mr-3 shrink-0 text-sm font-semibold">
          Patrimoine <span className="text-primary">S11</span>
        </Link>

        <div className="hidden items-center gap-0.5 lg:flex">
          {PRINCIPAUX.map((l) => (
            <Link
              key={l.to}
              to={l.to as never}
              className={CLASSE_LIEN}
              activeOptions={{ exact: l.exact ?? false, includeSearch: false }}
              activeProps={{ className: cn(CLASSE_LIEN, CLASSE_ACTIF), "aria-current": "page" }}
            >
              {l.label}
              {l.to === ROUTES.operations ? compteur : null}
            </Link>
          ))}
          <MenuDeroulant label="Référentiels">
            <ItemsLiens liens={REFERENTIELS} />
          </MenuDeroulant>
        </div>

        <div className="ml-auto flex items-center gap-1">
          {dateImport ? (
            <Link
              to={ROUTES.importSuivi}
              className={cn(
                "hidden shrink-0 rounded-md px-2 py-1 text-xs hover:bg-muted xl:block",
                anciennete > 31 ? "text-warning-text" : "text-muted-foreground",
              )}
              title="Date du dernier import du suivi annuel. Cliquez pour importer un fichier plus récent."
            >
              Données du {dateImport.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setRecherche(true)}
            className="flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <Search className="size-4" aria-hidden />
            <span className="hidden sm:inline">Rechercher</span>
            <kbd className="hidden rounded border bg-card px-1 font-sans text-xs xl:inline">
              Ctrl K
            </kbd>
            <span className="sr-only sm:hidden">Rechercher</span>
          </button>
          <div className="hidden lg:block">
            <MenuDeroulant label="Admin" align="end">
              <ItemsLiens liens={IMPORTS} />
              {actionsAdmin}
            </MenuDeroulant>
          </div>
          <button
            type="button"
            className={cn(CLASSE_LIEN, "lg:hidden")}
            aria-expanded={menuMobile}
            onClick={() => setMenuMobile((o) => !o)}
          >
            {menuMobile ? <X className="size-5" /> : <Menu className="size-5" />}
            <span className="sr-only">Menu</span>
          </button>
        </div>
      </div>

      {menuMobile ? (
        <div
          className="absolute inset-x-0 top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b bg-card p-3 lg:hidden"
          onClick={() => setMenuMobile(false)}
        >
          <ItemsLiens liens={PRINCIPAUX} />
          <p className="px-3 pb-1 pt-3 text-xs text-muted-foreground">Référentiels</p>
          <ItemsLiens liens={REFERENTIELS} />
          <p className="px-3 pb-1 pt-3 text-xs text-muted-foreground">Admin</p>
          <ItemsLiens liens={IMPORTS} />
          {actionsAdmin}
        </div>
      ) : null}

      <RechercheGlobale ouvert={recherche} surOuvert={setRecherche} />
      <Suspense fallback={null}>
        {panneau === "parametres" ? (
          <ParametresDialog open onClose={() => setPanneau(null)} />
        ) : null}
        {panneau === "mails" ? <ModeleMailEditor ouvert onFermer={() => setPanneau(null)} /> : null}
        {panneau === "signalements" ? (
          <BugReportsDashboard open onOpenChange={(o) => !o && setPanneau(null)} />
        ) : null}
      </Suspense>
    </nav>
  );
}
