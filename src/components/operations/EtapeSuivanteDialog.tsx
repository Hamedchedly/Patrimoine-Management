import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, ChevronRight, Copy, Plus } from "lucide-react";
import { toast } from "sonner";

import PspDemandeDevisWorkflow from "@/components/preparation-psp/PspDemandeDevisWorkflow";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePreparationTravaux } from "@/components/operations/AvantTravaux";
import { money0 } from "@/lib/formats";
import { ficheCommandeIsis } from "@/lib/kanban/etapes";
import { creerCommandePassee } from "@/lib/kanban/functions";
import type { LigneOperation } from "@/lib/kanban/lignes";
import { COLONNES_KANBAN, colonneKanbanSansForcage } from "@/lib/kanban/view";
import { POINTS_SYSTEMATIQUES, estClos, libellePoint } from "@/lib/psp/chantier";
import {
  ETAT_PILOTAGE_LABELS,
  updatePspDevis,
  updatePspLigneEtatPilotage,
} from "@/lib/psp/prep.supabase.functions";
import { villeDepuisAdresse } from "@/lib/psp/suivi.view";

const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Radix interdit la valeur vide : « automatique » a sa propre valeur. */
const ETAT_AUTO = "auto";

type CandidatDevis = { id: string; entreprise: string };

/** Assistant « étape suivante » — enregistre l'action qui fait avancer la carte. */
export default function EtapeSuivanteDialog({
  ligne,
  exercice,
  onClose,
  surOuvrirFiche,
  surChangement,
}: {
  ligne: Extract<LigneOperation, { kind: "op" }>;
  exercice: number;
  onClose: () => void;
  surOuvrirFiche: () => void;
  surChangement: () => Promise<void>;
}) {
  const carte = ligne.carte;
  const op = carte.op;
  const { data: preparation } = usePreparationTravaux();
  const pointsOuverts = preparation?.disponible
    ? POINTS_SYSTEMATIQUES.filter((cle) => {
        const p = preparation.points.find(
          (x) => x.psp_ligne_id === carte.psp_ligne_id && x.cle === cle,
        );
        return !p || !estClos(p);
      })
    : [];
  const colonneLabel =
    COLONNES_KANBAN.find((c) => c.code === carte.colonne)?.label ?? carte.colonne;
  // V8.26 — colonne réelle déduite des données (sans le forçage) — pour l'alerte de conflit.
  const colonneNaturelle = colonneKanbanSansForcage(op, carte.commandePassee);
  const colonneNaturelleLabel =
    COLONNES_KANBAN.find((c) => c.code === colonneNaturelle)?.label ?? colonneNaturelle;
  const majDevis = useServerFn(updatePspDevis);
  const creerCp = useServerFn(creerCommandePassee);
  const forcer = useServerFn(updatePspLigneEtatPilotage);
  const [busy, setBusy] = useState(false);

  const demandes: CandidatDevis[] = op.consultation.entreprises.flatMap((e) =>
    e.devis
      .filter((d) => d.statut === "a_demander" || d.statut === "demande_envoyee")
      .map((d) => ({ id: d.id, entreprise: e.entreprise })),
  );
  const recus: CandidatDevis[] = op.consultation.entreprises.flatMap((e) =>
    e.devis
      .filter((d) => d.statut === "recu" || d.statut === "a_analyser")
      .map((d) => ({ id: d.id, entreprise: e.entreprise })),
  );
  // V8.24 — source de la demande de devis : réutilise le workflow de /suivi
  // (suggestions d'entreprises, recherche libre, modèles de mail, multi-envoi).
  const operationDevis = useMemo(
    () => ({
      id: carte.psp_ligne_id,
      tranche: carte.tranche,
      nature_travaux: carte.nature,
      corps_etat: carte.corps_etat,
      adresse: op.programmation.adresse ?? carte.adresse,
      ville: villeDepuisAdresse(op.programmation.adresse ?? ""),
      lots: (op.programmation.perimetre ?? [])
        .filter((x) => x.niveau === "lot")
        .map((x) => ({ lot_id: x.lot_id, niveau: x.niveau })),
    }),
    [carte, op],
  );
  const [choixRecu, setChoixRecu] = useState(demandes[0]?.id ?? "");
  const [montantRecu, setMontantRecu] = useState("");
  const [dateRecu, setDateRecu] = useState(aujourdhui());
  const [choixRetenu, setChoixRetenu] = useState(recus[0]?.id ?? "");
  const [cpEntreprise, setCpEntreprise] = useState(
    carte.devisRetenu?.entreprise ?? recus[0]?.entreprise ?? "",
  );
  const [cpNumero, setCpNumero] = useState("");
  const [cpDate, setCpDate] = useState(aujourdhui());
  const [pilotage, setPilotage] = useState<string>(op.identite.etat_pilotage ?? ETAT_AUTO);
  const [ouvrant, setOuvrant] = useState(false);

  const terminer = async (action: () => Promise<void>, ok: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(ok);
      await surChangement();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Échec de l'action.");
    } finally {
      setBusy(false);
    }
  };

  const actionRecu = () =>
    terminer(async () => {
      const m = montantRecu.trim() === "" ? null : Number(montantRecu);
      await majDevis({
        data: {
          id: choixRecu,
          statut: "recu",
          montant: m != null && Number.isFinite(m) ? m : null,
          dateDevis: dateRecu,
        },
      });
    }, "Devis marqué reçu.");

  const actionRetenir = () =>
    terminer(async () => {
      await majDevis({ data: { id: choixRetenu, statut: "retenu" } });
    }, "Devis retenu.");

  const actionCommandePassee = () =>
    terminer(async () => {
      await creerCp({
        data: {
          exercice,
          psp_ligne_id: carte.psp_ligne_id,
          tranche_code: carte.tranche,
          adresse: carte.adresse,
          libelle: carte.nature,
          montant_prevu: carte.devisRetenu?.montant ?? carte.montant,
          entreprise: cpEntreprise.trim(),
          numero_commande: cpNumero.trim() || null,
          date_commande: cpDate,
        },
      });
    }, "Commande passée enregistrée — à confirmer à l'import.");

  const actionForcer = () =>
    terminer(
      async () => {
        await forcer({
          data: { id: carte.psp_ligne_id, etatPilotage: pilotage === ETAT_AUTO ? null : pilotage },
        });
      },
      pilotage !== ETAT_AUTO
        ? `État fixé : ${ETAT_PILOTAGE_LABELS[pilotage] ?? pilotage}.`
        : "L'état est de nouveau automatique.",
    );

  // V8.26 — résolution d'un conflit : retirer le forçage → l'opération suit les données réelles.
  const actionSuivreImport = () =>
    terminer(async () => {
      await forcer({ data: { id: carte.psp_ligne_id, etatPilotage: null } });
    }, "L'opération suit de nouveau l'import.");

  const ouvrirFiche = () => {
    if (ouvrant) return;
    setOuvrant(true);
    onClose();
    surOuvrirFiche();
  };

  const forceLibelle = op.identite.etat_pilotage
    ? (ETAT_PILOTAGE_LABELS[op.identite.etat_pilotage] ?? op.identite.etat_pilotage)
    : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,720px)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm">
            Étape suivante, tranche {carte.tranche}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {[carte.adresse, carte.nature].filter(Boolean).join(" — ") || "—"} ·{" "}
            {money0(carte.montant)} · état :{" "}
            <span className="font-semibold text-foreground">{colonneLabel}</span>
            {forceLibelle ? ` (fixé à la main)` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {carte.conflit_pilotage ? (
            <section className="space-y-1.5 rounded-md border border-warning/40 bg-warning/15 p-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-warning-text">
                <AlertTriangle className="size-3.5" /> L'état fixé à la main ne correspond plus à
                l'import
              </h3>
              <p className="text-xs text-warning-text">
                L'état fixé à la main « {forceLibelle ?? "—"} » ne correspond plus aux données
                réelles : l'import indique « {colonneNaturelleLabel} ». Choisissez la suite :
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => void actionSuivreImport()}
                  disabled={busy}
                  title="Retire le forçage : l'opération suit la colonne réelle issue de l'import"
                >
                  <CheckCircle2 className="size-3.5" /> Suivre l'import ({colonneNaturelleLabel})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={onClose}
                  disabled={busy}
                >
                  Garder mon état
                </Button>
              </div>
            </section>
          ) : null}

          {carte.colonne === "sans_devis" ? (
            <section className="space-y-1.5 rounded-md border border-info/40 p-3">
              <h3 className="text-xs font-semibold text-info-text">Demander des devis</h3>
              <p className="text-xs text-muted-foreground">
                Choisissez les entreprises, puis envoyez le mail. La demande est enregistrée et
                l'opération passe dans « Devis ».
              </p>
              <PspDemandeDevisWorkflow
                operation={operationDevis}
                figee={false}
                onEnvoye={surChangement}
              />
            </section>
          ) : null}

          {carte.colonne === "demande_devis" ? (
            <section className="space-y-1.5 rounded-md border p-3">
              <h3 className="text-xs font-semibold text-foreground">Saisir le devis reçu</h3>
              {demandes.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Aucune demande en attente à marquer — ouvrez la fiche pour ajouter une demande.
                </p>
              ) : (
                <>
                  <Select value={choixRecu} onValueChange={setChoixRecu}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Entreprise" />
                    </SelectTrigger>
                    <SelectContent>
                      {demandes.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.entreprise}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={0}
                      value={montantRecu}
                      onChange={(e) => setMontantRecu(e.target.value)}
                      placeholder="Montant du devis (€)"
                    />
                    <Input
                      type="date"
                      value={dateRecu}
                      onChange={(e) => setDateRecu(e.target.value)}
                    />
                  </div>
                  <Button size="sm" onClick={() => void actionRecu()} disabled={!choixRecu || busy}>
                    Marquer le devis reçu
                  </Button>
                </>
              )}
            </section>
          ) : null}

          {carte.colonne === "devis_recus" ? (
            <section className="space-y-1.5 rounded-md border p-3">
              <h3 className="text-xs font-semibold text-foreground">Retenir un devis</h3>
              {recus.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Aucun devis reçu marqué — ouvrez la fiche pour saisir le devis reçu.
                </p>
              ) : (
                <>
                  <Select value={choixRetenu} onValueChange={setChoixRetenu}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Entreprise" />
                    </SelectTrigger>
                    <SelectContent>
                      {recus.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.entreprise}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void actionRetenir()}
                    disabled={!choixRetenu || busy}
                  >
                    Retenir ce devis
                  </Button>
                </>
              )}
            </section>
          ) : null}

          {carte.colonne === "commande_a_passer" || carte.colonne === "devis_recus" ? (
            <section className="space-y-1.5 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-foreground">Commande passée sur ISIS</h3>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(ficheCommandeIsis(ligne))
                      .then(() => toast.success("Informations copiées."))
                      .catch(() => toast.error("Copie impossible depuis ce navigateur."))
                  }
                >
                  <Copy className="size-3.5" /> Copier les informations
                </Button>
              </div>
              {pointsOuverts.length > 0 ? (
                <p className="flex items-start gap-1.5 text-xs text-warning-text">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    Pas encore réglé :{" "}
                    {pointsOuverts.map((c) => libellePoint(c).toLowerCase()).join(", ")}. Vous
                    pouvez quand même enregistrer la commande.
                  </span>
                </p>
              ) : null}
              <Input
                value={cpEntreprise}
                onChange={(e) => setCpEntreprise(e.target.value)}
                placeholder="Entreprise retenue *"
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={cpNumero}
                  onChange={(e) => setCpNumero(e.target.value)}
                  placeholder="N° de commande ISIS (si connu)"
                />
                <Input type="date" value={cpDate} onChange={(e) => setCpDate(e.target.value)} />
              </div>
              <Button
                size="sm"
                onClick={() => void actionCommandePassee()}
                disabled={!cpEntreprise.trim() || busy}
              >
                <Plus className="size-3.5" /> Enregistrer la commande passée
              </Button>
            </section>
          ) : null}

          {carte.colonne === "commande_passee" ||
          carte.colonne === "travaux_en_cours" ||
          carte.colonne === "fin_des_travaux" ? (
            <section className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              La suite vient de l'import du suivi annuel : la commande et l'avancement des travaux
              se mettent à jour tout seuls. La fiche complète donne le détail.
            </section>
          ) : null}

          <section className="space-y-1.5 rounded-md border border-info/40 bg-info/10 p-3">
            <h3 className="text-xs font-semibold text-info-text">Changer l'état à la main</h3>
            <Select value={pilotage} onValueChange={setPilotage}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Aucun (état automatique)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ETAT_AUTO}>Automatique (recommandé)</SelectItem>
                {Object.entries(ETAT_PILOTAGE_LABELS).map(([k, l]) => (
                  <SelectItem key={k} value={k}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => void actionForcer()} disabled={busy}>
              Appliquer cet état
            </Button>
          </section>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
              Fermer
            </Button>
            <Button variant="outline" size="sm" onClick={ouvrirFiche} disabled={ouvrant}>
              Ouvrir la fiche complète <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
