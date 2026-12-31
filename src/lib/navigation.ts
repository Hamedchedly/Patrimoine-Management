/**
 * Source unique des chemins et libellés de navigation : un écran porte partout le même nom.
 */
export const ROUTES = {
  accueil: "/",
  adresses: "/adresses",
  fournisseurs: "/fournisseurs",
  donnees: "/psp-validation",
  preparation: "/preparation-psp",
  operations: "/operations",
  alertes: "/alertes",
  courriers: "/courriers",
  dashboard: "/dashboard-travaux",
  importPatrimoine: "/import",
  importCmd: "/import-psp",
  importSuivi: "/import-travaux",
  factures: "/factures",
  imports: "/imports",
} as const;

export const LABELS = {
  accueil: "Vue d'ensemble",
  adresses: "Patrimoine",
  fournisseurs: "Fournisseurs",
  donnees: "Commandes",
  preparation: "Programmation",
  operations: "Opérations",
  alertes: "Alertes",
  courriers: "Courriers",
  dashboard: "Budgets",
  importPatrimoine: "Importer le patrimoine",
  importCmd: "Importer l'historique des commandes",
  importSuivi: "Importer le suivi annuel",
  factures: "Facturation",
  imports: "Imports et données",
} as const;

/** Paramètres d'adresse qui portent l'exercice, page par page ; `null` : la page n'en dépend pas. */
export const rechercheExercice = (chemin: string, annee: number): Record<string, number> | null =>
  chemin === ROUTES.accueil || chemin === ROUTES.operations
    ? { exercice: annee }
    : chemin === ROUTES.dashboard
      ? { de: annee, a: annee }
      : null;
