/**
 * PRÉPARATION DES TRAVAUX (module PUR, testable) : points à traiter avant le chantier,
 * dates prévues et alertes. L'application ne décide jamais qu'un document est obligatoire :
 * elle signale ce qui n'a pas été vérifié avant une échéance.
 */
import type { ColonneKanban } from "../kanban/view.ts";

export const TYPES_POINT = [
  { cle: "plan_prevention", label: "Plan de prévention", court: "Plan de prévention" },
  { cle: "amiante", label: "Repérage amiante avant travaux", court: "Amiante" },
  { cle: "plomb", label: "Recherche de plomb", court: "Plomb" },
  { cle: "sps", label: "Coordination sécurité (SPS)", court: "SPS" },
  { cle: "copropriete", label: "Accord de la copropriété", court: "Copropriété" },
  { cle: "locataires", label: "Information des locataires", court: "Locataires" },
  { cle: "acces", label: "Accès, clés, échafaudage, voirie", court: "Accès" },
  { cle: "reseaux", label: "Déclaration de travaux près des réseaux (DICT)", court: "Réseaux" },
] as const;

/** Points suivis d'office sur chaque opération, même sans saisie. */
export const POINTS_SYSTEMATIQUES: readonly string[] = ["plan_prevention", "amiante"];

export const STATUTS_POINT = ["a_faire", "en_cours", "fait", "sans_objet"] as const;
export type StatutPoint = (typeof STATUTS_POINT)[number];
export const STATUT_POINT_LABELS: Record<StatutPoint, string> = {
  a_faire: "À faire",
  en_cours: "En cours",
  fait: "Fait",
  sans_objet: "Sans objet",
};

export type PointAvantTravaux = {
  psp_ligne_id: string;
  cle: string;
  libelle: string | null;
  statut: StatutPoint;
  echeance: string | null;
  note: string | null;
};
export type PlanningOperation = {
  psp_ligne_id: string;
  debut_prevu: string | null;
  fin_prevue: string | null;
};

export type AlerteChantier = { cle: string; niveau: "urgent" | "a_prevoir"; texte: string };

export const JOURS_URGENT = 15;
export const JOURS_A_PREVOIR = 60;

export const libellePoint = (cle: string, libelle?: string | null, court = false): string => {
  const t = TYPES_POINT.find((x) => x.cle === cle);
  return t ? (court ? t.court : t.label) : libelle?.trim() || "Sujet à traiter";
};

/** Nombre de jours entre deux dates AAAA-MM-JJ (négatif = passé). */
export const joursEntre = (de: string, a: string): number =>
  Math.round((Date.parse(a.slice(0, 10)) - Date.parse(de.slice(0, 10))) / 86_400_000);

export const estClos = (p: Pick<PointAvantTravaux, "statut">): boolean =>
  p.statut === "fait" || p.statut === "sans_objet";

/** Points à afficher : les systématiques (saisis ou non) puis les autres points saisis. */
export const pointsDeOperation = (
  points: PointAvantTravaux[],
): Array<{ cle: string; libelle: string | null; point: PointAvantTravaux | null }> => {
  const parCle = new Map(points.map((p) => [p.cle, p]));
  const ordre = TYPES_POINT.map((t) => t.cle as string);
  const autres = points
    .filter((p) => !POINTS_SYSTEMATIQUES.includes(p.cle))
    .sort((a, b) => (ordre.indexOf(a.cle) + 1 || 99) - (ordre.indexOf(b.cle) + 1 || 99));
  return [
    ...POINTS_SYSTEMATIQUES.map((cle) => ({
      cle,
      libelle: null,
      point: parCle.get(cle) ?? null,
    })),
    ...autres.map((p) => ({ cle: p.cle, libelle: p.libelle, point: p })),
  ];
};

/** Alertes d'une opération, les plus urgentes d'abord. */
export const alertesChantier = ({
  colonne,
  terminee,
  points,
  planning,
  aujourdhui,
}: {
  colonne: ColonneKanban;
  terminee: boolean;
  points: PointAvantTravaux[];
  planning: PlanningOperation | null;
  aujourdhui: string;
}): AlerteChantier[] => {
  if (terminee || colonne === "fin_des_travaux") return [];
  const debut = planning?.debut_prevu ?? null;
  const avantDebut = debut ? joursEntre(aujourdhui, debut) : null;
  const commandee = colonne === "commande_passee" || colonne === "travaux_en_cours";
  const imminent = commandee || (avantDebut !== null && avantDebut <= JOURS_URGENT);
  const proche =
    colonne === "commande_a_passer" || (avantDebut !== null && avantDebut <= JOURS_A_PREVOIR);
  const devisEnCours = colonne === "demande_devis" || colonne === "devis_recus";

  const alertes: AlerteChantier[] = [];
  for (const { cle, libelle, point } of pointsDeOperation(points)) {
    if (point && estClos(point)) continue;
    const nom = libellePoint(cle, libelle);
    const etat = point ? STATUT_POINT_LABELS[point.statut].toLowerCase() : "pas encore vérifié";
    const reste = point?.echeance ? joursEntre(aujourdhui, point.echeance) : null;
    if (reste !== null && reste < 0)
      alertes.push({ cle, niveau: "urgent", texte: `${nom} : échéance dépassée` });
    else if (imminent) alertes.push({ cle, niveau: "urgent", texte: `${nom} : ${etat}` });
    else if (proche || (reste !== null && reste <= JOURS_URGENT))
      alertes.push({ cle, niveau: "a_prevoir", texte: `${nom} : ${etat}` });
    else if (cle === "amiante" && devisEnCours)
      alertes.push({
        cle,
        niveau: "a_prevoir",
        texte: `${nom} : ${etat}, à transmettre aux entreprises consultées`,
      });
  }
  if (colonne === "commande_passee" && !debut)
    alertes.push({ cle: "dates", niveau: "a_prevoir", texte: "Dates des travaux à fixer" });
  if (avantDebut !== null && avantDebut < 0 && colonne !== "travaux_en_cours")
    alertes.push({ cle: "dates", niveau: "a_prevoir", texte: "Date de début dépassée" });
  return alertes.sort((a, b) => Number(b.niveau === "urgent") - Number(a.niveau === "urgent"));
};
