/** Incohérences et choix à faire, calculés à partir des données importées (module pur). */
import type { EtatFacture } from "../factures/index.ts";
import { money0 } from "../formats.ts";
import { correspond, type LigneAnalyse } from "./analyse.ts";

export const TYPES_ALERTE = {
  montants: "Une ligne budget avec deux montants",
  depassement: "Ligne budget dépassée",
  doublon: "Travaux peut-être comptés deux fois",
  non_commandee: "Programmé mais pas commandé",
  sans_facture: "Commandé mais rien de facturé",
  a_viser: "Factures à viser",
  sans_commande: "Factures dont la commande est inconnue",
} as const;
export type TypeAlerte = keyof typeof TYPES_ALERTE;

export type Alerte = {
  cle: string;
  type: TypeAlerte;
  /** Exercice concerné, pour filtrer. */
  annee: number | null;
  titre: string;
  detail: string;
  choix: string[];
  /** Reste affichée après une réponse, tant que la situation n'a pas changé. */
  persiste?: boolean;
};

export type FactureAlerte = {
  numero_facture: string;
  numero_commande: string | null;
  fournisseur: string | null;
  montant: number | null;
  date_echeance: string | null;
  etat: EtatFacture;
  connue: boolean;
};

const libelle = (l: LigneAnalyse) => l.libelle || l.corps_etat || "Sans description";
const jourFr = (d: string) => d.split("-").reverse().join("/");

/** `courant` : au-delà de cette année, la programmation n'est pas encore à exécuter. */
export function calculerAlertes(
  lignes: LigneAnalyse[],
  factures: FactureAlerte[],
  courant: number,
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
        annee,
        titre,
        detail: `Commande ${f.numero_commande ?? "?"}${f.date_echeance ? `, échéance le ${jourFr(f.date_echeance)}` : ""}.`,
        choix: ["Je la vise", "Je la conteste"],
      });
    else if (!f.connue && f.etat === "en_validation")
      alertes.push({
        cle: `sans_commande:${f.numero_facture}`,
        type: "sans_commande",
        annee,
        titre,
        detail: `La commande ${f.numero_commande ?? "?"} n'est pas dans le suivi importé.`,
        choix: ["HO ou PMR, à part", "Hors de mon secteur", "Commande à ajouter au suivi"],
      });
  }
  return alertes;
}
