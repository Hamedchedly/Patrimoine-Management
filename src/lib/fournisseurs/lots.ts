/**
 * Lot de travaux d'une commande (module pur).
 *
 * Le code corps d'état du suivi annuel ne suffit pas pour savoir ce que fait une entreprise :
 * « Divers » ne dit rien, un même métier porte plusieurs codes (Couvertures et Toitures, Halls et
 * Cages, deux codes Electricité) et le code est parfois faux. Le lot vient donc de l'objet de la
 * commande quand il désigne un seul métier, et du code sinon. La commande n'est jamais modifiée.
 */
type Lot = { libelle: string; codes: string[]; objet: RegExp };

const LOTS: Lot[] = [
  {
    libelle: "Couverture et toiture",
    codes: ["j", "p"],
    objet:
      /couvertures?\b|toiture|tuile|velux|gouttiere|cheneau|\bnoues?\b|faitage|descentes? ep|demoussage/,
  },
  { libelle: "Étanchéité", codes: ["u"], objet: /etancheit|etacheit/ },
  {
    libelle: "Peinture et parties communes",
    codes: ["g", "h"],
    objet: /peinture|embellissement|parties? communes?|cages? d.escalier|papier peint/,
  },
  {
    libelle: "Sols et carrelage",
    codes: ["m"],
    objet: /carrelage|faience|revetements? (de |au |des )?sols?|(remplacement|refection) des sols/,
  },
  {
    libelle: "Plomberie",
    codes: ["o"],
    objet: /plomb|pompe|relevage|reduc(teur)?s?\.? (de )?pression|canalisation|degorgement/,
  },
  { libelle: "Ventilation", codes: [], objet: /\bvmc\b|ventil|extraction/ },
  {
    libelle: "Électricité",
    codes: ["i", "z"],
    objet:
      /electri|eclairage|luminaire|plafonnier|detecteur|\bleds?\b|interphon|platine|camera|vigik|\bbaes\b|minuterie|tgbt/,
  },
  {
    libelle: "Menuiseries extérieures",
    codes: ["q"],
    objet: /menuis|volet|chassis|garde.?corps/,
  },
  {
    libelle: "Fermetures et serrurerie",
    codes: ["r"],
    objet:
      /portail|portillon|serrurerie|barillet|portes? de (box|garage)|blocs?.portes?|boites? aux lettres|\bbal\b/,
  },
  {
    libelle: "Isolation",
    codes: ["c", "w"],
    objet: /isolation|flocage|\biti\b|\bite\b|combles/,
  },
  { libelle: "Ravalement", codes: ["f"], objet: /ravalement/ },
  { libelle: "Maçonnerie", codes: ["a"], objet: /maconnerie|muret|\benduits?\b/ },
  {
    libelle: "Aménagements extérieurs",
    codes: ["b", "d", "y"],
    objet: /stops? ?parks?|clotures?\b|enrobe|espaces? verts?|\bhaies?\b|elagage|\babords\b/,
  },
  { libelle: "Diagnostics", codes: [], objet: /amiante/ },
  { libelle: "Divers", codes: ["e"], objet: /(?!)/ },
];

const simplifier = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const PAR_CODE = new Map(LOTS.flatMap((l) => l.codes.map((c) => [c, l.libelle] as const)));
const PAR_LIBELLE = new Map(LOTS.map((l) => [simplifier(l.libelle), l.libelle]));

/** Le seul métier que l'objet désigne, ou null s'il n'en désigne aucun ou plusieurs. */
const lotDeLObjet = (objet: string | null | undefined): string | null => {
  const texte = simplifier(objet);
  const trouves = texte ? LOTS.filter((l) => l.objet.test(texte)) : [];
  return trouves.length === 1 ? trouves[0]!.libelle : null;
};

/** Lot d'un code corps d'état (« (j) Couvertures ») ; un libellé inconnu est rendu tel quel. */
export const lotDuCorpsEtat = (corpsEtat: string | null | undefined): string | null => {
  const brut = (corpsEtat ?? "").trim();
  if (!brut) return null;
  const code = /^\(\s*([^)]+?)\s*\)/.exec(brut)?.[1]?.toLowerCase();
  return (
    (code ? PAR_CODE.get(code) : null) ??
    PAR_LIBELLE.get(simplifier(brut)) ??
    lotDeLObjet(brut) ??
    brut
  );
};

/** Lot d'une commande ou d'une opération : son objet d'abord, son code ensuite. */
export const lotDe = (
  corpsEtat: string | null | undefined,
  objet?: string | null | undefined,
): string | null => lotDeLObjet(objet) ?? lotDuCorpsEtat(corpsEtat);

/** Activité ajustée à la main, enregistrée avec l'ancien code ou avec le lot. */
export const activiteParLot = <T extends { corps_etat_code: string; corps_etat_libelle: string }>(
  a: T,
): T => {
  const lot = lotDuCorpsEtat(a.corps_etat_libelle) ?? a.corps_etat_libelle;
  return { ...a, corps_etat_libelle: lot, corps_etat_code: simplifier(lot) };
};
