/** Tableau des factures : tri et filtre depuis l'en-tête, groupes repliés pour « À part ». */
import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";

import {
  ficheCommande,
  ficheFournisseur,
  ficheTranche,
  type Fiche,
} from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { estEchue } from "@/lib/pilotage/entreprises";
import { etatFacture, LIBELLE_A_PART, LIBELLE_ETAT, type MotifAPart } from "@/lib/factures";
import type { FactureSuivie } from "@/lib/factures/functions";
import { money2 } from "@/lib/formats";

const jour = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
const somme = (liste: FactureSuivie[]) => liste.reduce((t, f) => t + (f.montant ?? 0), 0);

const objet = (f: FactureSuivie) =>
  f.commande
    ? `${f.commande.tranche_code ?? ""} ${f.commande.descriptif ?? ""}`.trim()
    : (f.lieu?.descriptif ?? (f.categorie === "syndic" ? "Appel de fonds" : "Commande hors suivi"));

type Colonne = {
  cle: string;
  titre: string;
  /** Texte affiché, et cherché par le filtre. */
  texte: (f: FactureSuivie) => string;
  /** Valeur de tri, si le texte ne se trie pas tel quel. */
  tri?: (f: FactureSuivie) => string | number;
  classe?: string;
  /** Fiche ouverte au clic. */
  fiche?: (f: FactureSuivie) => Fiche | null;
};

const DEBUT: Colonne[] = [
  { cle: "facture", titre: "Facture", texte: (f) => f.reference ?? f.numero_facture ?? "" },
  {
    cle: "commande",
    titre: "Commande",
    texte: (f) => f.numero_commande ?? "",
    classe: "tabnum",
    // Une commande d'un autre secteur n'est dans aucun fichier importé.
    fiche: (f) => (f.commande || f.lieu ? ficheCommande(f.numero_commande) : null),
  },
];
const LIEU: Colonne[] = [
  {
    cle: "tranche",
    titre: "Tranche",
    texte: (f) => f.lieu?.tranche ?? "",
    fiche: (f) => (f.aPart === "autre_secteur" ? null : ficheTranche(f.lieu?.tranche)),
  },
  { cle: "adresse", titre: "Adresse", texte: (f) => f.lieu?.adresse ?? "" },
];
const FIN: Colonne[] = [
  { cle: "objet", titre: "Objet", texte: objet },
  {
    cle: "entreprise",
    titre: "Entreprise",
    texte: (f) => f.fournisseur ?? "",
    fiche: (f) => ficheFournisseur(f.fournisseur, f.numero_fournisseur),
  },
  {
    cle: "montant",
    titre: "Montant",
    texte: (f) => money2(f.montant),
    tri: (f) => f.montant ?? 0,
    classe: "tabnum whitespace-nowrap",
  },
  {
    cle: "etat",
    titre: "État",
    texte: (f) => LIBELLE_ETAT[etatFacture(f)],
    classe: "whitespace-nowrap",
  },
  {
    cle: "echeance",
    titre: "Échéance",
    texte: (f) => jour(f.date_echeance),
    tri: (f) => f.date_echeance ?? "",
    classe: "tabnum whitespace-nowrap",
  },
];

const GROUPES: MotifAPart[] = ["autre_secteur", "syndic", "HO", "PMR"];

const sansAccent = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f\s]/g, "")
    .toLowerCase();

export default function TableauFactures({
  factures,
  groupees,
  coches,
  surCocher,
  aujourdhui,
}: {
  factures: FactureSuivie[];
  /** Vue « À part » : un groupe replié par motif, avec tranche et adresse. */
  groupees: boolean;
  coches: ReadonlySet<string>;
  surCocher: (ids: string[], oui: boolean) => void;
  aujourdhui: string;
}) {
  const [tri, setTri] = useState<{ cle: string; sens: 1 | -1 }>({ cle: "echeance", sens: 1 });
  const [filtres, setFiltres] = useState<Record<string, string>>({});
  const [ouverts, setOuverts] = useState<ReadonlySet<MotifAPart>>(new Set());
  const colonnes = [...DEBUT, ...(groupees ? LIEU : []), ...FIN];

  const colonneTri = colonnes.find((c) => c.cle === tri.cle) ?? FIN[FIN.length - 1]!;
  const valeur = colonneTri.tri ?? colonneTri.texte;
  const lignes = factures
    .filter((f) =>
      colonnes.every((c) => sansAccent(c.texte(f)).includes(sansAccent(filtres[c.cle] ?? ""))),
    )
    .sort((a, b) => {
      const [va, vb] = [valeur(a), valeur(b)];
      const ecart =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "fr", { numeric: true });
      return ecart * tri.sens;
    });

  const caseTout = (liste: FactureSuivie[], libelle: string) => (
    <input
      type="checkbox"
      aria-label={libelle}
      checked={liste.length > 0 && liste.every((f) => coches.has(f.id))}
      onChange={(e) =>
        surCocher(
          liste.map((f) => f.id),
          e.target.checked,
        )
      }
    />
  );

  const rang = (f: FactureSuivie) => (
    <tr key={f.id}>
      <td className="align-top">
        <input
          type="checkbox"
          aria-label={`Cocher la facture ${f.reference ?? f.numero_facture}`}
          checked={coches.has(f.id)}
          onChange={(e) => surCocher([f.id], e.target.checked)}
        />
      </td>
      {colonnes.map((c) => {
        const echue = c.cle === "echeance" && estEchue(f, aujourdhui);
        return (
          <td
            key={c.cle}
            className={`align-top ${c.classe ?? ""} ${echue ? "font-semibold text-destructive" : ""}`}
          >
            {!c.texte(f) ? (
              <span className="text-muted-foreground">—</span>
            ) : c.fiche ? (
              <LienFiche
                fiche={c.fiche(f)}
                className={c.fiche(f) ? "font-medium text-primary hover:underline" : undefined}
              >
                {c.texte(f)}
              </LienFiche>
            ) : (
              c.texte(f)
            )}
            {echue ? " · échue" : ""}
          </td>
        );
      })}
    </tr>
  );

  return (
    <div className="tableau-cadre rounded-lg border bg-card">
      <table className="tableau">
        <thead>
          <tr>
            <th className="w-10">{caseTout(lignes, "Cocher toutes les factures affichées")}</th>
            {colonnes.map((c) => (
              <th
                key={c.cle}
                aria-sort={
                  tri.cle === c.cle ? (tri.sens === 1 ? "ascending" : "descending") : "none"
                }
                className="align-top"
              >
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap hover:text-foreground"
                  onClick={() =>
                    setTri((t) => ({ cle: c.cle, sens: t.cle === c.cle && t.sens === 1 ? -1 : 1 }))
                  }
                >
                  {c.titre}
                  {tri.cle !== c.cle ? null : tri.sens === 1 ? (
                    <ArrowUp className="size-3" aria-hidden />
                  ) : (
                    <ArrowDown className="size-3" aria-hidden />
                  )}
                </button>
                <input
                  type="search"
                  value={filtres[c.cle] ?? ""}
                  onChange={(e) => setFiltres((f) => ({ ...f, [c.cle]: e.target.value }))}
                  aria-label={`Filtrer : ${c.titre}`}
                  placeholder="Filtrer"
                  className="mt-1 block w-full min-w-20 rounded-md border bg-background px-2 py-1 font-normal text-foreground"
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!groupees
            ? lignes.map(rang)
            : GROUPES.map((motif) => {
                const liste = lignes.filter((f) => f.aPart === motif);
                const ouvert = ouverts.has(motif);
                return (
                  <Fragment key={motif}>
                    <tr className="bg-muted/60">
                      <td>{caseTout(liste, `Cocher ${LIBELLE_A_PART[motif]}`)}</td>
                      <td colSpan={colonnes.length}>
                        <button
                          type="button"
                          aria-expanded={ouvert}
                          className="flex cursor-pointer items-center gap-2 font-semibold"
                          onClick={() =>
                            setOuverts((o) => {
                              const n = new Set(o);
                              if (!n.delete(motif)) n.add(motif);
                              return n;
                            })
                          }
                        >
                          <ChevronRight
                            className={`size-4 transition-transform ${ouvert ? "rotate-90" : ""}`}
                            aria-hidden
                          />
                          {LIBELLE_A_PART[motif]}
                          <span className="tabnum font-normal text-muted-foreground">
                            {liste.length} facture(s), {money2(somme(liste))}
                          </span>
                        </button>
                      </td>
                    </tr>
                    {ouvert ? liste.map(rang) : null}
                  </Fragment>
                );
              })}
        </tbody>
      </table>
      {lignes.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Aucune facture dans cette vue.</p>
      ) : null}
    </div>
  );
}
