/** Accueil (module pur) : prochaines échéances et activité récente, lues dans les données du site. */
import { etatFacture, type Facture } from "../factures/index.ts";
import { money0 } from "../formats.ts";
import { estEcartee, type LigneOperation } from "../kanban/lignes.ts";
import type { CommandePasseeKanban } from "../kanban/view.ts";
import type { PlanningOperation } from "../psp/chantier.ts";
import { dateLimiteReponse, type SuiviOperationVue } from "../psp/suivi.foundation.ts";
import type { TonStatut } from "../statuts.ts";
import { datesDe } from "./pastille.ts";

export type Repere = {
  cle: string;
  /** Jour ISO (aaaa-mm-jj). */
  date: string;
  type: string;
  ton: TonStatut;
  texte: string;
  detail: string | null;
  montant?: number;
  /** Opération à ouvrir. */
  op?: string;
  /** Page à ouvrir quand ce n'est pas une opération. */
  page?: "/factures" | "/imports";
};

/** Jour à Paris : le serveur et la base sont à l'heure UTC. */
export const jourParis = (d: Date | string): string => {
  if (typeof d === "string" && d.length === 10) return d;
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("sv", { timeZone: "Europe/Paris" });
};
export const ajouterJours = (jour: string, n: number): string =>
  new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const jourLisible = (jour: string): string =>
  new Date(`${jour}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const nomLigne = (l: LigneOperation) => `${l.tranche} · ${l.nature ?? "Sans description"}`;
const nomOp = (o: SuiviOperationVue) =>
  `${o.identite.tranche} · ${o.programmation.nature ?? "Sans description"}`;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Ce qui tombe dans les prochains jours : début et fin de travaux, réponses, factures. */
export function prochainesEcheances({
  lignes,
  planning,
  operations,
  factures,
  aujourdhui,
  jours = 45,
}: {
  lignes: LigneOperation[];
  planning: Map<string, PlanningOperation>;
  operations: SuiviOperationVue[];
  factures: Facture[];
  aujourdhui: string;
  jours?: number;
}): Repere[] {
  const limite = ajouterJours(aujourdhui, jours);
  const proche = (d: string) => d >= aujourdhui && d <= limite;
  const reperes: Repere[] = [];
  for (const l of lignes) {
    if (estEcartee(l) || l.signaleeTerminee || l.colonne === "fin_des_travaux") continue;
    const dates = datesDe(l, planning.get(l.key));
    if (!dates) continue;
    const commun = {
      texte: nomLigne(l),
      detail: l.entreprise,
      ...(l.kind === "op" ? { op: l.key } : {}),
    };
    const debut = dates.debut.slice(0, 10);
    const fin = dates.fin.slice(0, 10);
    if (proche(debut))
      reperes.push({ cle: `debut:${l.key}`, date: debut, type: "Début", ton: "accent", ...commun });
    if (proche(fin) && fin !== debut)
      reperes.push({ cle: `fin:${l.key}`, date: fin, type: "Fin", ton: "succes", ...commun });
  }
  for (const o of operations) {
    if (o.consultation.devis_retenu || o.commandes.nb_commandes > 0) continue;
    for (const e of o.consultation.entreprises)
      for (const d of e.devis) {
        if (d.statut !== "demande_envoyee") continue;
        const date = dateLimiteReponse(d)?.toISOString();
        if (!date || !proche(jourParis(date))) continue;
        reperes.push({
          cle: `reponse:${d.id}`,
          date: jourParis(date),
          type: "Réponse devis",
          ton: "attention",
          texte: e.entreprise,
          detail: nomOp(o),
          op: o.identite.id,
        });
      }
  }
  // Une ligne par fournisseur et par état : huit factures à payer ne font pas huit lignes.
  const groupes = new Map<string, { etat: string; liste: Facture[] }>();
  for (const f of factures) {
    const etat = etatFacture(f);
    if (etat === "payee" || etat === "annulee" || !f.date_echeance) continue;
    if (!proche(f.date_echeance.slice(0, 10))) continue;
    const cle = `${etat}:${f.numero_fournisseur ?? f.fournisseur ?? f.numero_facture}`;
    const g = groupes.get(cle) ?? { etat, liste: [] };
    g.liste.push(f);
    groupes.set(cle, g);
  }
  for (const [cle, { etat, liste }] of groupes) {
    const dates = liste.map((f) => f.date_echeance!.slice(0, 10)).sort();
    const s = liste.length > 1 ? "s" : "";
    const fin = dates.at(-1)!;
    const etale = fin !== dates[0] ? `, jusqu'au ${jourLisible(fin)}` : "";
    reperes.push({
      cle: `facture:${cle}`,
      date: dates[0]!,
      type: etat === "a_viser" ? "À viser" : "Paiement",
      ton: etat === "a_viser" ? "danger" : "neutre",
      texte: liste[0]!.fournisseur ?? `Facture ${liste[0]!.numero_facture}`,
      detail:
        etat === "a_viser"
          ? `${liste.length} facture${s} à viser${etale}`
          : `${liste.length} facture${s} visée${s}, à payer${etale}`,
      montant: liste.reduce((t, f) => t + (f.montant ?? 0), 0),
      page: "/factures",
    });
  }
  return reperes.sort(
    (a, b) => a.date.localeCompare(b.date) || a.texte.localeCompare(b.texte, "fr"),
  );
}

/**
 * Derniers événements enregistrés. Plusieurs événements du même type le même jour (envoi groupé,
 * import de factures) tiennent sur une seule ligne.
 */
export function activiteRecente({
  operations,
  commandesPassees,
  factures,
  dernierImport,
  aujourdhui,
  max = 8,
}: {
  operations: SuiviOperationVue[];
  commandesPassees: CommandePasseeKanban[];
  factures: Facture[];
  dernierImport: string | null;
  aujourdhui: string;
  max?: number;
}): Repere[] {
  const bruts: Array<Repere & { groupe: string }> = [];
  const noter = (
    quand: string | null | undefined,
    groupe: string,
    r: Omit<Repere, "date" | "cle">,
    id: string,
  ) => {
    const date = quand ? jourParis(quand) : "";
    if (date && date <= aujourdhui) bruts.push({ ...r, groupe, date, cle: `${groupe}:${id}` });
  };
  for (const o of operations)
    for (const e of o.consultation.entreprises)
      for (const d of e.devis) {
        const commun = { texte: e.entreprise, op: o.identite.id };
        if (d.statut !== "a_demander")
          noter(
            d.created_at,
            "devis demandé",
            { type: "Devis demandé", ton: "attention", detail: nomOp(o), ...commun },
            d.id,
          );
        noter(
          d.derniere_relance_at,
          "relance",
          { type: "Relance", ton: "attention", detail: nomOp(o), ...commun },
          d.id,
        );
        if (["recu", "a_analyser", "retenu", "non_retenu"].includes(d.statut))
          noter(
            d.date_devis,
            "devis reçu",
            {
              type: "Devis reçu",
              ton: "info",
              detail: [nomOp(o), d.montant ? money0(d.montant) : null].filter(Boolean).join(" · "),
              ...commun,
            },
            d.id,
          );
      }
  for (const c of commandesPassees)
    noter(
      c.date_commande,
      "commande",
      {
        type: "Commande",
        ton: "accent",
        texte: c.entreprise,
        detail: [c.tranche_code, c.libelle].filter(Boolean).join(" · ") || null,
        ...(c.psp_ligne_id ? { op: c.psp_ligne_id } : {}),
      },
      c.id,
    );
  for (const f of factures)
    noter(
      f.date_creation ?? f.date_facture,
      "facture",
      {
        type: "Facture",
        ton: "neutre",
        texte: f.fournisseur ?? `Facture ${f.numero_facture}`,
        detail: money0(f.montant ?? 0),
        page: "/factures",
      },
      f.numero_facture,
    );
  noter(
    dernierImport,
    "import",
    {
      type: "Import",
      ton: "succes",
      texte: "Suivi annuel importé",
      detail: null,
      page: "/imports",
    },
    "suivi",
  );

  const parJour = new Map<string, typeof bruts>();
  for (const b of bruts) {
    const k = `${b.date}|${b.groupe}`;
    parJour.set(k, [...(parJour.get(k) ?? []), b]);
  }
  return [...parJour.values()]
    .sort((a, b) => b[0]!.date.localeCompare(a[0]!.date))
    .slice(0, max)
    .map((liste) => {
      const { groupe, ...premier } = liste[0]!;
      if (liste.length === 1) return premier;
      const noms = [...new Set(liste.map((l) => l.texte))];
      const memeOp = liste.every((l) => l.op === premier.op);
      const { op, ...reste } = premier;
      return {
        ...reste,
        ...(memeOp && op ? { op } : {}),
        texte:
          noms.slice(0, 2).join(", ") + (noms.length > 2 ? ` et ${noms.length - 2} autres` : ""),
        detail: `${pluriel(liste.length, groupe === "devis demandé" ? "demande" : groupe === "devis reçu" ? "offre" : groupe)}`,
      };
    });
}
