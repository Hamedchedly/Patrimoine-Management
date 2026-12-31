/** Position d'une période sur une frise allant de `t0` à `t1` exclu, en pourcentage. */
export function placerSurPeriode(
  t0: number,
  t1: number,
  debut: string,
  fin: string,
): { gauche: number; large: number } | null {
  const d = Date.parse(`${debut.slice(0, 10)}T00:00:00Z`);
  const f = Date.parse(`${(fin < debut ? debut : fin).slice(0, 10)}T00:00:00Z`) + 86_400_000;
  if (!Number.isFinite(d) || !Number.isFinite(f) || f <= t0 || d >= t1) return null;
  const gauche = ((Math.max(d, t0) - t0) / (t1 - t0)) * 100;
  const large = ((Math.min(f, t1) - Math.max(d, t0)) / (t1 - t0)) * 100;
  return { gauche, large: Math.max(large, 0.6) };
}

/** Position d'une période sur la frise d'une année (null : hors de l'année). */
export const placerSurAnnee = (annee: number, debut: string, fin: string) =>
  placerSurPeriode(Date.UTC(annee, 0, 1), Date.UTC(annee + 1, 0, 1), debut, fin);

export type Trimestre = 1 | 2 | 3 | 4;
export const TRIMESTRES: readonly Trimestre[] = [1, 2, 3, 4];

/** Premier et dernier jour d'un trimestre : la saisie « Q2 » s'enregistre comme ces deux dates. */
export function bornesTrimestre(annee: number, q: Trimestre): { debut: string; fin: string } {
  const jour = (t: number) => new Date(t).toISOString().slice(0, 10);
  return {
    debut: jour(Date.UTC(annee, (q - 1) * 3, 1)),
    fin: jour(Date.UTC(annee, q * 3, 0)),
  };
}

/** Trimestres de l'année touchés par la période (vide : hors de l'année). */
export function trimestresDe(annee: number, debut: string, fin: string): Trimestre[] {
  const d = debut.slice(0, 10);
  const f = (fin < debut ? debut : fin).slice(0, 10);
  return TRIMESTRES.filter((q) => {
    const b = bornesTrimestre(annee, q);
    return d <= b.fin && f >= b.debut;
  });
}

/**
 * Date promise ou demande en attente, notée dans la remarque d'une opération sous la forme
 * « [Promis …] texte » ou « [Demande …] texte ».
 */
export function engagementDe(remarques: string | null | undefined): string | null {
  const m = /\[(Promis|Demande)([^\]]*)\]\s*([^[]*)/.exec(remarques ?? "");
  if (!m) return null;
  return `${m[1]}${m[2]} : ${m[3]!.trim()}`;
}
