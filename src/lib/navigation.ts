/**
 * Source unique des chemins et libellés de navigation : un écran porte partout le même nom.
 */
export const ROUTES = {
  accueil: "/",
  adresses: "/adresses",
  fournisseurs: "/fournisseurs",
  donnees: "/psp-validation",
  preparation: "/preparation-psp",
  arbitrages: "/arbitrages",
  operations: "/operations",
  analyse: "/analyse",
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
  accueil: "Accueil",
  adresses: "Adresses",
  fournisseurs: "Fournisseurs",
  donnees: "Historique des commandes",
  preparation: "Préparation PSP",
  arbitrages: "Arbitrages",
  operations: "Opérations",
  analyse: "Analyse",
  alertes: "Alertes",
  courriers: "Courriers et bilan",
  dashboard: "Budget",
  importPatrimoine: "Importer le patrimoine",
  importCmd: "Importer l'historique des commandes",
  importSuivi: "Importer le suivi annuel",
  factures: "Facturation",
  imports: "Déposer un fichier",
} as const;
