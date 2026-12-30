/** Courrier au chargé de clientèle et bilan exportable (module pur). */
export type LigneCourrier = {
  sousSecteur: string;
  cc: string | null;
  tranche: string;
  adresse: string | null;
  ville: string | null;
  nature: string | null;
  debut: string | null;
  fin: string | null;
};

export type Destinataires = {
  sous_secteur: string;
  charge_nom: string | null;
  charge_email: string | null;
  responsable_nom: string | null;
  responsable_email: string | null;
};

const jourFr = (d: string) => d.split("-").reverse().join("/");

export function texteCourrier(
  annee: number,
  sousSecteur: string,
  nom: string | null,
  lignes: LigneCourrier[],
) {
  const sujet = `Travaux ${annee}, sous-secteur ${sousSecteur}`;
  const travaux = [...lignes]
    .sort((a, b) => a.tranche.localeCompare(b.tranche, "fr", { numeric: true }))
    .map((l) => {
      const lieu = [l.adresse, l.ville].filter(Boolean).join(", ");
      const dates = l.debut
        ? `du ${jourFr(l.debut)}${l.fin && l.fin !== l.debut ? ` au ${jourFr(l.fin)}` : ""}`
        : "dates à fixer";
      return `- Tranche ${l.tranche}${lieu ? `, ${lieu}` : ""} : ${l.nature ?? "travaux"} (${dates})`;
    });
  const corps = [
    `Bonjour${nom ? ` ${nom}` : ""},`,
    "",
    `Voici les travaux prévus en ${annee} sur le sous-secteur ${sousSecteur} :`,
    "",
    ...travaux,
    "",
    "Merci de me signaler tout point à prendre en compte avant le démarrage.",
    "",
    "Cordialement",
  ].join("\n");
  return { sujet, corps };
}

/** Lien « mailto » : au-delà d'environ 1 800 caractères, le corps est à coller à la main. */
export function lienCourrier(d: Destinataires | undefined, sujet: string, corps: string) {
  const court = encodeURIComponent(corps);
  const champs = [
    `subject=${encodeURIComponent(sujet)}`,
    ...(d?.responsable_email ? [`cc=${encodeURIComponent(d.responsable_email)}`] : []),
    `body=${court.length <= 1800 ? court : encodeURIComponent("(coller ici le texte copié)")}`,
  ];
  return {
    href: `mailto:${encodeURIComponent(d?.charge_email ?? "")}?${champs.join("&")}`,
    complet: court.length <= 1800,
  };
}
