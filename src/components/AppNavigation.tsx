import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bug,
  Building2,
  CalendarRange,
  ChevronRight,
  ClipboardList,
  Database,
  History,
  LayoutDashboard,
  ListChecks,
  Mail,
  Menu,
  Moon,
  PanelLeft,
  Plus,
  ReceiptText,
  Search,
  Send,
  Settings,
  Sun,
  TriangleAlert,
  Truck,
  Upload,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { signalerBug } from "@/components/bugs/BugReportWidget";
import ChoixExercice from "@/components/ChoixExercice";
import { Logo } from "@/components/Logo";
import { RechercheGlobale } from "@/components/RechercheGlobale";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import * as Tiroir from "@radix-ui/react-dialog";
import { construireSearchAdresses } from "@/lib/adresses";
import { LABELS, rechercheExercice, ROUTES } from "@/lib/navigation";
import { getEtatSite } from "@/lib/site.functions";
import { basculerTheme, useSombre } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Écrans d'administration : chargés seulement à l'ouverture.
const ParametresDialog = lazy(() =>
  import("@/components/ParametresDialog").then((m) => ({ default: m.ParametresDialog })),
);
const BugReportsDashboard = lazy(() =>
  import("@/components/bugs/BugReportsDashboard").then((m) => ({ default: m.BugReportsDashboard })),
);
const Cloche = lazy(() => import("@/components/pilotage/Cloche"));

const CREATIONS = [
  {
    label: "Nouvelle demande de travaux",
    icone: ClipboardList,
    to: ROUTES.operations,
    search: { creer: true },
  },
  { label: "Demander des devis", icone: Send, to: ROUTES.operations, search: { vue: "preparer" } },
  {
    label: "Préparer la programmation PSP",
    icone: CalendarRange,
    to: ROUTES.preparation,
    search: {},
  },
  { label: "Déposer un export Excel", icone: Upload, to: ROUTES.imports, search: {} },
];

type Panneau = "parametres" | "signalements" | null;
type Lien = {
  to: string;
  label: string;
  icone: LucideIcon;
  search?: unknown;
  exact?: boolean;
  /** Écrans ouverts depuis cette page, sans entrée propre dans le menu. */
  sous?: Array<{ to: string; label: string }>;
};
type Commande = { label: string; icone: LucideIcon; panneau: Exclude<Panneau, null> };

// Rangés par ce qu'on vient faire : piloter, traiter, consulter, administrer.
const SECTIONS: Array<{ titre: string; entrees: Array<Lien | Commande> }> = [
  {
    titre: "Pilotage",
    entrees: [
      { to: ROUTES.accueil, label: LABELS.accueil, exact: true, icone: LayoutDashboard },
      { to: ROUTES.operations, label: LABELS.operations, icone: ClipboardList },
      { to: ROUTES.preparation, label: LABELS.preparation, icone: CalendarRange },
      { to: ROUTES.dashboard, label: LABELS.dashboard, icone: Wallet },
    ],
  },
  {
    titre: "Gestion technique",
    entrees: [
      { to: ROUTES.donnees, label: LABELS.donnees, icone: History },
      { to: ROUTES.factures, label: LABELS.factures, icone: ReceiptText },
      { to: ROUTES.alertes, label: LABELS.alertes, icone: TriangleAlert },
      { to: ROUTES.courriers, label: LABELS.courriers, icone: Mail },
    ],
  },
  {
    titre: "Référentiels",
    entrees: [
      {
        to: ROUTES.adresses,
        label: LABELS.adresses,
        search: construireSearchAdresses({}),
        icone: Building2,
      },
      { to: ROUTES.fournisseurs, label: LABELS.fournisseurs, icone: Truck },
    ],
  },
  {
    titre: "Administration",
    entrees: [
      {
        to: ROUTES.imports,
        label: LABELS.imports,
        icone: Database,
        sous: [
          { to: ROUTES.importSuivi, label: LABELS.importSuivi },
          { to: ROUTES.importPatrimoine, label: LABELS.importPatrimoine },
          { to: ROUTES.importCmd, label: LABELS.importCmd },
        ],
      },
      { label: "Paramètres", icone: Settings, panneau: "parametres" },
      { label: "Signalements", icone: ListChecks, panneau: "signalements" },
    ],
  },
];
/** « ouvert » ou « reduit » ; vide : selon la largeur de l'écran (voir styles.css). */
const CLE_MENU = "patrimoine:menu-reduit";

const estSous = (chemin: string, to: string) => chemin === to || chemin.startsWith(`${to}/`);

type Etape = { label: string; to?: string; search?: unknown };
/** Fil d'Ariane : rubrique, page, puis écran ouvert depuis cette page. */
const filDAriane = (chemin: string): Etape[] => {
  for (const { titre, entrees } of SECTIONS)
    for (const e of entrees) {
      if (!("to" in e)) continue;
      const page: Etape = { label: e.label, to: e.to, search: e.search };
      const sous = e.sous?.find((x) => estSous(chemin, x.to));
      if (sous) return [{ label: titre }, page, { label: sous.label }];
      if (e.exact ? chemin === e.to : estSous(chemin, e.to))
        return chemin === e.to
          ? [{ label: titre }, { label: e.label }]
          : [{ label: titre }, page, { label: "Fiche" }];
    }
  return [];
};

const CLASSE_LIEN =
  "relative flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-sidebar-foreground/75 transition-colors hover:bg-white/5 hover:text-sidebar-foreground";
const CLASSE_ACTIF =
  "bg-white/10 font-medium text-sidebar-foreground [&>svg]:text-sidebar-accent before:absolute before:-left-2 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-sidebar-accent";

function BoutonMenu({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex size-7 cursor-pointer items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-white/5 hover:text-sidebar-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Menu latéral permanent et barre supérieure (fil d'Ariane, recherche, exercice, notifications, création). */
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
  const sombre = useSombre();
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

  // Exercice choisi : gardé d'une page à l'autre, sans passer par un réglage enregistré.
  const annee = useRouterState({
    select: (r) => {
      const q = r.location.search as { exercice?: number; de?: number; a?: number };
      return q.exercice ?? (q.de === q.a ? q.de : undefined);
    },
  });
  const [exercice, setExercice] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (annee) setExercice(annee);
  }, [annee]);

  const compteur = etat?.aRapprocher ? (
    <>
      <span
        className="libelle-menu tabnum rounded-md bg-white/10 px-1.5 text-xs font-medium text-sidebar-foreground"
        title={`${etat.aRapprocher} commandes ${etat.exercice} à rapprocher d'une opération`}
      >
        {etat.aRapprocher}
      </span>
      <span
        className="repere-menu absolute right-1.5 top-1.5 size-1.5 rounded-full bg-warning"
        aria-hidden
      />
    </>
  ) : null;

  const [menuChoisi, setMenuChoisi] = useState<"" | "reduit" | "ouvert">("");
  useEffect(() => {
    const garde = localStorage.getItem(CLE_MENU);
    setMenuChoisi(garde === "1" ? "reduit" : garde === "0" ? "ouvert" : "");
  }, []);
  useEffect(() => {
    document.documentElement.dataset["menu"] = menuChoisi;
  }, [menuChoisi]);
  const basculerMenu = () => {
    const large = window.matchMedia("(min-width: 80rem)").matches;
    const reduit = menuChoisi ? menuChoisi === "reduit" : !large;
    localStorage.setItem(CLE_MENU, reduit ? "0" : "1");
    setMenuChoisi(reduit ? "ouvert" : "reduit");
  };

  const menu = (
    <div className="flex h-full flex-col">
      <Link
        to="/"
        className="flex h-[var(--barre)] shrink-0 items-center gap-2.5 px-3.5"
        title={LABELS.accueil}
      >
        <Logo className="size-8 shrink-0" />
        <span className="libelle-menu min-w-0 leading-tight">
          <span className="block text-sm font-semibold text-sidebar-foreground">Patrimoine</span>
          <span className="block text-xs text-sidebar-foreground/60">Secteur 11</span>
        </span>
      </Link>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3 [scrollbar-width:none]">
        {SECTIONS.map((section) => (
          <div key={section.titre} role="group" aria-label={section.titre} className="space-y-0.5">
            <p className="libelle-menu px-2.5 pb-1 text-xs font-medium text-sidebar-foreground/55">
              {section.titre}
            </p>
            {section.entrees.map((e) => {
              if (!("to" in e))
                return (
                  <button
                    key={e.label}
                    type="button"
                    title={e.label}
                    aria-label={e.label}
                    onClick={() => setPanneau(e.panneau)}
                    className={CLASSE_LIEN}
                  >
                    <e.icone className="size-4 shrink-0" aria-hidden />
                    <span className="libelle-menu min-w-0 flex-1 truncate">{e.label}</span>
                  </button>
                );
              const actif = e.exact
                ? chemin === e.to
                : [e, ...(e.sous ?? [])].some((x) => estSous(chemin, x.to));
              return (
                <Link
                  key={e.to}
                  to={e.to as never}
                  search={
                    (e.search ??
                      (exercice ? rechercheExercice(e.to, exercice) : null) ??
                      {}) as never
                  }
                  title={e.label}
                  aria-label={e.label}
                  aria-current={actif ? "page" : undefined}
                  className={cn(CLASSE_LIEN, actif && CLASSE_ACTIF)}
                >
                  <e.icone className="size-4 shrink-0" aria-hidden />
                  <span className="libelle-menu min-w-0 flex-1 truncate">{e.label}</span>
                  {e.to === ROUTES.operations ? compteur : null}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex shrink-0 flex-wrap items-center border-t border-white/10 p-2">
        {dateImport ? (
          <Link
            to={ROUTES.importSuivi}
            className={cn(
              "libelle-menu mr-auto whitespace-nowrap rounded-md px-1.5 py-1 text-xs hover:bg-white/5",
              anciennete > 31 ? "text-warning" : "text-sidebar-foreground/60",
            )}
            title="Date du dernier import du suivi annuel. Cliquez pour importer un fichier plus récent."
          >
            Données du{" "}
            {dateImport
              .toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short" })
              .replace(/20(\d\d)$/, "$1")}
          </Link>
        ) : null}
        <BoutonMenu
          label={sombre ? "Passer en mode clair" : "Passer en mode sombre"}
          onClick={basculerTheme}
        >
          {sombre ? (
            <Sun className="size-4" aria-hidden />
          ) : (
            <Moon className="size-4" aria-hidden />
          )}
        </BoutonMenu>
        <BoutonMenu label="Signaler un problème" onClick={signalerBug}>
          <Bug className="size-4" aria-hidden />
        </BoutonMenu>
        <BoutonMenu
          label="Réduire ou agrandir le menu"
          onClick={basculerMenu}
          className="hidden md:flex"
        >
          <PanelLeft className="size-4" aria-hidden />
        </BoutonMenu>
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
        className="menu-lateral fixed inset-y-0 left-0 z-40 hidden w-[var(--menu)] bg-sidebar transition-[width] duration-150 md:block"
      >
        {menu}
      </nav>
      <Tiroir.Root open={menuMobile} onOpenChange={setMenuMobile}>
        <Tiroir.Portal>
          <Tiroir.Overlay className="fixed inset-0 z-40 bg-black/50 md:hidden" />
          <Tiroir.Content
            className="menu-lateral fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-sidebar md:hidden"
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

      <div className="sticky top-0 z-30 flex h-[var(--barre)] items-center gap-2 border-b bg-card px-4 sm:px-6 md:ml-[var(--menu)]">
        <button
          type="button"
          className="-ml-2 cursor-pointer rounded-md p-2 hover:bg-muted md:hidden"
          onClick={() => setMenuMobile(true)}
        >
          <Menu className="size-5" />
          <span className="sr-only">Menu</span>
        </button>
        <nav aria-label="Fil d'Ariane" className="min-w-0 flex-1">
          <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {fil.map((f, i) => {
              const dernier = i === fil.length - 1;
              return (
                <li
                  key={f.label}
                  aria-current={dernier ? "page" : undefined}
                  className={cn(
                    "items-center gap-1.5",
                    dernier
                      ? "flex min-w-0 font-medium text-foreground"
                      : "hidden shrink-0 lg:flex",
                  )}
                >
                  {f.to ? (
                    <Link
                      to={f.to as never}
                      search={(f.search ?? {}) as never}
                      className="hover:text-foreground hover:underline"
                    >
                      {f.label}
                    </Link>
                  ) : (
                    <span className="truncate">{f.label}</span>
                  )}
                  {dernier ? null : (
                    <ChevronRight className="size-3.5 text-muted-foreground/60" aria-hidden />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
        <button
          type="button"
          onClick={() => setRecherche(true)}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-md border bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:border-input hover:text-foreground lg:w-72"
        >
          <Search className="size-4" aria-hidden />
          <span className="hidden flex-1 text-left lg:inline">Rechercher partout</span>
          <kbd className="hidden rounded border bg-card px-1 font-sans text-xs lg:inline">
            Ctrl K
          </kbd>
          <span className="sr-only lg:hidden">Rechercher</span>
        </button>
        <ChoixExercice etat={etat} />
        {clochePrete ? (
          <Suspense fallback={null}>
            <Cloche />
          </Suspense>
        ) : null}
        <Popover open={creer} onOpenChange={setCreer}>
          <PopoverTrigger asChild>
            <Button size="sm" className="shrink-0">
              <Plus className="size-4" />
              <span className="hidden sm:inline">Créer</span>
              <span className="sr-only sm:hidden">Créer</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-1">
            {CREATIONS.map((c) => (
              <Link
                key={c.label}
                to={c.to}
                search={c.search as never}
                onClick={() => setCreer(false)}
                className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-muted"
              >
                <c.icone className="size-4 text-muted-foreground" aria-hidden />
                {c.label}
              </Link>
            ))}
          </PopoverContent>
        </Popover>
      </div>

      <RechercheGlobale ouvert={recherche} surOuvert={setRecherche} />
      <Suspense fallback={null}>
        {panneau === "parametres" ? (
          <ParametresDialog open onClose={() => setPanneau(null)} />
        ) : null}
        {panneau === "signalements" ? (
          <BugReportsDashboard open onOpenChange={(o) => !o && setPanneau(null)} />
        ) : null}
      </Suspense>
    </>
  );
}
