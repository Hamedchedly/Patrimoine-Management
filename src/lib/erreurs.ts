/** Traduit une erreur technique en phrase lisible (module pur, testable). */
export function messageErreur(erreur: unknown): { texte: string; detail: string | null } {
  const detail = erreur instanceof Error ? erreur.message : erreur ? String(erreur) : null;
  const d = (detail ?? "").toLowerCase();
  if (d.includes("acces_refuse"))
    return { texte: "Votre accès a expiré. Rechargez la page pour saisir le code.", detail: null };
  if (d.includes("ext_supabase") || d.includes("variable(s) d'environnement"))
    return {
      texte: "Le site n'est pas relié à sa base de données : la configuration est incomplète.",
      detail,
    };
  if (/fetch failed|failed to fetch|networkerror|timeout|econn|52\d|not accessible/.test(d))
    return {
      texte:
        "La base de données ne répond pas. Vérifiez votre connexion, puis réessayez dans un instant.",
      detail,
    };
  // Refus voulu par la base (année ou programmation figée) : le motif est déjà en clair.
  const figee = /L'année \d{4} est figée[^\n]*/.exec(detail ?? "")?.[0];
  if (figee) return { texte: figee, detail: null };
  if (/does not exist|schema cache|relation /.test(d))
    return {
      texte: "Cette fonction attend une mise à jour de la base de données.",
      detail,
    };
  return { texte: "Une erreur est survenue. Réessayez, puis signalez-la si elle revient.", detail };
}
