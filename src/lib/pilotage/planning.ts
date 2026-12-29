/** Position d'une période sur la frise d'une année, en pourcentage (null : hors de l'année). */
export function placerSurAnnee(
  annee: number,
  debut: string,
  fin: string,
): { gauche: number; large: number } | null {
  const t0 = Date.UTC(annee, 0, 1);
  const t1 = Date.UTC(annee + 1, 0, 1);
  const d = Date.parse(`${debut.slice(0, 10)}T00:00:00Z`);
  const f = Date.parse(`${(fin < debut ? debut : fin).slice(0, 10)}T00:00:00Z`) + 86_400_000;
  if (!Number.isFinite(d) || !Number.isFinite(f) || f <= t0 || d >= t1) return null;
  const gauche = ((Math.max(d, t0) - t0) / (t1 - t0)) * 100;
  const large = ((Math.min(f, t1) - Math.max(d, t0)) / (t1 - t0)) * 100;
  return { gauche, large: Math.max(large, 0.6) };
}
