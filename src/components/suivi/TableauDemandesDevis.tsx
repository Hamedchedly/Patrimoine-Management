/**
 * V8.10 — TABLEAU DES DEMANDES DE DEVIS (onglets de /suivi).
 *
 * Tableau partagé par les deux onglets : « Suivi annuel » (opérations sans
 * commande → demandes de devis) et « PSP » (opérations programmées). Filtre
 * d'avancement dérivé des données RÉELLES (psp_devis) : Sans devis /
 * Attente de devis / Devis reçus / Toutes. Aucun MOCK, aucun état inventé.
 * Clic sur une ligne → ouvre la fiche opération (workflow demande de devis).
 */
import { useMemo, useState } from "react";
import { AlertTriangle, CheckSquare, ChevronRight, Send, X } from "lucide-react";

import DevisGroupesParLotDialog from "@/components/suivi/DevisGroupesParLotDialog";
import { EtiquetteTranche } from "@/components/tranches/EtiquetteTranche";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { money0 } from "@/lib/formats";
import { secteurDe } from "@/lib/travaux";
import {
  AVANCEMENT_DEVIS_LABELS,
  AVANCEMENT_DEVIS_OPTIONS,
  filtrerAvancementDevis,
  type AvancementDevis,
  type LigneDemandeDevis,
} from "@/lib/psp/suivi.view";

const AVANCEMENT_BADGE: Record<AvancementDevis, string> = {
  sans_devis: "bg-slate-100 text-slate-600",
  attente_devis: "bg-amber-100 text-amber-800",
  devis_recus: "bg-emerald-600 text-white",
};

/** V8.16n — colonnes triables du tableau. */
type CleTri =
  "lb" | "tranche" | "adresse" | "ville" | "operation" | "corps" | "budget" | "avancement";

/** En-tête cliquable (tri asc/desc). */
function TriEnTete({
  cle,
  label,
  tri,
  onTri,
}: {
  cle: CleTri;
  label: string;
  tri: { cle: CleTri; dir: 1 | -1 };
  onTri: (cle: CleTri) => void;
}) {
  return (
    <th className="px-2 py-1.5 font-bold">
      <button
        type="button"
        onClick={() => onTri(cle)}
        className="inline-flex items-center gap-1 uppercase transition-colors hover:text-foreground"
        title="Trier"
      >
        {label}
        <span className="text-[8px]">{tri.cle === cle ? (tri.dir === 1 ? "▲" : "▼") : "⇅"}</span>
      </button>
    </th>
  );
}

/** Filtre segmenté de l'avancement devis. */
export default function TableauDemandesDevis({
  titre,
  sousTitre,
  lignes,
  onOpen,
  onEnvoye,
  etiquettesParTranche,
}: {
  titre: string;
  sousTitre?: string;
  lignes: LigneDemandeDevis[];
  onOpen: (l: LigneDemandeDevis) => void;
  /** V8.16o — rechargement après un envoi groupé (demandes enregistrées). */
  onEnvoye?: (() => Promise<void>) | undefined;
  /** V8.18 — étiquettes des tranches (VEFA, RACHAT…) affichées sous le TR. */
  etiquettesParTranche?: Record<string, string | null>;
}) {
  // V8.10 — vue par défaut « Sans devis » (ce qui doit encore être demandé).
  const [avancement, setAvancement] = useState<AvancementDevis | "toutes">("sans_devis");
  // V8.16n — tri par colonne (clic sur l'en-tête).
  const [tri, setTri] = useState<{ cle: CleTri; dir: 1 | -1 }>({ cle: "tranche", dir: 1 });
  // V8.16p — mode sélection : les cases à cocher n'apparaissent qu'après clic sur
  // « Envoyer un mail groupé » (sélection des opérations → Continuer → entreprises → mail).
  const [modeSelection, setModeSelection] = useState(false);
  const [selectionIds, setSelectionIds] = useState<string[]>([]);
  const [mailGroupeOuvert, setMailGroupeOuvert] = useState(false);
  const basculerSelection = (key: string) =>
    setSelectionIds((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  const quitterModeSelection = () => {
    setSelectionIds([]);
    setModeSelection(false);
  };
  const lignesSelection = useMemo(
    () => lignes.filter((l) => selectionIds.includes(l.key)),
    [lignes, selectionIds],
  );
  // V9 — envoi en un clic : toutes les opérations sans devis, groupées par lot.
  const lignesSansDevis = useMemo(
    () => lignes.filter((l) => l.avancement === "sans_devis" && l.pspLigneId),
    [lignes],
  );
  const basculerTri = (cle: CleTri) =>
    setTri((t) => (t.cle === cle ? { cle, dir: t.dir === 1 ? -1 : 1 } : { cle, dir: 1 }));
  const visibles = useMemo(() => {
    const rows = filtrerAvancementDevis(lignes, avancement);
    return [...rows].sort((a, b) => {
      let va: string | number;
      let vb: string | number;
      switch (tri.cle) {
        case "lb":
          va = a.ligne_budget ?? "";
          vb = b.ligne_budget ?? "";
          break;
        case "tranche":
          va = a.tranche;
          vb = b.tranche;
          break;
        case "adresse":
          va = `${a.adresse ?? ""} ${a.adresse_rue ?? ""}`;
          vb = `${b.adresse ?? ""} ${b.adresse_rue ?? ""}`;
          break;
        case "ville":
          va = a.ville ?? "";
          vb = b.ville ?? "";
          break;
        case "operation":
          va = a.nature ?? "";
          vb = b.nature ?? "";
          break;
        case "corps":
          va = a.corps_etat ?? "";
          vb = b.corps_etat ?? "";
          break;
        case "budget":
          va = a.montant ?? 0;
          vb = b.montant ?? 0;
          break;
        default:
          va = a.avancement;
          vb = b.avancement;
      }
      const cmp =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "fr");
      return cmp * tri.dir;
    });
  }, [lignes, avancement, tri]);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-sm font-bold leading-tight">{titre}</h2>
        {sousTitre && <p className="text-[11px] text-muted-foreground">{sousTitre}</p>}
      </div>

      {/* Filtre d'avancement — Sans devis / Attente de devis / Devis reçus / Toutes */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          Avancement
        </label>
        {AVANCEMENT_DEVIS_OPTIONS.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => setAvancement(o)}
            className={
              avancement === o
                ? "rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                : "rounded-md px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted"
            }
          >
            {o === "toutes" ? "Toutes" : AVANCEMENT_DEVIS_LABELS[o]}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {modeSelection ? (
            <>
              <span className="text-[10px] text-muted-foreground">
                {selectionIds.length} opération(s) sélectionnée(s)
              </span>
              <Button
                size="sm"
                className="h-7 text-[10px]"
                disabled={lignesSelection.length === 0}
                onClick={() => setMailGroupeOuvert(true)}
              >
                <ChevronRight className="size-3" /> Continuer
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[10px]"
                onClick={quitterModeSelection}
              >
                <X className="size-3" /> Annuler
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                className="h-7 text-[10px]"
                disabled={lignesSansDevis.length === 0}
                onClick={() => {
                  setSelectionIds(lignesSansDevis.map((l) => l.key));
                  setMailGroupeOuvert(true);
                }}
                title="Toutes les opérations sans devis, regroupées par lot de travaux : un mail par lot aux entreprises habituelles"
              >
                <Send className="size-3" /> Demander les devis par lot ({lignesSansDevis.length})
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[10px]"
                onClick={() => setModeSelection(true)}
                title="Choisir les opérations une par une"
              >
                <CheckSquare className="size-3" /> Choisir les opérations
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tableau */}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[820px] text-[11px]">
          <thead>
            <tr className="border-b bg-muted/50 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
              {modeSelection && (
                <th className="w-8 px-2 py-1.5">
                  <input
                    type="checkbox"
                    checked={
                      visibles.length > 0 && visibles.every((l) => selectionIds.includes(l.key))
                    }
                    onChange={() =>
                      setSelectionIds((prev) =>
                        visibles.every((l) => selectionIds.includes(l.key))
                          ? prev.filter((k) => !visibles.some((l) => l.key === k))
                          : [...new Set([...prev, ...visibles.map((l) => l.key)])],
                      )
                    }
                    className="size-3.5 accent-primary"
                    title="Sélectionner toutes les lignes affichées"
                  />
                </th>
              )}
              <TriEnTete cle="lb" label="LB" tri={tri} onTri={basculerTri} />
              <TriEnTete cle="tranche" label="TR" tri={tri} onTri={basculerTri} />
              <TriEnTete cle="adresse" label="Adresse" tri={tri} onTri={basculerTri} />
              <TriEnTete cle="ville" label="Ville" tri={tri} onTri={basculerTri} />
              <TriEnTete cle="operation" label="Opération" tri={tri} onTri={basculerTri} />
              <TriEnTete
                cle="corps"
                label="Catégorie · Corps d'état"
                tri={tri}
                onTri={basculerTri}
              />
              <TriEnTete cle="budget" label="Budget prévu" tri={tri} onTri={basculerTri} />
              <TriEnTete cle="avancement" label="Avancement devis" tri={tri} onTri={basculerTri} />
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 ? (
              <tr>
                <td className="px-2 py-3 text-muted-foreground" colSpan={9}>
                  Aucune opération pour cet avancement de devis.
                </td>
              </tr>
            ) : (
              visibles.map((l) => (
                <tr
                  key={l.key}
                  className="cursor-pointer border-b border-dashed hover:bg-muted/40"
                  onClick={() => onOpen(l)}
                  title="Ouvrir la fiche opération (demande de devis)"
                >
                  {modeSelection && (
                    <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectionIds.includes(l.key)}
                        onChange={() => basculerSelection(l.key)}
                        className="size-3.5 accent-primary"
                        title="Sélectionner pour l'envoi groupé"
                      />
                    </td>
                  )}
                  <td className="px-2 py-1.5">
                    <span className="font-semibold">{l.ligne_budget || "—"}</span>
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="block font-bold">{l.tranche}</span>
                    <EtiquetteTranche
                      etiquette={
                        etiquettesParTranche?.[l.tranche] ??
                        (etiquettesParTranche ? null : undefined)
                      }
                      className="mt-0.5"
                    />
                  </td>
                  <td className="max-w-[200px] px-2 py-1.5">
                    <span
                      className="flex items-center gap-1"
                      title={
                        l.adresse_ambigu
                          ? `${l.adresse_rue ?? l.adresse ?? ""}\n⚠ ${l.adresse_ambigu}`
                          : (l.adresse_rue ?? l.adresse ?? "")
                      }
                    >
                      <span className="block truncate text-[10px]">
                        {l.adresse_rue ?? l.adresse ?? "—"}
                      </span>
                      {l.adresse_ambigu ? (
                        <AlertTriangle className="size-3 shrink-0 text-amber-500" />
                      ) : null}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="block text-[10px] font-semibold">{l.ville ?? "—"}</span>
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="line-clamp-1 block max-w-[200px] text-[10px]">
                      {l.nature ?? "—"}
                    </span>
                  </td>
                  <td className="max-w-[200px] px-2 py-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Badge variant="outline">{secteurDe({ corps_etat: l.corps_etat })}</Badge>
                      <span className="line-clamp-1 block text-[10px]">{l.corps_etat ?? "—"}</span>
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    {l.montant != null && l.montant > 0 ? (
                      <span className="font-semibold">{money0(l.montant)}</span>
                    ) : (
                      <span className="text-muted-foreground">Hors programme</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <Badge className={AVANCEMENT_BADGE[l.avancement]}>
                        {AVANCEMENT_DEVIS_LABELS[l.avancement]}
                      </Badge>
                      {l.avancement !== "sans_devis" && (
                        <>
                          <span className="text-[9px] text-muted-foreground">
                            {l.nb_demandes} demande(s) · {l.nb_devis_recus} reçu(s)
                          </span>
                          {l.entreprises && l.entreprises.length > 0 && (
                            <span className="block text-[9px] font-semibold text-slate-500">
                              {l.entreprises.join(", ")}
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-muted-foreground">
        {visibles.length} ligne(s) affichée(s) sur {lignes.length} — cliquez pour ouvrir la fiche et
        faire les demandes de devis. L&apos;avancement est dérivé des demandes réelles (psp_devis),
        aucun état inventé.
      </p>

      {/* V8.16o/p — envoi groupé (mailto unique, enregistrement des demandes) */}
      <DevisGroupesParLotDialog
        lignes={lignesSelection}
        ouvert={mailGroupeOuvert}
        onFermer={() => {
          setMailGroupeOuvert(false);
          quitterModeSelection();
        }}
        onEnvoye={onEnvoye}
      />
    </div>
  );
}
