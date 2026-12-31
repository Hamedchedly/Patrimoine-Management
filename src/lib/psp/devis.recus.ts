/**
 * DEVIS REÇUS PAR MAIL (module PUR, testable) : format déposé par l'agent mail et
 * rapprochement avec les demandes envoyées. Une proposition n'est jamais enregistrée seule.
 */
import { z } from "zod";

import { normaliserCodeTranche } from "./import.programmation.ts";

const texte = (max: number) => z.string().trim().max(max).nullish();
const jour = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date attendue : AAAA-MM-JJ")
  .nullish();
const montant = z.number().finite().min(0).max(100_000_000).nullish();

export const devisRecuEntreeSchema = z.object({
  source_ref: z.string().trim().min(1).max(300),
  recu_le: jour,
  expediteur: texte(300),
  objet: texte(500),
  entreprise: z.string().trim().min(1).max(300),
  reference: texte(100),
  tranche_code: texte(20),
  adresse: texte(500),
  travaux: texte(2000),
  numero_devis: texte(100),
  date_devis: jour,
  montant_ht: montant,
  montant_ttc: montant,
  resume: texte(4000),
});
export const fichierDevisRecusSchema = z.object({
  format: z.literal("devis-recus"),
  devis: z.array(devisRecuEntreeSchema).min(1).max(500),
});

type Nullable<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };
export type DevisRecu = Nullable<z.infer<typeof devisRecuEntreeSchema>> & { id: string };

/** Référence courte d'une opération, rappelée dans les mails et les devis. */
export const referenceOperation = (pspLigneId: string): string =>
  `S11-${pspLigneId.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

const FORMES = new Set(
  "sas sarl sa eurl sasu ets etablissements societe entreprise groupe".split(" "),
);
const mots = (v: string | null | undefined): string[] =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const nomUtile = (v: string | null | undefined) => mots(v).filter((m) => !FORMES.has(m));

/** Même entreprise : tous les mots utiles du nom le plus court sont dans l'autre. */
export const memeEntreprise = (a: string | null | undefined, b: string | null | undefined) => {
  const [court, long] = [nomUtile(a), nomUtile(b)].sort((x, y) => x.length - y.length);
  return !!court?.length && court.every((m) => long?.includes(m));
};

export type OperationCandidate = {
  id: string;
  tranche: string;
  adresse: string | null;
  nature: string | null;
  demandes: Array<{ id: string; entreprise: string; statut: string; montant?: number | null }>;
};
export type PropositionDevis = {
  operation: OperationCandidate;
  /** Demande envoyée à cette entreprise, à compléter ; null = nouveau devis. */
  devisId: string | null;
  sure: boolean;
  motif: string;
};

const EN_ATTENTE = ["a_demander", "demande_envoyee"];

/** Demande de cette entreprise à compléter : sans réponse, ou reçue sans montant saisi. */
export const demandeOuverte = (op: OperationCandidate, entreprise: string): string | null => {
  const siennes = op.demandes.filter((d) => memeEntreprise(d.entreprise, entreprise));
  return (
    siennes.find((d) => EN_ATTENTE.includes(d.statut))?.id ??
    siennes.find((d) => d.statut === "recu" && d.montant === null)?.id ??
    null
  );
};

export const proposerOperations = (
  recu: Pick<
    DevisRecu,
    "entreprise" | "reference" | "tranche_code" | "travaux" | "objet" | "resume" | "adresse"
  >,
  operations: OperationCandidate[],
): PropositionDevis[] => {
  // La référence propre à la ligne prime : un mail groupé en cite plusieurs.
  const propre = (recu.reference ?? "").toUpperCase();
  const cherche = propre.trim()
    ? propre
    : [recu.objet, recu.travaux, recu.resume].join(" ").toUpperCase();
  const tranche = normaliserCodeTranche(recu.tranche_code ?? "");
  const motsTravaux = new Set(
    mots([recu.travaux, recu.objet, recu.adresse].join(" ")).filter((m) => m.length > 4),
  );
  const notes = operations.flatMap((operation) => {
    const parRef = cherche.includes(referenceOperation(operation.id));
    const parTranche = tranche !== "" && normaliserCodeTranche(operation.tranche) === tranche;
    const devisId = demandeOuverte(operation, recu.entreprise);
    if (!parRef && !parTranche && !devisId) return [];
    const communs = new Set(
      mots([operation.nature, operation.adresse].join(" ")).filter((m) => motsTravaux.has(m)),
    ).size;
    const note =
      (parRef ? 1000 : 0) + (parTranche ? 50 : 0) + (devisId ? 40 : 0) + Math.min(communs, 9);
    const motif = parRef
      ? "référence retrouvée"
      : [parTranche && "même tranche", devisId && "demande envoyée à cette entreprise"]
          .filter(Boolean)
          .join(", ");
    return [{ operation, devisId, motif, note, parRef }];
  });
  notes.sort((a, b) => b.note - a.note);
  const nbRef = notes.filter((n) => n.parRef).length;
  const nbForts = notes.filter((n) => n.note >= 90).length;
  return notes.slice(0, 5).map((n) => ({
    operation: n.operation,
    devisId: n.devisId,
    motif: n.motif,
    // Sûre seulement si une seule opération répond au critère.
    sure: n.parRef ? nbRef === 1 : nbRef === 0 && n.note >= 90 && nbForts === 1,
  }));
};
