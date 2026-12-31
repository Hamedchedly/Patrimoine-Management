/** Lecture de l'export « Factures ER » et règles de suivi de la facturation. */
import { categorieAPart, ECART_ARRONDI } from "../travaux/suivi.stats.ts";
import { chargerXlsx } from "../xlsx.ts";

export type Facture = {
  numero_facture: string;
  numero_commande: string | null;
  reference: string | null;
  fournisseur: string | null;
  numero_fournisseur: string | null;
  montant: number | null;
  stade: string | null;
  date_facture: string | null;
  date_creation: string | null;
  date_echeance: string | null;
  date_visa: string | null;
  date_analytique: string | null;
  exercice_comptable: number | null;
};

const texte = (v: unknown) => {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return s === "" || s === "..." ? null : s;
};
const nombre = (v: unknown) => {
  const s = texte(v)?.replace(/\s/g, "").replace(",", ".");
  const n = s ? Number(s) : NaN;
  return Number.isFinite(n) ? n : null;
};
/** Date Excel (nombre de jours) ou texte jj/mm/aaaa, sans décalage de fuseau. */
export const dateExcel = (v: unknown): string | null => {
  if (typeof v === "number" && v > 0) {
    return new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  const m = String(v ?? "")
    .trim()
    .match(/^(\d{2})[./-](\d{2})[./-](\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

/** Lignes du tableau (première ligne = en-têtes « NOM.co_v_fact_ged ») vers des factures. */
export const lignesVersFactures = (lignes: unknown[][]): Facture[] => {
  const entetes = (lignes[0] ?? []).map((h) =>
    String(h ?? "")
      .split(".")[0]!
      .trim()
      .toUpperCase(),
  );
  const col = (nom: string) => entetes.indexOf(nom);
  const manquantes = ["FTUN_NUM", "TRAN_NUM", "CEFC_LIB_COURT", "FTUN_MTAPAYER"].filter(
    (n) => col(n) < 0,
  );
  if (manquantes.length)
    throw new Error(
      `Ce fichier n'est pas un export des factures (colonnes absentes : ${manquantes.join(", ")}).`,
    );
  const factures = new Map<string, Facture>();
  for (const l of lignes.slice(1)) {
    const v = (nom: string) => (col(nom) < 0 ? undefined : l[col(nom)]);
    const numero = texte(v("FTUN_NUM"));
    if (!numero) continue;
    factures.set(numero, {
      numero_facture: numero,
      numero_commande: texte(v("TRAN_NUM")),
      reference: texte(v("FTUC_CODFOU")),
      fournisseur: texte(v("ENTC_EMPLOYEUR")),
      numero_fournisseur: texte(v("ENTN_NUM")),
      montant: nombre(v("FTUN_MTAPAYER")),
      stade: texte(v("CEFC_LIB_COURT")),
      date_facture: dateExcel(v("FTUD_PIE")),
      date_creation: dateExcel(v("FTUD_CREAT")),
      date_echeance: dateExcel(v("FTUD_ECHE")),
      date_visa: dateExcel(v("FTUD_VISA")),
      date_analytique: dateExcel(v("FTUD_ANA")),
      exercice_comptable: nombre(v("FTUD_CPT")),
    });
  }
  return [...factures.values()];
};

export const parseFacturesWorkbook = async (data: ArrayBuffer): Promise<Facture[]> => {
  const XLSX = await chargerXlsx();
  const classeur = XLSX.read(data);
  const feuille = classeur.Sheets[classeur.SheetNames[0]!]!;
  return lignesVersFactures(
    XLSX.utils.sheet_to_json<unknown[]>(feuille, { header: 1, raw: true, defval: null }),
  );
};

export type EtatFacture = "payee" | "annulee" | "a_viser" | "en_validation";

export const etatFacture = (f: Pick<Facture, "stade" | "date_visa">): EtatFacture => {
  const s = (f.stade ?? "").toLowerCase();
  if (s.startsWith("pay")) return "payee";
  if (s.startsWith("annul")) return "annulee";
  return f.date_visa ? "en_validation" : "a_viser";
};

export const LIBELLE_ETAT: Record<EtatFacture, string> = {
  payee: "Payée",
  annulee: "Annulée",
  a_viser: "À viser",
  en_validation: "Visée, en attente",
};

const SUIVIS: (keyof Facture)[] = ["stade", "montant", "date_visa", "numero_commande"];

/** Ce que l'import apporte par rapport à ce qui est déjà enregistré. */
export const comparerFactures = (
  importees: Facture[],
  connues: Array<Partial<Facture> & { numero_facture: string }>,
) => {
  const parNumero = new Map(connues.map((f) => [f.numero_facture, f]));
  let nouvelles = 0;
  let modifiees = 0;
  for (const f of importees) {
    const avant = parNumero.get(f.numero_facture);
    if (!avant) nouvelles += 1;
    else if (SUIVIS.some((c) => String(avant[c] ?? "") !== String(f[c] ?? ""))) modifiees += 1;
  }
  return { nouvelles, modifiees, inchangees: importees.length - nouvelles - modifiees };
};

/** Colonnes suffisantes pour savoir ce qui est facturé sur une commande. */
export const COLONNES_FACTURE_SUIVI = "id, numero_commande, montant, stade, date_visa";

/**
 * Une facture visée est facturée, même en attente de paiement. Le « payé » d'une commande est donc
 * complété par ses factures visées ou payées, sans dépasser l'engagé. Visée en totalité, les
 * travaux sont réalisés ; en partie, c'est un acompte ou une situation. La base n'est pas modifiée.
 */
export const avecFacturesVisees = <
  T extends { numero_commande?: string | null; engage?: number | null; paye?: number | null },
>(
  commandes: T[],
  factures: Array<Pick<Facture, "numero_commande" | "montant" | "stade" | "date_visa">>,
): T[] => {
  const visees = new Map<string, number>();
  for (const f of factures) {
    const etat = etatFacture(f);
    if (!f.numero_commande || (etat !== "payee" && etat !== "en_validation")) continue;
    visees.set(f.numero_commande, (visees.get(f.numero_commande) ?? 0) + Number(f.montant ?? 0));
  }
  return commandes.map((c) => {
    const total = Math.round((visees.get(c.numero_commande ?? "") ?? 0) * 100) / 100;
    const facture = c.engage ? Math.min(total, Number(c.engage)) : total;
    if (facture <= Number(c.paye ?? 0)) return c;
    const totale = Number(c.engage) > 0 && facture >= Number(c.engage) - ECART_ARRONDI;
    return { ...c, paye: facture, ...(totale ? { etat_travaux: "Terminés" } : {}) };
  });
};

export type MotifAPart = "syndic" | "HO" | "PMR" | "autre_secteur";

export const LIBELLE_A_PART: Record<MotifAPart, string> = {
  syndic: "Copro / Syndic",
  HO: "HO",
  PMR: "Adaptation PMR",
  autre_secteur: "Hors Secteur 11",
};

/**
 * Ce qui met une facture à part du suivi annuel : un appel de fonds de syndic, une commande HO ou
 * PMR, ou une commande que l'export des commandes ne contient pas (autre secteur ou projet).
 * `exportees` vide : aucun export chargé, on ne conclut rien sur le secteur.
 */
export const motifAPart = (
  f: { numero_commande?: string | null; categorie?: string | null },
  dansSuivi: boolean,
  exportees: ReadonlyMap<string, { nature_analytique?: string | null; descriptif?: string | null }>,
): MotifAPart | null => {
  if (f.categorie === "syndic") return "syndic";
  if (dansSuivi || !f.numero_commande || exportees.size === 0) return null;
  const commande = exportees.get(f.numero_commande);
  return commande ? categorieAPart(commande) : "autre_secteur";
};

type FactureClassable = Pick<
  Facture,
  "numero_facture" | "fournisseur" | "numero_fournisseur" | "stade" | "date_visa"
> & { categorie?: string | null };

const cleFournisseur = (f: Pick<Facture, "fournisseur" | "numero_fournisseur">): string | null =>
  f.numero_fournisseur?.trim() || f.fournisseur?.trim().toUpperCase() || null;

/** Tous les classements d'un fournisseur vont dans le même sens, ou non. */
export type RepereSyndic = "syndic" | "entreprise" | "mixte";

export type FournisseurFactures<T> = {
  cle: string;
  nom: string;
  numero: string | null;
  factures: T[];
  total: number;
  aViser: number;
  enAttente: number;
  payees: number;
  commandes: number;
  derniere: string | null;
  /** Au moins une facture porte une commande du Secteur 11, ou est un appel de fonds. */
  secteur: boolean;
  syndic: RepereSyndic;
};

/** Qui a envoyé des factures : une ligne par fournisseur, sans les factures annulées. */
export const fournisseursDesFactures = <
  T extends FactureClassable &
    Pick<Facture, "montant" | "numero_commande" | "date_facture"> & { aPart: MotifAPart | null },
>(
  factures: T[],
): FournisseurFactures<T>[] => {
  const parCle = new Map<string, T[]>();
  for (const f of factures) {
    const cle = cleFournisseur(f);
    if (!cle || etatFacture(f) === "annulee") continue;
    parCle.set(cle, [...(parCle.get(cle) ?? []), f]);
  }
  const somme = (l: T[], etat?: EtatFacture) =>
    l.reduce((t, f) => t + (!etat || etatFacture(f) === etat ? (f.montant ?? 0) : 0), 0);
  return [...parCle]
    .map(([cle, l]) => {
      const syndics = l.filter((f) => f.categorie === "syndic").length;
      return {
        cle,
        nom: l.find((f) => f.fournisseur)?.fournisseur ?? `Fournisseur ${cle}`,
        numero: l[0]!.numero_fournisseur,
        factures: l,
        total: somme(l),
        aViser: somme(l, "a_viser"),
        enAttente: somme(l, "en_validation"),
        payees: somme(l, "payee"),
        commandes: new Set(l.map((f) => f.numero_commande).filter(Boolean)).size,
        derniere: l.reduce<string | null>(
          (d, f) => (f.date_facture && (!d || f.date_facture > d) ? f.date_facture : d),
          null,
        ),
        secteur: l.some((f) => f.aPart !== "autre_secteur"),
        syndic: (syndics === 0
          ? "entreprise"
          : syndics === l.length
            ? "syndic"
            : "mixte") as RepereSyndic,
      };
    })
    .sort((a, b) => b.total - a.total || a.nom.localeCompare(b.nom, "fr"));
};

/**
 * À l'import, les nouvelles factures d'un fournisseur dont toutes les factures sont classées
 * « syndic » le sont aussi : le repère se pose une seule fois.
 */
export const nouvellesDeSyndics = (
  importees: FactureClassable[],
  connues: FactureClassable[],
): string[] => {
  const vues = new Set(connues.map((f) => f.numero_facture));
  const autres = new Set<string>();
  const syndics = new Set<string>();
  for (const f of connues) {
    const cle = cleFournisseur(f);
    if (!cle || etatFacture(f) === "annulee") continue;
    (f.categorie === "syndic" ? syndics : autres).add(cle);
  }
  return importees
    .filter((f) => {
      const cle = cleFournisseur(f);
      return !!cle && !vues.has(f.numero_facture) && syndics.has(cle) && !autres.has(cle);
    })
    .map((f) => f.numero_facture);
};
