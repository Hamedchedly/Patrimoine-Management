import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  Bug,
  Building2,
  CalendarRange,
  ChevronDown,
  ClipboardList,
  Database,
  LayoutDashboard,
  ListChecks,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  TriangleAlert,
  Truck,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { signalerBug } from "@/components/bugs/BugReportWidget";
import { Logo } from "@/components/Logo";
import { RechercheGlobale } from "@/components/RechercheGlobale";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import * as Tiroir from "@radix-ui/react-dialog";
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
const Cloche = lazy(() => import("@/components/pilotage/Cloche"));
const ModeleMailEditor = lazy(() => import("@/components/preparation-psp/ModeleMailEditor"));

const CREATIONS = [
  { label: "Nouvelle demande de travaux", to: ROUTES.operations, search: { creer: true } },
  { label: "Demander des devis", to: ROUTES.operations, search: { vue: "preparer" } },
  { label: "Préparer la programmation PSP", to: ROUTES.preparation, search: {} },
  { label: "Déposer un export Excel", to: ROUTES.imports, search: {} },
];

type Panneau = "parametres" | "mails" | "signalements" | null;
type Lien = { to: string; label: string; search?: unknown; exact?: boolean; icone?: LucideIcon };
type Groupe = { label: string; icone: LucideIcon; liens: Lien[] };

const PROGRAMMATION: Groupe = {
  label: "Programmation",
  icone: CalendarRange,
  liens: [
    { to: ROUTES.preparation, label: LABELS.preparation },
    { to: ROUTES.arbitrages, label: LABELS.arbitrages },
  ],
};
const DONNEES: Groupe = {
  label: "Imports et données",
  icone: Database,
  liens: [
    { to: ROUTES.imports, label: LABELS.imports },
    { to: ROUTES.donnees, label: LABELS.donnees },
    { to: ROUTES.importSuivi, label: LABELS.importSuivi },
    { to: ROUTES.factures, label: LABELS.factures },
    { to: ROUTES.importPatrimoine, label: LABELS.importPatrimoine },
    { to: ROUTES.importCmd, label: LABELS.importCmd },
  ],
};
// Rangés par ce qu'on vient faire : piloter, suivre le budget, préparer, consulter.
const SECTIONS: Array<{ titre: string; entrees: Array<Lien | Groupe> }> = [
  {
    titre: "Au quotidien",
    entrees: [
      { to: ROUTES.accueil, label: LABELS.accueil, exact: true, icone: LayoutDashboard },
      { to: ROUTES.operations, label: LABELS.operations, icone: ClipboardList },
      { to: ROUTES.alertes, label: LABELS.alertes, icone: TriangleAlert },
      { to: ROUTES.courriers, label: LABELS.courriers, icone: Mail },
    ],
  },
  {
    titre: "Budget",
    entrees: [
      { to: ROUTES.dashboard, label: LABELS.dashboard, icone: Wallet },
      { to: ROUTES.analyse, label: LABELS.analyse, icone: BarChart3 },
      PROGRAMMATION,
    ],
  },
  {
    titre: "Référentiel",
    entrees: [
      {
        to: ROUTES.adresses,
        label: LABELS.adresses,
        search: construireSearchAdresses({}),
        icone: Building2,
      },
      { to: ROUTES.fournisseurs, label: LABELS.fournisseurs, icone: Truck },
      DONNEES,
    ],
  },
];
const MENU = SECTIONS.flatMap((s) => s.entrees);
const CLE_MENU = "patrimoine:menu-reduit";

/** Page courante : « Programmation / Arbitrages » pour le fil d'Ariane. */
const filDAriane = (chemin: string): string[] => {
  for (const e of MENU) {
    if ("liens" in e) {
      // Le chemin le plus long d'abord : « /import » est aussi le début de « /import-psp ».
      const l = [...e.liens]
        .sort((a, b) => b.to.length - a.to.length)
        .find((x) => chemin.startsWith(x.to));
      if (l) return [e.label, l.label];
    } else if (e.exact ? chemin === e.to : chemin.startsWith(e.to)) return [e.label];
  }
  return [];
};

const CLASSE_LIEN =
  "flex h-9 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-sm text-sidebar-foreground/75 transition-colors hover:bg-white/5 hover:text-sidebar-foreground";
const CLASSE_ACTIF =
  "bg-white/10 font-medium text-sidebar-foreground shadow-[inset_2px_0_0_var(--sidebar-accent)]";

function Liens({
  liens,
  compteur,
  decale,
}: {
  liens: Lien[];
  compteur?: ReactNode;
  decale?: boolean;
}) {
  return (
    <>
      {liens.map((l) => (
        <Link
          key={l.to}
          to={l.to as never}
          search={(l.search ?? {}) as never}
          title={l.label}
          className={cn(CLASSE_LIEN, decale && "pl-10")}
          activeProps={{
            className: cn(CLASSE_LIEN, decale && "pl-10", CLASSE_ACTIF),
            "aria-current": "page",
          }}
          activeOptions={{ exact: l.exact ?? false, includeSearch: false }}
        >
          {l.icone ? <l.icone className="size-4 shrink-0" aria-hidden /> : null}
          <span className="libelle-menu min-w-0 flex-1 truncate">{l.label}</span>
          {l.to === ROUTES.operations ? compteur : null}
        </Link>
      ))}
    </>
  );
}

function GroupeMenu({ groupe, chemin }: { groupe: Groupe; chemin: string }) {
  const actif = groupe.liens.some((l) => chemin.startsWith(l.to));
  const [ouvert, setOuvert] = useState(false);
  const deplie = ouvert || actif;
  return (
    <div>
      <button
        type="button"
        className={CLASSE_LIEN}
        aria-expanded={deplie}
        title={groupe.label}
        onClick={() => setOuvert(!deplie)}
      >
        <groupe.icone className="size-4 shrink-0" aria-hidden />
        <span className="libelle-menu min-w-0 flex-1 truncate">{groupe.label}</span>
        <ChevronDown
          className={cn("libelle-menu size-3.5 transition-transform", deplie && "rotate-180")}
          aria-hidden
        />
      </button>
      {deplie ? <Liens liens={groupe.liens} decale /> : null}
    </div>
  );
}

/** Menu latéral permanent et barre supérieure (fil d'Ariane, recherche). */
export default function AppNavigation() {
  const [panneau, setPanneau] = useState<Panneau>(null);
  const [recherche, setRecherche] = useState(false);
  const [creer, setCreer] = useState(false);
  const [menuMobile, setMenuMobile] = useState(false);
  // La cloche lit toutes les opérations : elle attend que la page soit servie.
  const [clochePrete, setClochePrete] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setClochePrete(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const fetchEtat = useServerFn(getEtatSite);
  const { data: etat } = useQuery({
    queryKey: ["etat-site"],
    queryFn: () => fetchEtat(),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  const dateImport = etat?.dernierImport ? new Date(etat.dernierImport) : null;
  const anciennete = dateImport ? (Date.now() - dateImport.getTime()) / 86_400_000 : 0;

  const chemin = useRouterState({ select: (r) => r.location.pathname });
  const fil = filDAriane(chemin);

  const compteur = etat?.aRapprocher ? (
    <span
      className="libelle-menu tabnum rounded-full bg-warning px-1.5 text-xs font-medium text-warning-foreground"
      title={`${etat.aRapprocher} commandes ${etat.exercice} à rapprocher d'une opération`}
    >
      {etat.aRapprocher}
    </span>
  ) : null;

  const [reduit, setReduit] = useState(false);
  useEffect(() => setReduit(localStorage.getItem(CLE_MENU) === "1"), []);
  useEffect(() => {
    document.documentElement.dataset["menu"] = reduit ? "reduit" : "";
  }, [reduit]);
  const basculerMenu = () => {
    localStorage.setItem(CLE_MENU, reduit ? "0" : "1");
    setReduit(!reduit);
  };

  const outils = [
    { label: "Paramètres", icone: Settings, action: () => setPanneau("parametres") },
    { label: "Modèles de mail", icone: Mail, action: () => setPanneau("mails") },
    { label: "Signaler un problème", icone: Bug, action: signalerBug },
    { label: "Signalements", icone: ListChecks, action: () => setPanneau("signalements") },
  ];

  const menu = (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <Link to="/" className="mb-2 flex items-center gap-2.5 px-1.5 py-1" title="Accueil">
        <Logo className="size-8 shrink-0" />
        <span className="libelle-menu min-w-0 leading-tight">
          <span className="block text-sm font-semibold text-sidebar-foreground">Patrimoine</span>
          <span className="block text-xs text-sidebar-accent">Secteur 11</span>
        </span>
      </Link>
      {SECTIONS.map((section) => (
        <div key={section.titre} className="space-y-0.5 pt-2">
          <p className="libelle-menu px-3 pb-0.5 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/45">
            {section.titre}
          </p>
          {section.entrees.map((e) =>
            "liens" in e ? (
              <GroupeMenu key={e.label} groupe={e} chemin={chemin} />
            ) : (
              <Liens key={e.to} liens={[e]} compteur={compteur} />
            ),
          )}
        </div>
      ))}
      <div className="mt-auto flex flex-wrap gap-1 border-t border-white/10 pt-2">
        {outils.map((o) => (
          <button
            key={o.label}
            type="button"
            title={o.label}
            aria-label={o.label}
            onClick={o.action}
            className="flex size-9 cursor-pointer items-center justify-center rounded-md text-sidebar-foreground/75 hover:bg-white/5 hover:text-sidebar-foreground"
          >
            <o.icone className="size-4" aria-hidden />
          </button>
        ))}
        <button
          type="button"
          onClick={basculerMenu}
          title={reduit ? "Agrandir le menu" : "Réduire le menu"}
          aria-label={reduit ? "Agrandir le menu" : "Réduire le menu"}
          className="ml-auto hidden size-9 cursor-pointer items-center justify-center rounded-md text-sidebar-foreground/75 hover:bg-white/5 hover:text-sidebar-foreground lg:flex"
        >
          {reduit ? (
            <PanelLeftOpen className="size-4" aria-hidden />
          ) : (
            <PanelLeftClose className="size-4" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Aller au contenu
      </a>
      <nav
        aria-label="Navigation principale"
        className="menu-lateral fixed inset-y-0 left-0 z-40 hidden w-[var(--menu,15rem)] bg-sidebar lg:block"
      >
        {menu}
      </nav>
      <Tiroir.Root open={menuMobile} onOpenChange={setMenuMobile}>
        <Tiroir.Portal>
          <Tiroir.Overlay className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
          <Tiroir.Content
            className="fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-sidebar lg:hidden"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a")) setMenuMobile(false);
            }}
          >
            <Tiroir.Title className="sr-only">Menu</Tiroir.Title>
            <Tiroir.Description className="sr-only">Navigation principale</Tiroir.Description>
            {menu}
          </Tiroir.Content>
        </Tiroir.Portal>
      </Tiroir.Root>

      <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-4 sm:px-6 lg:ml-[var(--menu,15rem)]">
        <button
          type="button"
          className="cursor-pointer rounded-md p-2 hover:bg-muted lg:hidden"
          onClick={() => setMenuMobile(true)}
        >
          <Menu className="size-5" />
          <span className="sr-only">Menu</span>
        </button>
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {fil.map((f, i) => (
            <span key={f} className={cn(i === fil.length - 1 && "font-medium text-foreground")}>
              {i ? " / " : ""}
              {f}
            </span>
          ))}
        </p>
        {dateImport ? (
          <Link
            to={ROUTES.importSuivi}
            className={cn(
              "hidden shrink-0 rounded-md px-2 py-1 text-xs hover:bg-muted md:block",
              anciennete > 31 ? "text-warning-text" : "text-muted-foreground",
            )}
            title="Date du dernier import du suivi annuel. Cliquez pour importer un fichier plus récent."
          >
            Données du {dateImport.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
          </Link>
        ) : null}
        {clochePrete ? (
          <Suspense fallback={null}>
            <Cloche />
          </Suspense>
        ) : null}
        <Popover open={creer} onOpenChange={setCreer}>
          <PopoverTrigger asChild>
            <Button size="sm" className="h-9 shrink-0">
              <Plus className="size-4" />
              <span className="hidden sm:inline">Créer</span>
              <span className="sr-only sm:hidden">Créer</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-60 p-1">
            {CREATIONS.map((c) => (
              <Link
                key={c.label}
                to={c.to}
                search={c.search as never}
                onClick={() => setCreer(false)}
                className="block rounded-md px-3 py-2 text-sm hover:bg-muted"
              >
                {c.label}
              </Link>
            ))}
          </PopoverContent>
        </Popover>
        <button
          type="button"
          onClick={() => setRecherche(true)}
          className="flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm text-muted-foreground transition-colors hover:text-foreground sm:w-64"
        >
          <Search className="size-4" aria-hidden />
          <span className="hidden flex-1 text-left sm:inline">Rechercher</span>
          <kbd className="hidden rounded border bg-card px-1 font-sans text-xs sm:inline">
            Ctrl K
          </kbd>
          <span className="sr-only sm:hidden">Rechercher</span>
        </button>
      </div>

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
    </>
  );
}
