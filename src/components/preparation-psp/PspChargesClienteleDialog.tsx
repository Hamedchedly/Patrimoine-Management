/**
 * V7.5 §8 + V7.6 §9-11 + V7.7 §8 + V8.16w — RÉFÉRENTIEL CHARGÉ CLIENTÈLE.
 *  · consultation / modification / ajout / désactivation (service_role) ;
 *  · un même CC peut gérer plusieurs sous-secteurs (clé = sous_secteur) ;
 *  · V8.16w — le code SOUS-SECTEUR est VERROUILLÉ (provient du fichier ISIS
 *    patrimoine via `tranches.sous_secteur`, jamais créé/modifié manuellement) ;
 *    seuls le NOM du CC (`charge_clientele`) et l'ID (`identifiant_personnel`,
 *    format « 1ʳᵉ lettre du prénom + nom ») sont modifiables ;
 *  · signale les sous-secteurs du patrimoine sans CC renseigné ;
 *  · e-mail du chargé et de sa responsable (destinataires des courriers) : même fiche ;
 *  · `onChanged` permet d'invalider la référence (rafraîchissement du CC partout).
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getPspChargesClientele } from "@/lib/psp/prep.data.functions";
import type { ChargesClienteleReferentiel } from "@/lib/psp/prep.data";
import { savePspChargeClientele } from "@/lib/psp/prep.supabase.functions";
import { enregistrerDestinataires, getDestinataires } from "@/lib/pilotage/courriers.functions";

const CHAMPS = [
  ["chargeClientele", "Nom du chargé de clientèle", "text"],
  ["email", "Son e-mail", "email"],
  ["responsableNom", "Responsable", "text"],
  ["responsableEmail", "E-mail de la responsable", "email"],
  ["identifiantPersonnel", "ID (1ʳᵉ lettre du prénom + nom)", "text"],
] as const;

type LigneEditable = {
  sousSecteur: string;
  chargeClientele: string;
  identifiantPersonnel: string;
  actif: boolean;
  email: string;
  responsableNom: string;
  responsableEmail: string;
};

/**
 * V7.7 §7 — CORPS réutilisable (table + ajout + actions) : affiché dans la
 * console « Paramètres PSP » (onglet Chargés clientèle) et dans le dialogue seul.
 */
export function ReferentielChargesClienteleBody({
  sousSecteursConnus = [],
  onChanged,
}: {
  sousSecteursConnus?: string[] | undefined;
  onChanged?: (() => void) | undefined;
}) {
  const fetchFn = useServerFn(getPspChargesClientele);
  const saveFn = useServerFn(savePspChargeClientele);
  const queryClient = useQueryClient();
  const lireMails = useServerFn(getDestinataires);
  const ecrireMails = useServerFn(enregistrerDestinataires);
  const mails = useQuery({ queryKey: ["destinataires"], queryFn: () => lireMails(), retry: false });
  const mailsDe = new Map((mails.data ?? []).map((d) => [d.sous_secteur, d]));
  const [lignes, setLignes] = useState<ChargesClienteleReferentiel[]>([]);
  const [charge, setCharge] = useState(false);
  const [edition, setEdition] = useState<LigneEditable | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const recharger = () => {
    setCharge(true);
    setMessage(null);
    void fetchFn().then((data) => {
      setLignes((data ?? []) as ChargesClienteleReferentiel[]);
      setCharge(false);
    });
  };

  useEffect(() => {
    recharger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apresSauvegarde = () => {
    setEdition(null);
    recharger();
    onChanged?.();
  };

  const enregistrer = async () => {
    if (!edition) return;
    if (!edition.sousSecteur.trim()) {
      setMessage("Le sous-secteur est obligatoire.");
      return;
    }
    if (!edition.identifiantPersonnel.trim()) {
      setMessage("L'ID chargé clientèle est obligatoire.");
      return;
    }
    // V7.9 §5 — ID normalisé en MAJUSCULES (la règle est aussi appliquée serveur).
    const id = edition.identifiantPersonnel.trim().toUpperCase();
    // V7.9 §4 — le nom complet n'est plus saisi dans cette grille : il est
    // conservé pour l'existant ; pour un NOUVEAU sous-secteur, il prend la valeur
    // de l'ID (la table PSP affiche alors cet ID dans la colonne CC).
    const nom = edition.chargeClientele?.trim() || id;
    setSaving(true);
    setMessage(null);
    try {
      // Les adresses d'abord : une adresse mal saisie ne laisse rien à moitié enregistré.
      await ecrireMails({
        data: {
          sous_secteur: edition.sousSecteur.trim(),
          charge_nom: nom,
          charge_email: edition.email.trim() || null,
          responsable_nom: edition.responsableNom.trim() || null,
          responsable_email: edition.responsableEmail.trim() || null,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["destinataires"] });
      await saveFn({
        data: {
          sousSecteur: edition.sousSecteur.trim(),
          chargeClientele: nom,
          identifiantPersonnel: id,
          actif: edition.actif,
        },
      });
      apresSauvegarde();
    } catch (e) {
      setMessage(`Enregistrement impossible : ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const basculerActif = async (l: ChargesClienteleReferentiel) => {
    setSaving(true);
    setMessage(null);
    try {
      await saveFn({
        data: {
          sousSecteur: l.sous_secteur,
          chargeClientele: l.charge_clientele,
          identifiantPersonnel: l.identifiant_personnel ?? null,
          actif: !l.actif,
        },
      });
      apresSauvegarde();
    } catch (e) {
      setMessage(`Mise à jour impossible : ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const manquants = sousSecteursConnus
    .filter((ss) => !lignes.some((l) => l.sous_secteur === ss && l.actif))
    .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  return (
    <div className="space-y-2">
      {manquants.length > 0 ? (
        <p className="rounded-lg border border-warning/40 bg-warning/15 p-2 text-xs font-semibold leading-tight text-warning-text">
          Sous-secteur(s) du patrimoine sans chargé clientèle renseigné : {manquants.join(", ")}.
          Ajoutez-les ci-dessous.
        </p>
      ) : null}

      {edition ? (
        <form
          className="space-y-2 rounded-lg border bg-muted/40 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void enregistrer();
          }}
        >
          <p className="text-sm font-semibold">Sous-secteur {edition.sousSecteur}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {CHAMPS.map(([cle, libelle, type]) => (
              <label key={cle} className="text-xs text-muted-foreground">
                {libelle}
                <Input
                  type={type}
                  value={edition[cle]}
                  onChange={(e) =>
                    setEdition({
                      ...edition,
                      [cle]:
                        cle === "identifiantPersonnel"
                          ? e.target.value.toUpperCase()
                          : e.target.value,
                    })
                  }
                  className="h-8 text-sm text-foreground"
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="mr-auto flex cursor-pointer items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={edition.actif}
                onChange={(e) => setEdition({ ...edition, actif: e.target.checked })}
                className="size-3.5 cursor-pointer"
              />
              Actif
            </label>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEdition(null)}>
              Annuler
            </Button>
            <Button type="submit" size="sm" disabled={saving || mails.isError}>
              Enregistrer
            </Button>
          </div>
        </form>
      ) : null}

      <div className="max-h-[50vh] overflow-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-20 text-xs font-semibold">Sous-secteur</TableHead>
              <TableHead className="text-xs font-semibold">Chargé de clientèle</TableHead>
              <TableHead className="text-xs font-semibold">ID</TableHead>
              <TableHead className="text-xs font-semibold">Responsable</TableHead>
              <TableHead className="w-44 text-xs font-semibold">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {charge ? (
              <TableRow>
                <TableCell colSpan={5} className="py-3 text-center text-xs text-muted-foreground">
                  Chargement…
                </TableCell>
              </TableRow>
            ) : null}
            {!charge && lignes.length === 0 && !edition ? (
              <TableRow>
                <TableCell colSpan={5} className="py-3 text-center text-xs text-muted-foreground">
                  Aucune entrée — le référentiel n'est pas encore renseigné.
                </TableCell>
              </TableRow>
            ) : null}
            {!charge &&
              lignes.map((l) => (
                <TableRow key={l.sous_secteur}>
                  <TableCell className="font-mono text-xs font-semibold">
                    {l.sous_secteur}
                  </TableCell>
                  <TableCell className="text-xs font-semibold">
                    {l.charge_clientele || "—"}
                    <span className="block font-normal text-muted-foreground">
                      {mailsDe.get(l.sous_secteur)?.charge_email ?? "E-mail à saisir"}
                    </span>
                    {l.anciens?.map((a) => (
                      <span
                        key={`${a.identifiant_personnel}-${a.fin}`}
                        className="block font-normal text-muted-foreground"
                      >
                        Avant : {a.identifiant_personnel} jusqu'au{" "}
                        {a.fin.split("-").reverse().join("/")}
                      </span>
                    ))}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold">
                    {l.identifiant_personnel ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs">
                    {mailsDe.get(l.sous_secteur)?.responsable_nom ?? "—"}
                    <span className="block text-muted-foreground">
                      {mailsDe.get(l.sous_secteur)?.responsable_email}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() =>
                          setEdition({
                            sousSecteur: l.sous_secteur,
                            chargeClientele: l.charge_clientele,
                            identifiantPersonnel: l.identifiant_personnel ?? "",
                            actif: l.actif,
                            email: mailsDe.get(l.sous_secteur)?.charge_email ?? "",
                            responsableNom: mailsDe.get(l.sous_secteur)?.responsable_nom ?? "",
                            responsableEmail: mailsDe.get(l.sous_secteur)?.responsable_email ?? "",
                          })
                        }
                      >
                        Modifier
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        disabled={saving}
                        onClick={() => void basculerActif(l)}
                      >
                        {l.actif ? "Désactiver" : "Activer"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            {/* V8.16u — sous-secteurs RÉELS (patrimoine/commandes) sans CC : visibles,
                avec action « Ajouter un CC » (pré-remplit le sous-secteur). */}
            {!charge &&
              manquants.map((ss) => (
                <TableRow key={`sans-cc:${ss}`} className="bg-warning/10">
                  <TableCell className="font-mono text-xs font-semibold">{ss}</TableCell>
                  <TableCell colSpan={3} className="text-xs italic text-muted-foreground">
                    Aucun chargé de clientèle
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        setEdition({
                          sousSecteur: ss,
                          chargeClientele: "",
                          identifiantPersonnel: "",
                          actif: true,
                          email: "",
                          responsableNom: "",
                          responsableEmail: "",
                        })
                      }
                    >
                      Ajouter un CC
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      {message ? (
        <p className="rounded border border-warning/40 bg-warning/15 px-2 py-1 text-xs font-semibold text-warning-text">
          {message}
        </p>
      ) : null}
    </div>
  );
}
