/**
 * RÉPARTITION DU BUDGET (module PUR, testable) : mêmes lignes regroupées par corps d'état,
 * ligne budgétaire, tranche, ville… pour le tableau de bord et l'export de facturation.
 *
 * « Facturé » = montant payé du suivi annuel, seule donnée de facturation importée.
 */
import { enveloppeBudgetaireSuivi, type LigneStatsSuivi } from "./suivi.stats.ts";

export const AXES = [
  { cle: "nature", label: "Nature du budget", vide: "Nature non renseignée" },
  { cle: "corps_etat", label: "Corps d'état", vide: "Corps d'état non renseigné" },
  { cle: "ligne_budget", label: "Lignes budgétaires", vide: "Hors programme" },
  { cle: "tranche", label: "Tranches", vide: "Tranche non renseignée" },
  { cle: "ville", label: "Villes", vide: "Ville inconnue" },
  { cle: "adresse", label: "Adresses", vide: "Adresse inconnue" },
  { cle: "logement", label: "Logements", vide: "Parties communes ou logement non précisé" },
  { cle: "entreprise", label: "Entreprises", vide: "Pas encore d'entreprise" },
  { cle: "charge", label: "Chargés de clientèle", vide: "Sans chargé" },
] as const;
export type CleAxe = (typeof AXES)[number]["cle"];

/** Une ligne du tableau de bord : une commande, ou une ligne programmée sans commande. */
export type LigneBudget = LigneStatsSuivi & {
  id: string;
  annee: number | null;
  numero: string | null;
  /** false : ligne sans commande, ou commande saisie à la main en attente d'import. */
  commandeImportee: boolean;
  travaux: string | null;
  etat: string | null;
  axes: Record<CleAxe, string | null>;
};

export type GroupeBudget = {
  /** Valeur de l'axe ; chaîne vide = non renseigné. */
  cle: string;
  label: string;
  budget: number;
  engage: number;
  facture: number;
  reste: number;
  lignes: LigneBudget[];
};

export const resteLigne = (l: Pick<LigneStatsSuivi, "engage" | "paye">): number =>
  Math.max(0, (l.engage ?? 0) - (l.paye ?? 0));

const totaux = (lignes: LigneBudget[]) => ({
  budget: enveloppeBudgetaireSuivi(lignes),
  engage: lignes.reduce((s, l) => s + (l.engage ?? 0), 0),
  facture: lignes.reduce((s, l) => s + (l.paye ?? 0), 0),
  reste: lignes.reduce((s, l) => s + resteLigne(l), 0),
});

export const totalLignes = totaux;

/** Groupes d'un axe, du plus gros au plus petit ; le groupe « non renseigné » ferme la liste. */
export const repartir = (lignes: LigneBudget[], axe: CleAxe): GroupeBudget[] => {
  const vide = AXES.find((a) => a.cle === axe)?.vide ?? "Non renseigné";
  const groupes = new Map<string, LigneBudget[]>();
  for (const l of lignes) {
    const cle = (l.axes[axe] ?? "").replace(/\s+/g, " ").trim();
    groupes.set(cle, [...(groupes.get(cle) ?? []), l]);
  }
  return [...groupes]
    .map(([cle, liste]) => ({ cle, label: cle || vide, ...totaux(liste), lignes: liste }))
    .sort(
      (a, b) =>
        Number(!a.cle) - Number(!b.cle) ||
        b.engage - a.engage ||
        b.budget - a.budget ||
        a.label.localeCompare(b.label, "fr", { numeric: true }),
    );
};

// ── Années programmées dont le suivi annuel n'est pas encore importé ────────

export type LigneProgrammation = {
  id: string;
  tranche_code: string | null;
  categorie: string | null;
  corps_etat: string | null;
  nature_travaux: string | null;
  ligne_budget: string | null;
  programme: Record<string, number> | null;
  origine?: string | null;
};
export type CommandeSaisie = {
  psp_ligne_id: string | null;
  exercice: number;
  montant_prevu: number | null;
  entreprise: string;
  numero_commande: string | null;
};
export type LigneProgrammee = LigneProgrammation & {
  annee: number;
  budget: number;
  commande: CommandeSaisie | null;
};

/**
 * Lignes de la programmation à montrer pour chaque année qui n'a encore ni commande ni ligne
 * de suivi importée. Dès le premier import, le fichier annuel fait foi et elles disparaissent.
 */
export const lignesProgrammees = (
  lignes: LigneProgrammation[],
  commandes: CommandeSaisie[],
  anneesImportees: ReadonlySet<number>,
): LigneProgrammee[] =>
  lignes.flatMap((l) =>
    Object.entries(l.programme ?? {}).flatMap(([a, montant]) => {
      const annee = Number(a);
      const budget = Number(montant) || 0;
      const commande =
        commandes.find((c) => c.psp_ligne_id === l.id && c.exercice === annee) ?? null;
      if ((budget <= 0 && !commande) || anneesImportees.has(annee)) return [];
      return [{ ...l, annee, budget, commande }];
    }),
  );

// ── Export de facturation ───────────────────────────────────────────────────

export const situationFacturation = (l: LigneBudget): string => {
  if (!l.engage) return "Pas de commande";
  if (resteLigne(l) <= 1) return "Soldée";
  return l.paye ? "Facturée en partie" : "À facturer";
};

export type FeuilleExport = {
  nom: string;
  entetes: string[];
  lignes: Array<Array<string | number | null>>;
  /** Colonnes additionnées en bas de feuille (index à partir de 0). */
  totaux: number[];
};

const ENTETES_DETAIL = [
  "Exercice",
  "N° commande",
  "Nature",
  "Ligne budgétaire",
  "Corps d'état",
  "Tranche",
  "Ville",
  "Adresse",
  "Logement",
  "Travaux",
  "Entreprise",
  "Chargé de clientèle",
  "État des travaux",
  "Situation",
  "Budget de la ligne",
  "Engagé",
  "Facturé",
  "Reste à facturer",
];

const ligneDetail = (l: LigneBudget): Array<string | number | null> => [
  l.annee,
  l.numero,
  l.axes.nature,
  l.axes.ligne_budget,
  l.axes.corps_etat,
  l.axes.tranche,
  l.axes.ville,
  l.axes.adresse,
  l.axes.logement,
  l.travaux,
  l.axes.entreprise,
  l.axes.charge,
  l.etat,
  situationFacturation(l),
  l.budget ?? null,
  l.engage ?? 0,
  l.paye ?? 0,
  resteLigne(l),
];

export const feuillesFacturation = (lignes: LigneBudget[]): FeuilleExport[] => {
  // Le budget n'est pas additionné : une ligne budgétaire peut porter plusieurs commandes.
  const detail = (nom: string, l: LigneBudget[]): FeuilleExport => ({
    nom,
    entetes: ENTETES_DETAIL,
    lignes: l.map(ligneDetail),
    totaux: [15, 16, 17],
  });
  const parAxe = (nom: string, axe: CleAxe): FeuilleExport => ({
    nom,
    entetes: [
      nom.replace("Par ", "").replace(/^./, (c) => c.toUpperCase()),
      "Lignes",
      "Engagé",
      "Facturé",
      "Reste à facturer",
    ],
    lignes: repartir(lignes, axe)
      .filter((g) => g.engage > 0)
      .map((g) => [g.label, g.lignes.length, g.engage, g.facture, g.reste]),
    totaux: [1, 2, 3, 4],
  });
  const commandees = lignes.filter((l) => (l.engage ?? 0) > 0);
  const parReste = [...commandees].sort((a, b) => resteLigne(b) - resteLigne(a));
  return [
    detail(
      "Reste à facturer",
      parReste.filter((l) => resteLigne(l) > 1),
    ),
    detail(
      "Facturé",
      commandees.filter((l) => (l.paye ?? 0) > 0),
    ),
    detail("Toutes les lignes", lignes),
    parAxe("Par entreprise", "entreprise"),
    parAxe("Par corps d'état", "corps_etat"),
    parAxe("Par nature", "nature"),
    parAxe("Par tranche", "tranche"),
  ];
};
