/**
 * RELANCES DE DEVIS regroupées par entreprise (module pur) : un seul mail par entreprise pour
 * toutes ses demandes restées sans réponse après la date limite.
 */
import {
  dateLimiteReponse,
  relanceNecessairePourDevis,
  type SuiviOperationVue,
} from "../psp/suivi.foundation.ts";

/** Une entreprise relancée depuis moins longtemps n'est pas proposée à nouveau. */
export const JOURS_ENTRE_RELANCES = 7;

export type DemandeARelancer = {
  devisId: string;
  pspLigneId: string;
  tranche: string;
  adresse: string | null;
  nature: string | null;
  demandeLe: string | null;
  limite: string | null;
};
export type RelanceEntreprise = {
  cle: string;
  entreprise: string;
  fournisseur_id: string | null;
  /** E-mail saisi avec la demande, pour une entreprise hors référentiel. */
  emailSaisi: string | null;
  demandes: DemandeARelancer[];
};

export function relancesParEntreprise(
  operations: SuiviOperationVue[],
  maintenant: Date,
): RelanceEntreprise[] {
  const groupes = new Map<string, RelanceEntreprise>();
  const seuil = maintenant.getTime() - JOURS_ENTRE_RELANCES * 86_400_000;
  for (const op of operations) {
    if (op.consultation.devis_retenu || op.commandes.nb_commandes > 0) continue;
    for (const e of op.consultation.entreprises) {
      if (!e.relance_necessaire) continue;
      for (const d of e.devis) {
        if (!relanceNecessairePourDevis(d, maintenant)) continue;
        if (d.derniere_relance_at && Date.parse(d.derniere_relance_at) > seuil) continue;
        const cle = e.fournisseur_id ?? e.entreprise.trim().toLowerCase();
        const groupe = groupes.get(cle) ?? {
          cle,
          entreprise: e.entreprise,
          fournisseur_id: e.fournisseur_id,
          emailSaisi: null,
          demandes: [],
        };
        groupe.emailSaisi ??= /E-mail : (\S+@\S+)/.exec(d.commentaire ?? "")?.[1] ?? null;
        groupe.demandes.push({
          devisId: d.id,
          pspLigneId: op.identite.id,
          tranche: op.identite.tranche,
          adresse: op.programmation.adresse_rue ?? op.programmation.adresse,
          nature: op.programmation.nature,
          demandeLe: d.created_at,
          limite: dateLimiteReponse(d)?.toISOString().slice(0, 10) ?? null,
        });
        groupes.set(cle, groupe);
      }
    }
  }
  return [...groupes.values()].sort(
    (a, b) =>
      b.demandes.length - a.demandes.length || a.entreprise.localeCompare(b.entreprise, "fr"),
  );
}
