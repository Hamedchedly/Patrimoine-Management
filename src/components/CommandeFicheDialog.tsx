import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ficheFournisseur, ficheTranche } from "@/components/fiches/fiches";
import LienFiche from "@/components/fiches/LienFiche";
import { cn } from "@/lib/utils";
import { EtatChargement } from "@/components/commun/Etats";
import { PANNEAU_LATERAL } from "@/components/commun/panneau";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Euro,
  History,
  Save,
  User,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { libelleEntreprise } from "@/lib/fournisseurs";
import { money2 } from "@/lib/formats";
import { getFournisseursPourCommandes } from "@/lib/fournisseurs/functions";
import {
  construireCleMetierCommande,
  detecterIncoherenceNature,
  detecterPmr,
  extraireChargePsp,
  extraireWNotes,
  formatDateCommandeFr,
  patrimoineAmbigue,
  type TypeDecisionPsp,
} from "@/lib/psp/validation";
import { secteurDe } from "@/lib/travaux";
import {
  getPspEnrichissementCommandes,
  type CommandeTravauxEnrichie,
} from "@/lib/travaux/dashboard.functions";

/** Confiance (ratio → %) et statut du lien — affichage uniquement. */
const confianceLabel = (v: number | null | undefined): string =>
  typeof v === "number" ? `${Math.round(v * 100)}%` : "—";
const statutTxt = (v: string | null | undefined): string =>
  v === "valide" ? "valide" : v === "a_confirmer" ? "à confirmer" : (v ?? "—");

/** Fournisseur référencé (référentiel — source jamais modifiée). */
export type FicheFournisseurInfo = { id: string; nom: string; identifiants: string[] };

/** Décision humaine Historique CMD (nature / corps d'état) — couche psp_decisions. */
export type DecideState = {
  type: TypeDecisionPsp;
  cleMetier: string;
  titre: string;
  options: { label: string; value: string }[];
};

function InfoLigne({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border pb-1.5">
      <span className="shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="break-words text-right text-xs font-semibold text-foreground">
        {value ?? "—"}
      </span>
    </div>
  );
}
/** Enrichissement Historique CMD — mêmes sections et règles que la fiche du Dashboard. */
function FicheHistoriqueCmd({
  commande,
  appliedNature,
  appliedCorps,
  fournisseur,
  onDecider,
  readOnly = false,
}: {
  commande: CommandeTravauxEnrichie;
  appliedNature: string | null;
  appliedCorps: string | null;
  fournisseur: FicheFournisseurInfo | null;
  onDecider?: ((s: DecideState) => void) | undefined;
  readOnly?: boolean | undefined;
}) {
  const incoNat = detecterIncoherenceNature(commande.nature_analytique, commande.nature_historique);
  const hasHistorique = !!(
    commande.nature_historique ||
    commande.psp_date_commande ||
    commande.psp_corps_etat_libelle ||
    commande.psp_numero_commande_interne ||
    commande.psp_patrimoine ||
    commande.psp_fournisseur
  );
  const wnotes = extraireWNotes(commande.psp_donnees_brutes);
  const chargeHist =
    commande.psp_charge_operation ?? extraireChargePsp(commande.psp_donnees_brutes);
  const ambigu = patrimoineAmbigue(commande.psp_donnees_brutes);
  const pmr = detecterPmr(commande.psp_corps_etat_libelle ?? "");
  const comc =
    String(
      (commande.psp_donnees_brutes as Record<string, unknown> | null)?.["numero_commande"] ?? "",
    ) || null;

  return (
    <div className="space-y-6 bg-card px-5 pb-5 sm:px-6">
      {hasHistorique && (
        <section>
          <h3 className="mb-4 flex items-center gap-2 text-xs font-semibold text-info-text">
            <History className="size-4" /> Historique des commandes
          </h3>
          <div className="grid grid-cols-1 gap-y-2 text-xs md:grid-cols-2 md:gap-x-8">
            <InfoLigne
              label="Date commande"
              value={formatDateCommandeFr(commande.psp_date_commande)}
            />
            <InfoLigne label="N° interne" value={commande.psp_numero_commande_interne} />
            <InfoLigne label="N° de commande" value={comc} />
            <InfoLigne label="Nature dans l'historique" value={commande.psp_corps_etat_libelle} />
            <InfoLigne label="Budget dans l'historique" value={commande.nature_historique} />
            <InfoLigne label="Corps d'état dans le suivi" value={commande.corps_etat} />
            <InfoLigne
              label="Patrimoine"
              value={
                ambigu ? (
                  <span>
                    <span>{commande.psp_patrimoine ?? "—"}</span>{" "}
                    <span className="ml-1 text-xs font-semibold text-warning-text">À vérifier</span>
                  </span>
                ) : (
                  (commande.psp_patrimoine ?? "—")
                )
              }
            />
            <InfoLigne label="Chargé d'opération" value={chargeHist} />
            <InfoLigne
              label="Fournisseur"
              value={
                fournisseur ? (
                  <LienFiche
                    fiche={{ type: "fournisseur", id: fournisseur.id }}
                    className="text-primary hover:underline"
                  >
                    {fournisseur.nom}
                  </LienFiche>
                ) : (
                  "—"
                )
              }
            />
            <InfoLigne label="N° fournisseur d'origine" value={commande.psp_fournisseur} />
            <InfoLigne label="Budget" value={money2(commande.psp_montant_budget)} />
            <InfoLigne label="Engagé" value={money2(commande.psp_montant_engage)} />
            <InfoLigne label="Payé" value={money2(commande.psp_montant_paye)} />
          </div>
          {wnotes ? (
            <p className="mt-3 whitespace-pre-wrap rounded-lg border border-info/40 bg-info/10 p-3 text-xs text-foreground">
              <span className="text-xs font-semibold text-info-text">Travaux — </span>
              {wnotes}
            </p>
          ) : null}
          {pmr ? (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-warning/15 px-3 py-1 text-xs font-semibold text-warning-text">
              Travaux PMR, hors programmation
            </p>
          ) : null}
        </section>
      )}

      {commande.lien_statut || commande.analyse_statut || commande.categorie_budget ? (
        <section>
          <h3 className="mb-4 flex items-center gap-2 text-xs font-semibold text-success">
            <CheckCircle2 className="size-4" /> Lien avec l'historique
          </h3>
          <div className="grid grid-cols-1 gap-y-2 text-xs md:grid-cols-3 md:gap-x-8">
            <InfoLigne label="Statut du lien" value={commande.lien_statut} />
            <InfoLigne label="Méthode" value={commande.lien_methode} />
            <InfoLigne label="Confiance" value={confianceLabel(commande.lien_confiance)} />
          </div>
          {commande.analyse_statut || commande.categorie_budget ? (
            <p className="mt-3 rounded-lg border border-success/30 bg-success/10 p-3 text-xs text-muted-foreground">
              <span className="font-semibold">Analyse :</span> {commande.analyse_statut ?? "—"}
              {commande.type_intervention ? ` · Type : ${commande.type_intervention}` : ""}
              {commande.cause_probable ? ` · Cause : ${commande.cause_probable}` : ""}
              {commande.categorie_budget
                ? ` · Catégorie budgétaire : ${commande.categorie_budget} (${statutTxt(
                    commande.categorie_budget_statut,
                  )})`
                : ""}
            </p>
          ) : null}
        </section>
      ) : null}

      {incoNat && (
        <section className="rounded-lg border border-warning/40 bg-warning/10 p-4">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-warning-text">
            <AlertTriangle className="size-4" /> Incohérence de nature
          </h3>
          <div className="space-y-1 text-xs">
            <p>
              <span className="text-muted-foreground">Suivi annuel :</span>{" "}
              <span className="font-semibold text-foreground">{commande.nature_analytique}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Historique :</span>{" "}
              <span className="font-semibold text-foreground">{commande.nature_historique}</span>
            </p>
          </div>
          {appliedNature ? (
            <p className="mt-2 text-xs font-semibold text-success">
              Décision appliquée : {appliedNature}
            </p>
          ) : null}
          {!readOnly && onDecider && !appliedNature ? (
            <Button
              size="sm"
              className="mt-3"
              onClick={() =>
                onDecider({
                  type: "nature",
                  cleMetier: construireCleMetierCommande(commande.numero_commande, "nature"),
                  titre: "Incohérence de nature",
                  options: [
                    {
                      label: `Conserver le suivi annuel : ${commande.nature_analytique}`,
                      value: commande.nature_analytique ?? "",
                    },
                    {
                      label: `Conserver l'Historique : ${commande.nature_historique}`,
                      value: commande.nature_historique ?? "",
                    },
                  ],
                })
              }
            >
              Décider
            </Button>
          ) : null}
        </section>
      )}
    </div>
  );
}

/**
 * Fiche COMMANDE — UN SEUL composant partagé entre le Dashboard Travaux et la Fiche
 * Fournisseur (même design, mêmes sections, même footer, même scroll interne).
 * - Dashboard : passe la commande déjà chargée + logique d'édition / décisions PSP.
 * - Fournisseur : passe `commandeId` (le composant charge l'enrichissement en lecture)
 *   + `readOnly` (aucune écriture : pas d'édition ni de « Décider »).
 */
export default function CommandeFicheDialog({
  open,
  commande: commandeProp,
  commandeId,
  numero,
  onClose,
  readOnly = false,
  isEditing = false,
  editForm,
  onEditField,
  onStartEdit,
  onSave,
  onCancelEdit,
  onOpenHistorique,
  appliedNature = null,
  appliedCorps = null,
  onDecider,
  fournisseur: fournisseurProp,
}: {
  open: boolean;
  /** Fiche déjà chargée (Dashboard) OU fallback d'affichage — optionnel si `commandeId` est fourni. */
  commande?: CommandeTravauxEnrichie | null;
  commandeId?: string | null;
  /** Numéro affiché pendant la lecture. */
  numero?: string | undefined;
  onClose: () => void;
  readOnly?: boolean;
  isEditing?: boolean;
  editForm?: Partial<CommandeTravauxEnrichie> | null;
  onEditField?: (patch: Partial<CommandeTravauxEnrichie>) => void;
  onStartEdit?: () => void;
  onSave?: () => void;
  onCancelEdit?: () => void;
  onOpenHistorique?: () => void;
  appliedNature?: string | null;
  appliedCorps?: string | null;
  onDecider?: (s: DecideState) => void;
  fournisseur?: FicheFournisseurInfo | null;
}) {
  // Enrichissement par identifiant (voie Fournisseur) — mêmes server functions que le
  // Dashboard, lecture seule. Si `commande` est fourni (Dashboard), aucun appel.
  const fetchEnrich = useServerFn(getPspEnrichissementCommandes);
  const fetchFournisseurs = useServerFn(getFournisseursPourCommandes);
  const { data: enrData, isLoading } = useQuery({
    queryKey: ["commande-fiche-enrich", commandeId],
    queryFn: () =>
      commandeId ? fetchEnrich({ data: { commandeIds: [commandeId] } }) : Promise.resolve([]),
    enabled: open && !!commandeId,
  });
  const enrichie = (enrData?.[0] as CommandeTravauxEnrichie | undefined) ?? null;
  const commande = enrichie ?? commandeProp;
  const enLecture = isLoading && !commande;

  const { data: fournisseursData } = useQuery({
    queryKey: ["commande-fiche-fournisseur", commandeId],
    queryFn: () => fetchFournisseurs({ data: { commandeIds: commandeId ? [commandeId] : [] } }),
    enabled: open && !!commandeId,
  });
  const fournisseur =
    fournisseurProp ??
    (commandeId
      ? ((fournisseursData as Record<string, FicheFournisseurInfo> | null)?.[commandeId] ?? null)
      : null);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(PANNEAU_LATERAL, "max-w-3xl")}>
        <div className="border-b bg-muted/40 p-5 sm:p-6">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl">
              Commande {commande?.numero_commande ?? numero}
            </DialogTitle>
            <DialogDescription className="sr-only">Détail de la commande</DialogDescription>
          </DialogHeader>
          {enLecture ? <EtatChargement libelle="Chargement de la commande…" /> : null}
          <div className={cn(enLecture && "hidden")}>
            <div className="mb-5">
              <p className="text-xs font-semibold text-muted-foreground mb-2">Descriptif</p>
              {isEditing ? (
                <Textarea
                  value={editForm?.descriptif || ""}
                  onChange={(e) => onEditField?.({ descriptif: e.target.value })}
                  className="min-h-[60px] bg-card text-sm"
                />
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                  {commande?.descriptif || "Aucun descriptif renseigné."}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="grid min-w-full flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Budget</p>
                  {isEditing ? (
                    <select
                      value={editForm?.secteur || ""}
                      onChange={(e) => onEditField?.({ secteur: e.target.value })}
                      className="bg-card border-border text-xs font-semibold w-full rounded p-1 outline-none"
                    >
                      <option value="GT">GT</option>
                      <option value="GE">GE</option>
                      <option value="CP">CP</option>
                    </select>
                  ) : (
                    <p className="text-sm font-semibold">
                      {/* L'export porte aussi des natures hors GT, GE et CP (honoraires…). */}
                      {commande
                        ? (!commande.id && commande.nature_analytique) || secteurDe(commande)
                        : "—"}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Tranche</p>
                  <p className="text-sm font-semibold text-primary">
                    <LienFiche
                      fiche={ficheTranche(commande?.tranche_code)}
                      className="hover:underline"
                    >
                      {commande?.tranche_code || "—"}
                    </LienFiche>
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Lot</p>
                  {isEditing ? (
                    <Input
                      value={editForm?.lot_code || ""}
                      onChange={(e) => onEditField?.({ lot_code: e.target.value })}
                      className="bg-card border-border text-xs font-semibold h-7 rounded-lg"
                    />
                  ) : (
                    (() => {
                      // V8.17 — lot_code du suivi, sinon lot résolu (Historique CMD puis ER de la
                      // ligne suivi) en lecture seule ; multi-lots → liste condensée.
                      const lotAffiche = commande?.lot_code || commande?.lot_code_resolu || null;
                      const codesMulti =
                        commande?.lots_resolus?.statut === "multi_lots"
                          ? (commande.lots_resolus.codes ?? [])
                          : null;
                      if (lotAffiche) {
                        return (
                          <p className="text-sm font-semibold text-primary">
                            <LienFiche
                              fiche={{ type: "lot", code: lotAffiche }}
                              className="hover:underline flex items-center gap-1"
                            >
                              {lotAffiche} <ChevronRight className="size-3" />
                            </LienFiche>
                          </p>
                        );
                      }
                      if (codesMulti && codesMulti.length > 0) {
                        return (
                          <p
                            className="text-xs font-semibold text-primary leading-snug"
                            title={`${codesMulti.length} lots concernés`}
                          >
                            {codesMulti.slice(0, 3).join(" · ")}
                            {codesMulti.length > 3 ? ` (+${codesMulti.length - 3})` : ""}
                          </p>
                        );
                      }
                      return <p className="text-sm text-muted-foreground">Non rattaché</p>;
                    })()
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">État</p>
                  {isEditing ? (
                    <Input
                      value={editForm?.etat_travaux || ""}
                      onChange={(e) => onEditField?.({ etat_travaux: e.target.value })}
                      className="bg-card border-border text-xs font-semibold h-7 rounded-lg"
                    />
                  ) : (
                    <p className="text-sm font-semibold ">
                      {commande?.etat_travaux || commande?.etat_commande || "—"}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Programmation</p>
                  <p className="text-sm font-semibold">
                    {commande?.ligne_budget
                      ? "Programmée"
                      : commande?.id
                        ? "Hors budget"
                        : "Hors suivi annuel"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Année</p>
                  <p className="text-sm font-semibold">{commande?.annee_exercice ?? "—"}</p>
                </div>
              </div>
              {!readOnly ? (
                <div>
                  {!isEditing ? (
                    <div className="flex gap-2">
                      <Button onClick={onStartEdit} variant="outline">
                        <Edit3 className="size-3.5 mr-2" /> Modifier
                      </Button>
                      {onOpenHistorique ? (
                        <Button onClick={onOpenHistorique} variant="ghost">
                          <History className="size-3.5 mr-2" /> Historique
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button onClick={onSave}>
                        <Save className="size-3.5 mr-2" /> Enregistrer
                      </Button>
                      <Button onClick={onCancelEdit} variant="ghost">
                        Annuler
                      </Button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div
          className={cn(
            "custom-scrollbar min-h-0 flex-1 overflow-y-auto",
            enLecture && "invisible",
          )}
        >
          <div className="grid grid-cols-1 gap-8 bg-card p-5 sm:p-6 md:grid-cols-2">
            <div className="space-y-8">
              <section>
                <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-4">
                  <Building2 className="size-4 text-primary" /> Localisation et nature
                </h3>
                <div className="space-y-4">
                  <div className="flex justify-between border-b border-border pb-2">
                    <span className="text-xs font-semibold text-muted-foreground">Adresse</span>
                    {isEditing ? (
                      <Input
                        value={editForm?.adresse || ""}
                        onChange={(e) => onEditField?.({ adresse: e.target.value })}
                        className="text-xs font-semibold h-7 w-48 rounded-lg"
                      />
                    ) : (
                      <span className="text-xs font-semibold text-foreground">
                        {commande?.adresse || "—"}
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between border-b border-border pb-2">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Corps d'état
                    </span>
                    {isEditing ? (
                      <Input
                        value={editForm?.corps_etat || ""}
                        onChange={(e) => onEditField?.({ corps_etat: e.target.value })}
                        className="text-xs font-semibold h-7 w-48 rounded-lg"
                      />
                    ) : (
                      <span className="text-xs font-semibold text-foreground">
                        {commande?.corps_etat || "—"}
                      </span>
                    )}
                  </div>
                </div>
              </section>
              <section>
                <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-4">
                  <User className="size-4 text-primary" /> Intervenants
                </h3>
                <div className="space-y-4">
                  <div className="flex justify-between border-b border-border pb-2">
                    <span className="text-xs font-semibold text-muted-foreground">Entreprise</span>
                    {isEditing ? (
                      <div className="flex gap-2">
                        <Input
                          value={editForm?.fournisseur || ""}
                          onChange={(e) => onEditField?.({ fournisseur: e.target.value })}
                          className="text-xs font-semibold h-7 w-32 rounded-lg"
                        />
                        <Input
                          value={editForm?.numero_fournisseur || ""}
                          onChange={(e) => onEditField?.({ numero_fournisseur: e.target.value })}
                          className="text-xs font-semibold h-7 w-16 rounded-lg"
                        />
                      </div>
                    ) : fournisseur ? (
                      <span className="text-xs font-semibold text-foreground">
                        <LienFiche
                          fiche={{ type: "fournisseur", id: fournisseur.id }}
                          className="text-primary hover:underline"
                        >
                          {libelleEntreprise(fournisseur.nom)}
                        </LienFiche>
                        {fournisseur.identifiants.length ? (
                          <span className="text-muted-foreground">
                            {" "}
                            · {fournisseur.identifiants.join(", ")}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-foreground">
                        <LienFiche
                          fiche={ficheFournisseur(
                            commande?.fournisseur,
                            commande?.numero_fournisseur,
                          )}
                          className="text-primary hover:underline"
                        >
                          {commande?.fournisseur
                            ? `${commande.fournisseur}${commande.numero_fournisseur ? ` (${commande.numero_fournisseur})` : ""}`
                            : commande?.numero_fournisseur
                              ? `N° ${commande.numero_fournisseur}`
                              : "—"}
                        </LienFiche>
                      </span>
                    )}
                  </div>
                </div>
              </section>
            </div>

            <div className="space-y-8">
              <section>
                <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-4">
                  <Euro className="size-4 text-primary" /> Finance
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-muted/40 p-4 rounded-lg">
                    <p className="text-xs font-semibold text-muted-foreground">Budget</p>
                    <p className="text-lg font-semibold text-foreground">
                      {money2(commande?.budget)}
                    </p>
                  </div>
                  <div className="bg-muted/40 p-4 rounded-lg">
                    <p className="text-xs font-semibold text-muted-foreground">Écart</p>
                    <p className="text-lg font-semibold">{money2(commande?.ecart)}</p>
                  </div>
                  <div className="bg-muted/40 p-4 rounded-lg">
                    <p className="text-xs font-semibold text-muted-foreground">Engagé</p>
                    {isEditing ? (
                      <Input
                        type="number"
                        value={editForm?.engage || 0}
                        onChange={(e) => onEditField?.({ engage: Number(e.target.value) })}
                        className="text-xs font-semibold h-7 rounded-lg"
                      />
                    ) : (
                      <p className="text-lg font-semibold text-primary">
                        {money2(commande?.engage)}
                      </p>
                    )}
                  </div>
                  <div className="bg-muted/40 p-4 rounded-lg">
                    <p className="text-xs font-semibold text-muted-foreground">Payé</p>
                    {isEditing ? (
                      <Input
                        type="number"
                        value={editForm?.paye || 0}
                        onChange={(e) => onEditField?.({ paye: Number(e.target.value) })}
                        className="text-xs font-semibold h-7 rounded-lg"
                      />
                    ) : (
                      <p className="text-lg font-semibold">{money2(commande?.paye)}</p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
          {commande ? (
            <FicheHistoriqueCmd
              commande={commande}
              appliedNature={appliedNature}
              appliedCorps={appliedCorps}
              fournisseur={fournisseur}
              onDecider={onDecider}
              readOnly={readOnly}
            />
          ) : null}
        </div>
        <DialogFooter className="border-t bg-card p-4">
          {readOnly && commande?.id && commande.numero_commande ? (
            <Button asChild variant="ghost">
              <Link
                to="/dashboard-travaux"
                search={{ commande: commande.numero_commande, de: undefined, a: undefined }}
              >
                <Edit3 className="size-3.5" /> Modifier dans Budgets
              </Link>
            </Button>
          ) : null}
          <Button onClick={onClose} variant="outline">
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
