/**
 * Lecture COMPLÈTE d'une requête PostgREST (plafonnée à 1000 lignes par appel).
 * La première page est lue seule ; s'il en reste, les suivantes partent par vagues
 * parallèles, au lieu d'attendre chaque page l'une après l'autre.
 *
 * `construire` doit renvoyer une requête NEUVE à chaque appel (les builders Supabase
 * sont mutables). `cle` = colonne unique de tri, pour des pages stables.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- client Supabase non typé ici
type Reponse = { data: any[] | null; error: { message: string } | null };

export const TAILLE_PAGE = 1000;
const VAGUE = 5;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- idem : builder Supabase non typé
export async function toutLire(construire: () => any, cle = "id"): Promise<Reponse> {
  const page = (n: number): PromiseLike<Reponse> =>
    construire()
      .order(cle)
      .range(n * TAILLE_PAGE, (n + 1) * TAILLE_PAGE - 1);

  const premiere = await page(0);
  if (premiere.error || (premiere.data?.length ?? 0) < TAILLE_PAGE) return premiere;

  const lignes = [...(premiere.data ?? [])];
  for (let debut = 1; ; debut += VAGUE) {
    const reponses = await Promise.all(Array.from({ length: VAGUE }, (_, i) => page(debut + i)));
    for (const r of reponses) {
      if (r.error) return r;
      lignes.push(...(r.data ?? []));
      if ((r.data?.length ?? 0) < TAILLE_PAGE) return { data: lignes, error: null };
    }
  }
}

/** Texte saisi → motif sûr pour un filtre PostgREST (`or=(…)` : pas de virgule ni parenthèse). */
export const nettoyerRecherche = (q: string): string =>
  q
    .replace(/[,()"\\%*:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
