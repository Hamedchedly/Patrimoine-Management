/** Incohérences et choix à faire, calculés à partir des données importées (module pur). */
import type { EtatFacture } from "../factures/index.ts";
import { money0 } from "../formats.ts";
import { categorieAPart } from "../travaux/suivi.stats.ts";
import { correspond, type LigneAnalyse } from "./analyse.ts";

export const TYPES_ALERTE = {
  montants: "Une ligne budget avec deux montants",
  depassement: "Ligne budget dépassée",
  doublon: "Travaux peut-être comptés deux fois",
  non_commandee: "Programmé mais pas commandé",
  sans_facture: "Commandé mais rien de facturé",
  a_viser: "Factures à viser",
  absente_suivi: "Commande à ajouter au SUIVSECT",
  sans_commande: "Facture dont la commande manque au SUIVSECT",
} as const;
export type TypeAlerte = keyof typeof TYPES_ALERTE;

/** Ordre de traitement, et la règle qui déclenche chaque alerte en une phrase. */
export const PRIORITES = { haute: "À traiter d'abord", normale: "À trancher", basse: "À vérifier" };
export type Priorite = keyof typeof PRIORITES;
export const REGLES_ALERTE: Record<TypeAlerte, { priorite: Priorite; pourquoi: string }> = {
  a_viser: { priorite: "haute", pourquoi: "Ces factures attendent votre visa." },
  depassement: {
    priorite: "haute",
    pourquoi: "L'engagé dépasse le prévu de plus de 5 % et de plus de 100 €.",
  },
  montants: {
    priorite: "haute",
    pourquoi: "La même ligne budget porte des montants différents : le prévu est incertain.",
  },
  non_commandee: {
    priorite: "normale",
    pourquoi: "Un budget est prévu, mais aucune commande n'est passée.",
  },
  absente_suivi: {
    priorite: "normale",
    pourquoi: "La commande est dans l'export des commandes, pas dans le SUIVSECT importé.",
  },
  sans_commande: {
    priorite: "normale",
    pourquoi: "La facture cite une commande que le SUIVSECT importé ne contient pas.",
  },
  sans_facture: {
    priorite: "basse",
    pourquoi: "La commande est passée, mais aucune facture n'est arrivée.",
  },
  doublon: {
    priorite: "basse",
    pourquoi: "Une ligne sans commande et une commande portent le même libellé.",
  },
};

export type Alerte = {
  cle: string;
  type: TypeAlerte;
  /** Commande ou tranche à ouvrir pour vérifier. */
  commande?: string | null;
  tranche?: string | null;
  /** Exercice concerné, pour filtrer. */
  annee: number | null;
  titre: string;
  detail: string;
  choix: string[];
  /** Reste affichée après une réponse, tant que la situation n'a pas changé. */
  persiste?: boolean;
  /** Réponses qui closent une alerte persistante. */
  clos?: string[];
};

export type FactureAlerte = {
  numero_facture: string;
  numero_commande: string | null;
  fournisseur: string | null;
  montant: number | null;
  date_echeance: string | null;
  etat: EtatFacture;
  connue: boolean;
  categorie?: string | null;
  /** Syndic, HO, PMR ou autre secteur : son absence du suivi est normale. */
  aPart?: string | null;
  date_facture?: string | null;
};

/** Ligne de l'export des commandes (COMD_TRAV_ER) telle qu'elle a été importée. */
export type CommandeImportee = {
  numero: string | null;
  nature: string | null;
  descriptif: string | null;
  tranche: string | null;
  montant: number | null;
  etat: string | null;
  date: string | null;
  importe_le: string | null;
};

/** Commande de l'export absente du suivi annuel. */
export type CommandeHorsSuivi = {
  numero: string;
  annee: number;
  nature: string;
  descriptif: string | null;
  tranche: string | null;
  montant: number;
  /** À signaler : GE, GT ou CP, hors PMR et non annulée. Sinon l'absence est normale. */
  attendue: boolean;
};

const NORMAL = "Normal, rien à faire";

const ilYAUnAn = (jour: Date) =>
  new Date(jour.getFullYear() - 1, jour.getMonth(), jour.getDate()).getTime();

/** Commandes des 12 derniers mois présentes dans l'export mais pas dans le suivi annuel. */
export function commandesHorsSuivi(
  importees: CommandeImportee[],
  suivies: ReadonlySet<string>,
  aujourdHui: Date,
): CommandeHorsSuivi[] {
  // La dernière version importée d'une commande fait foi.
  const dernieres = new Map<string, CommandeImportee>();
  for (const c of [...importees].sort((a, b) =>
    (a.importe_le ?? "").localeCompare(b.importe_le ?? ""),
  ))
    if (c.numero) dernieres.set(c.numero, c);
  const debut = ilYAUnAn(aujourdHui);
  return [...dernieres].flatMap(([numero, c]) => {
    const date = new Date(c.date ?? "");
    if (suivies.has(numero) || !(date.getTime() >= debut)) return [];
    const nature = c.nature?.trim().toUpperCase() ?? "";
    return [
      {
        numero,
        annee: date.getFullYear(),
        nature,
        descriptif: c.descriptif,
        tranche: c.tranche,
        montant: c.montant ?? 0,
        attendue:
          ["GE", "GT", "CP"].includes(nature) &&
          !/^annul/i.test(c.etat ?? "") &&
          !categorieAPart({ nature_analytique: nature, descriptif: c.descriptif }),
      },
    ];
  });
}

const libelle = (l: LigneAnalyse) => l.libelle || l.corps_etat || "Sans description";
const jourFr = (d: string) => d.split("-").reverse().join("/");

/** `courant` : au-delà de cette année, la programmation n'est pas encore à exécuter. */
export function calculerAlertes(
  lignes: LigneAnalyse[],
  factures: FactureAlerte[],
  courant: number,
  horsSuivi: CommandeHorsSuivi[] = [],
  aujourdHui: Date = new Date(),
): Alerte[] {
  const alertes: Alerte[] = [];
  const executables = lignes.filter(
    (l) => !l.apart && l.annee <= courant && l.annee >= courant - 1,
  );

  const parLb = new Map<string, LigneAnalyse[]>();
  for (const l of executables) {
    if (!l.ligne_budget) continue;
    const k = `${l.annee}:${l.ligne_budget}`;
    parLb.set(k, [...(parLb.get(k) ?? []), l]);
  }
  for (const [k, liste] of parLb) {
    const premiere = liste[0]!;
    const nom = `Ligne ${premiere.ligne_budget} (${premiere.annee}), tranche ${premiere.tranche ?? "?"}`;
    const montants = [...new Set(liste.flatMap((l) => (l.budget ? [l.budget] : [])))];
    if (montants.length > 1)
      alertes.push({
        cle: `montants:${k}`,
        type: "montants",
        tranche: premiere.tranche,
        annee: premiere.annee,
        titre: nom,
        detail: `Montants trouvés : ${montants.map(money0).join(" et ")}.`,
        choix: [...montants.map((m) => `Garder ${money0(m)}`), "Additionner les montants"],
      });
    const budget = Math.max(0, ...montants);
    const engage = liste.reduce((s, l) => s + (l.engage ?? 0), 0);
    if (budget > 0 && engage > budget * 1.05 && engage - budget > 100)
      alertes.push({
        cle: `depassement:${k}`,
        type: "depassement",
        tranche: premiere.tranche,
        annee: premiere.annee,
        titre: nom,
        detail: `${money0(engage)} engagés pour ${money0(budget)} prévus. ${liste.map(libelle).join(" ; ")}`,
        choix: ["Normal, laisser ainsi", "Augmenter le budget de la ligne", "Passer en Hors Prog"],
      });
  }

  const commandees = executables.filter((l) => l.numero_commande);
  const sansCommande = executables.filter((l) => !l.numero_commande && (l.budget ?? 0) > 0);
  const doublons = new Set<string>();
  for (const l of sansCommande) {
    const jumelle = commandees.find(
      (c) =>
        c.annee === l.annee &&
        c.tranche === l.tranche &&
        correspond(libelle(l), [libelle(c)]) &&
        correspond(libelle(c), [libelle(l)]),
    );
    if (!jumelle) continue;
    doublons.add(l.id);
    alertes.push({
      cle: `doublon:${l.id}`,
      type: "doublon",
      tranche: l.tranche,
      commande: jumelle.numero_commande,
      annee: l.annee,
      titre: `Tranche ${l.tranche ?? "?"} · ${libelle(l)}`,
      detail: `Une ligne sans commande (${money0(l.budget ?? 0)}) et la commande ${jumelle.numero_commande} portent le même libellé.`,
      choix: ["C'est la même opération", "Ce sont deux travaux différents"],
    });
  }
  for (const l of sansCommande) {
    if (doublons.has(l.id)) continue;
    alertes.push({
      cle: `non_commandee:${l.id}`,
      type: "non_commandee",
      tranche: l.tranche,
      annee: l.annee,
      titre: `Tranche ${l.tranche ?? "?"} · ${libelle(l)}`,
      detail: `${money0(l.budget ?? 0)} prévus en ${l.annee}, aucune commande.`,
      choix: ["Encore à commander", "Reporter en Hors Prog l'an prochain", "Abandonner"],
    });
  }

  // Une commande passée sans aucune facture : reportée ou annulée, elle reste à surveiller. Les
  // années plus anciennes ne comptent que si un montant est encore engagé.
  for (const l of lignes) {
    if (l.apart || !l.numero_commande || (l.paye ?? 0) > 0) continue;
    if (l.annee > courant || (l.annee < courant - 1 && !((l.engage ?? 0) > 0))) continue;
    alertes.push({
      cle: `sans_facture:${l.numero_commande}`,
      type: "sans_facture",
      tranche: l.tranche,
      commande: l.numero_commande,
      annee: l.annee,
      titre: `Commande ${l.numero_commande} · tranche ${l.tranche ?? "?"} · ${libelle(l)}`,
      detail: `${money0(l.engage || l.budget || 0)} commandés en ${l.annee}, rien de facturé.`,
      choix: [`Reportée sur ${l.annee + 1}`, "Annulée", "Facture attendue"],
      persiste: true,
    });
  }

  const anneeParCommande = new Map(
    lignes.flatMap((l) => (l.numero_commande ? [[l.numero_commande, l.annee] as const] : [])),
  );
  const absentes = new Map(horsSuivi.map((c) => [c.numero, c]));
  for (const c of horsSuivi) {
    if (!c.attendue) continue;
    const liees = factures.filter((f) => f.numero_commande === c.numero && f.etat !== "annulee");
    alertes.push({
      cle: `absente_suivi:${c.numero}`,
      type: "absente_suivi",
      annee: c.annee,
      titre: `Commande ${c.numero} · ${c.nature}${c.tranche ? ` · ${c.tranche}` : ""}`,
      detail: [
        c.descriptif ?? "Sans description",
        c.montant ? money0(c.montant) : null,
        liees.length ? `facture ${liees.map((f) => f.numero_facture).join(", ")}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      choix: ["Je l'ajoute au SUIVSECT", NORMAL],
      persiste: true,
      clos: [NORMAL],
    });
  }

  const debut = ilYAUnAn(aujourdHui);
  for (const f of factures) {
    // L'exercice de la commande ; à défaut, l'année de l'échéance.
    const annee =
      anneeParCommande.get(f.numero_commande ?? "") ??
      (f.date_echeance ? Number(f.date_echeance.slice(0, 4)) : null);
    const titre = `Facture ${f.numero_facture} · ${f.fournisseur ?? "?"} · ${money0(f.montant ?? 0)}`;
    if (f.etat === "a_viser")
      alertes.push({
        cle: `a_viser:${f.numero_facture}`,
        type: "a_viser",
        commande: f.connue ? f.numero_commande : null,
        annee,
        titre,
        detail: `Commande ${f.numero_commande ?? "?"}${f.date_echeance ? `, échéance le ${jourFr(f.date_echeance)}` : ""}.`,
        choix: ["Je la vise", "Je la conteste"],
      });
    // Une commande de l'export est déjà signalée ci-dessus, ou son absence est normale.
    if (f.connue || f.etat === "annulee" || f.categorie === "syndic" || f.aPart) continue;
    if (absentes.has(f.numero_commande ?? "")) continue;
    if (f.date_facture && new Date(f.date_facture).getTime() < debut) continue;
    alertes.push({
      cle: `sans_commande:${f.numero_facture}`,
      type: "sans_commande",
      annee,
      titre,
      detail: `La commande ${f.numero_commande ?? "?"} n'est pas dans le suivi importé.`,
      choix: ["HO ou PMR, à part", "Hors de mon secteur", "Je l'ajoute au SUIVSECT"],
    });
  }
  return alertes;
}
