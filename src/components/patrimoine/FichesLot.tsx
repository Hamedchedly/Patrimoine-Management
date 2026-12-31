/** Fiches ouvertes depuis Patrimoine : logement, locataire, travaux d'un lieu. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Calendar, Mail, Phone, User, Wrench } from "lucide-react";

import type { FicheFournisseurInfo } from "@/components/CommandeFicheDialog";
import { PANNEAU_LATERAL } from "@/components/commun/panneau";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  determinerLocataireActuel,
  libelleDateTravail,
  libelleNbCommandesTravaux,
  nomCompletOccupant,
  type LotItem,
  type OccupantActuel,
} from "@/lib/adresses";
import { money2 } from "@/lib/formats";
import { libelleEntreprise } from "@/lib/fournisseurs";
import { getFournisseursPourCommandes } from "@/lib/fournisseurs/functions";
import { getOccupants, getTravaux, type TravauxScope } from "@/lib/isis/functions";
import { extraireWNotes, formatDateCommandeFr } from "@/lib/psp/validation";
import {
  getPspEnrichissementCommandes,
  type CommandeTravauxEnrichie,
} from "@/lib/travaux/dashboard.functions";
import { cn } from "@/lib/utils";

export function typeLotLabel(type: string | null) {
  const labels: Record<string, string> = {
    LOG: "Logement",
    PAR: "Parking",
    BOX: "Box",
    GAR: "Garage",
    COM: "Commerce",
    BUR: "Bureau",
  };
  return labels[type ?? ""] ?? type ?? "—";
}

export function FicheLogement({
  lot,
  onClose,
  onOpenCommande,
  onOpenLocataire,
}: {
  lot: LotItem | null;
  onClose: () => void;
  onOpenCommande: (commandeId: string | null) => void;
  onOpenLocataire: () => void;
}) {
  const fetchOccupants = useServerFn(getOccupants);
  const { data: occupants, error: erreurOccupants } = useQuery({
    queryKey: ["occupants", lot?.code_patrimoine],
    queryFn: () => fetchOccupants({ data: { lotCode: lot!.code_patrimoine } }),
    enabled: !!lot,
  });
  // Locataire actuel : UNIQUE règle de référence (determinerLocataireActuel),
  // source de vérité = table `occupants` (jamais lots.locataire_nom).
  const locataireActuel = useMemo(
    () => determinerLocataireActuel((occupants as OccupantActuel[] | undefined) ?? []),
    [occupants],
  );

  return (
    <Dialog open={!!lot} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(PANNEAU_LATERAL, "max-w-2xl")}>
        {lot && (
          <>
            <div className="border-b bg-muted/40 p-5 sm:p-6">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Building2 className="size-4 text-primary" /> Fiche logement
                </DialogTitle>
                <DialogDescription>
                  Lot {lot.code_patrimoine} · Tranche {lot.tranche_code}
                </DialogDescription>
              </DialogHeader>

              {/* Locataire actuel — nom cliquable vers FicheLocataire (Phase 7A). */}
              <div className="mt-4 rounded-lg border bg-muted/40 p-3">
                <p className="text-xs font-semibold text-muted-foreground">Locataire actuel</p>
                {locataireActuel ? (
                  <>
                    <button
                      type="button"
                      onClick={onOpenLocataire}
                      className="mt-1 flex items-center gap-2 text-left text-sm font-semibold text-primary hover:underline"
                    >
                      <User className="size-4" />
                      {nomCompletOccupant(locataireActuel)}
                    </button>
                    {locataireActuel.date_entree ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Entré le {formatDate(locataireActuel.date_entree)}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {messageOccupants(occupants, erreurOccupants, "Aucun locataire actuel")}
                  </p>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <dl className="grid grid-cols-2 gap-3 p-6 text-sm sm:grid-cols-3">
                <Info label="Adresse" value={lot.adresse} />
                <Info label="Ville" value={`${lot.code_postal ?? ""} ${lot.ville ?? ""}`.trim()} />
                <Info label="Bâtiment" value={lot.batiment} />
                <Info label="Étage / Porte" value={`${lot.etage || "—"} / ${lot.porte || "—"}`} />
                <Info label="Type de lot" value={typeLotLabel(lot.type_lot)} />
                <Info
                  label="Surface"
                  value={lot.surface_utile ? `${lot.surface_utile} m²` : null}
                />
                <Info label="DPE" value={lot.dpe} />
              </dl>
              <Tabs defaultValue="lot">
                <div className="px-6 border-b">
                  <TabsList className="bg-transparent h-auto p-0 gap-6">
                    <TabsTrigger
                      value="lot"
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-0 pb-2 text-sm font-medium"
                    >
                      Travaux sur ce lot
                    </TabsTrigger>
                    <TabsTrigger
                      value="tranche"
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-0 pb-2 text-sm font-medium"
                    >
                      Travaux sur cette tranche
                    </TabsTrigger>
                  </TabsList>
                </div>
                <div className="p-6">
                  <TabsContent value="lot" className="m-0">
                    <TravauxList
                      scope={{
                        niveau: "lot",
                        label: `Lot ${lot.code_patrimoine}`,
                        lotCode: lot.code_patrimoine,
                        trancheCode: lot.tranche_code,
                      }}
                      onOpenCommande={onOpenCommande}
                    />
                  </TabsContent>
                  <TabsContent value="tranche" className="m-0">
                    <TravauxList
                      scope={{
                        niveau: "tranche",
                        label: `Tranche ${lot.tranche_code}`,
                        trancheCode: lot.tranche_code,
                      }}
                      onOpenCommande={onOpenCommande}
                    />
                  </TabsContent>
                </div>
              </Tabs>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Distingue « en cours de lecture » et « lecture impossible » de « vraiment vide ». */
function messageOccupants(occupants: unknown, erreur: unknown, vide: string) {
  if (erreur) return "Impossible de lire les occupants pour le moment.";
  return occupants ? vide : "Chargement…";
}

export function FicheLocataire({ lot, onClose }: { lot: LotItem | null; onClose: () => void }) {
  const fetchOccupants = useServerFn(getOccupants);
  const { data: occupants, error: erreurOccupants } = useQuery({
    queryKey: ["occupants", lot?.code_patrimoine],
    queryFn: () => fetchOccupants({ data: { lotCode: lot!.code_patrimoine } }),
    enabled: !!lot,
  });
  // Même règle que FicheLogement : locataire actuel = date_entree la plus récente
  // (determinerLocataireActuel). Aucun affichage basé sur lots.locataire_nom.
  const locataireActuel = useMemo(
    () => determinerLocataireActuel((occupants as OccupantActuel[] | undefined) ?? []),
    [occupants],
  );

  return (
    <Dialog open={!!lot} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        {lot && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <User className="size-4 text-primary" />
                {locataireActuel
                  ? nomCompletOccupant(locataireActuel)
                  : messageOccupants(occupants, erreurOccupants, "Aucun locataire actuel")}
              </DialogTitle>
              <DialogDescription>
                Lot {lot.code_patrimoine} · Tranche {lot.tranche_code}
              </DialogDescription>
            </DialogHeader>

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Info
                label="Téléphone"
                value={lot.locataire_telephone}
                icon={<Phone className="size-3.5" />}
              />
              <Info
                label="E-mail"
                value={lot.locataire_email}
                icon={<Mail className="size-3.5" />}
              />
              <Info
                label="Date d'entrée"
                value={formatDate(locataireActuel?.date_entree ?? lot.date_entree)}
              />
              <Info label="Type de lot" value={typeLotLabel(lot.type_lot)} />
              <Info label="Adresse" value={`${lot.adresse ?? "—"}`} />
              <Info label="Ville" value={`${lot.code_postal ?? ""} ${lot.ville ?? ""}`.trim()} />
              <Info label="Bâtiment" value={lot.batiment} />
              <Info label="Étage / Porte" value={`${lot.etage || "—"} / ${lot.porte || "—"}`} />
              <Info label="Surface" value={lot.surface_utile ? `${lot.surface_utile} m²` : null} />
              <Info label="DPE" value={lot.dpe} />
            </dl>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Occupants enregistrés</h3>
              {!occupants || occupants.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {messageOccupants(occupants, erreurOccupants, "Aucun occupant enregistré.")}
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {occupants.map((o, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 p-2 text-sm">
                      <span className="truncate">{nomCompletOccupant(o as OccupantActuel)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        Entré le {formatDate(o.date_entree)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

type TravailRow = {
  id: string;
  niveau: string;
  tranche_code: string | null;
  batiment: string | null;
  lot_code: string | null;
  libelle: string;
  statut: string;
  date_travaux: string | null;
  date_demarrage?: string | null;
  date_fin_travaux?: string | null;
  date_communication?: string | null;
  annee_exercice?: number | null;
  cout: number;
  note: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville: string | null;
  etage: string | null;
  porte: string | null;
  is_commande?: boolean;
};

export function TravauxDialog({
  scope,
  onClose,
  onOpenCommande,
}: {
  scope: TravauxScope | null;
  onClose: () => void;
  onOpenCommande: (commandeId: string | null) => void;
}) {
  return (
    <Dialog open={!!scope} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        {scope && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Wrench className="size-4 text-primary" /> Travaux
              </DialogTitle>
              <DialogDescription>{scope.label}</DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <TravauxList scope={scope} onOpenCommande={onOpenCommande} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function TravauxList({
  scope,
  onOpenCommande,
}: {
  scope: TravauxScope;
  onOpenCommande: (commandeId: string | null) => void;
}) {
  const fetchTravaux = useServerFn(getTravaux);
  const fetchEnrich = useServerFn(getPspEnrichissementCommandes);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["travaux", scope],
    queryFn: () =>
      fetchTravaux({
        data:
          scope.niveau === "ville"
            ? { niveau: "ville", ville: scope.ville }
            : scope.niveau === "tranche"
              ? { niveau: "tranche", trancheCode: scope.trancheCode }
              : scope.niveau === "adresse"
                ? { niveau: "adresse", adresse: scope.adresse }
                : {
                    niveau: "lot",
                    lotCode: scope.lotCode,
                    trancheCode: scope.trancheCode,
                  },
      }),
  });

  // Enrichissement Historique CMD des commandes liées à ce périmètre (lecture seule de la
  // vue de rapprochement). Aucune modification des données sources ; les fiches restent
  // fonctionnelles même si la vue est indisponible.
  const travauxRows = useMemo(() => (data ?? []) as TravailRow[], [data]);
  const commandeIds = useMemo(
    () => travauxRows.filter((t) => t.is_commande && t.id).map((t) => t.id),
    [travauxRows],
  );
  const { data: enrData } = useQuery({
    queryKey: ["travaux-enrich", commandeIds],
    queryFn: () => fetchEnrich({ data: { commandeIds } }),
    enabled: commandeIds.length > 0,
  });
  const enrichByCommande = useMemo(() => {
    const map = new Map<string, CommandeTravauxEnrichie>();
    ((enrData as CommandeTravauxEnrichie[]) ?? []).forEach((e) => {
      if (e.commande_id) map.set(e.commande_id, e);
    });
    return map;
  }, [enrData]);

  // Fournisseur référencé (nom enrichi du référentiel — sources jamais modifiées).
  const fetchFournisseurs = useServerFn(getFournisseursPourCommandes);
  const { data: fournisseursData } = useQuery({
    queryKey: ["travaux-fournisseurs", commandeIds],
    queryFn: () => fetchFournisseurs({ data: { commandeIds } }),
    enabled: commandeIds.length > 0,
  });
  const fournisseurByCommande = useMemo(() => {
    const m = new Map<string, FicheFournisseurInfo>();
    Object.entries((fournisseursData as Record<string, FicheFournisseurInfo>) ?? {}).forEach(
      ([id, f]) => {
        if (f) m.set(id, f);
      },
    );
    return m;
  }, [fournisseursData]);

  const groupedTravaux = useMemo(() => {
    if (!data) return null;
    const groups: Record<string, TravailRow[]> = {};
    (data as TravailRow[]).forEach((t) => {
      // L'année d'exercice (annee_exercice) est la référence métier : prioritaire sur la date
      // de chantier (date_travaux). Une commande 2024 sans date reste groupée en 2024.
      const year = t.annee_exercice
        ? String(t.annee_exercice)
        : t.date_travaux
          ? new Date(t.date_travaux).getFullYear().toString()
          : "Année non précisée";
      if (!groups[year]) groups[year] = [];
      groups[year].push(t);
    });
    return Object.entries(groups).sort((a, b) => {
      if (a[0] === "Année non précisée") return 1;
      if (b[0] === "Année non précisée") return -1;
      return b[0].localeCompare(a[0]);
    });
  }, [data]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement des travaux…</p>;
  if (isError)
    return <p className="text-sm text-destructive">Impossible de charger les travaux.</p>;
  if (!data?.length)
    return <p className="text-sm text-muted-foreground">Aucun travail enregistré.</p>;

  return (
    <div className="space-y-6">
      {groupedTravaux?.map(([year, travaux]) => {
        const total = travaux.reduce((sum, t) => sum + (t.cout || 0), 0);
        return (
          <div key={year} className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Calendar className="size-4" /> {year}
              <span className="text-xs font-medium text-muted-foreground">
                · {libelleNbCommandesTravaux(travaux.length)}
              </span>
              {total > 0 && (
                <span className="ml-auto text-xs font-semibold text-muted-foreground">
                  {new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
                    total,
                  )}
                </span>
              )}
            </h4>
            <ul className="divide-y rounded-lg border bg-card">
              {travaux.map((travail) => (
                <li key={travail.id} className="space-y-2 p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium">
                      {travail.libelle.replace(/^\[(GE|GT|CP|HO|AC)\]\s*/i, "")}
                    </p>
                    <TravauxStatus statut={travail.statut} />
                  </div>
                  <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                    <span>
                      {travail.adresse || "Adresse non précisée"}
                      {travail.etage || travail.porte
                        ? ` · ${travail.etage || "—"} / ${travail.porte || "—"}`
                        : ""}
                    </span>
                    <span>
                      {travail.tranche_code
                        ? `Tranche ${travail.tranche_code}`
                        : "Tranche non précisée"}
                      {travail.batiment ? ` · Bât. ${travail.batiment}` : ""}
                    </span>
                    {travail.is_commande
                      ? travail.date_demarrage ||
                        travail.date_fin_travaux ||
                        travail.date_communication
                        ? libelleDateTravail(
                            travail.date_demarrage,
                            travail.date_fin_travaux,
                            travail.date_communication,
                          )
                        : null
                      : travail.date_travaux
                        ? formatDate(travail.date_travaux)
                        : null}
                    <span className="font-semibold text-foreground">
                      {money2(travail.cout ?? 0)}
                    </span>
                  </div>
                  {travail.note &&
                    (() => {
                      const note = travail.note.replace(/^(GE|GT|CP|HO|AC)\s*-\s*/i, "");
                      return note ? (
                        <p className="text-xs text-muted-foreground bg-muted/50 p-2 rounded italic border-l-2 border-primary/30">
                          {note}
                        </p>
                      ) : null;
                    })()}
                  {travail.is_commande &&
                    (() => {
                      const e = enrichByCommande.get(travail.id) as
                        CommandeTravauxEnrichie | undefined;
                      if (!e) return null;
                      const wnature = e.psp_corps_etat_libelle;
                      const wnotes = extraireWNotes(e.psp_donnees_brutes);
                      const corpsSuivi = e.corps_etat_suivi_annuel ?? e.corps_etat ?? null;
                      const numero = e.psp_numero_commande_interne ?? e.numero_commande ?? null;
                      const fiche = fournisseurByCommande.get(travail.id);
                      return (
                        <div className="space-y-1 rounded-lg border border-info/40 bg-info/10 p-2 text-xs">
                          {numero ? (
                            <p>
                              <button
                                type="button"
                                onClick={() => onOpenCommande(travail.id ?? null)}
                                className="font-semibold text-primary hover:underline"
                                title="Ouvrir la fiche commande (overlay, sans quitter cette page)"
                              >
                                Commande #{numero}
                              </button>
                            </p>
                          ) : null}
                          {fiche ? (
                            <p className="flex justify-between gap-2">
                              <span className="font-semibold text-info-text">Fournisseur</span>
                              <span className="font-semibold text-foreground">
                                <Link
                                  to="/fournisseurs/$fournisseurId"
                                  params={{ fournisseurId: fiche.id }}
                                  search={{ cmd: undefined, annee: undefined }}
                                  className="text-primary hover:underline"
                                >
                                  {libelleEntreprise(fiche.nom)}
                                </Link>
                                {fiche.identifiants?.length ? (
                                  <span className="text-muted-foreground">
                                    {" "}
                                    · {fiche.identifiants.join(", ")}
                                  </span>
                                ) : null}
                              </span>
                            </p>
                          ) : null}
                          {e.psp_date_commande ? (
                            <p className="flex justify-between gap-2">
                              <span className="font-semibold text-info-text">Date commande</span>
                              <span className="font-semibold text-foreground">
                                {formatDateCommandeFr(e.psp_date_commande)}
                              </span>
                            </p>
                          ) : null}
                          {e.nature_historique ? (
                            <p className="flex justify-between gap-2">
                              <span className="font-semibold text-info-text">Catégorie</span>
                              <span className="font-semibold text-foreground">
                                {e.nature_historique}
                              </span>
                            </p>
                          ) : null}
                          {corpsSuivi ? (
                            <p className="flex justify-between gap-2">
                              <span className="font-semibold text-info-text">Corps d'état</span>
                              <span className="font-semibold text-foreground">{corpsSuivi}</span>
                            </p>
                          ) : null}
                          {wnature ? (
                            <p className="flex justify-between gap-2">
                              <span className="font-semibold text-info-text">Nature Travaux</span>
                              <span className="font-semibold text-foreground">{wnature}</span>
                            </p>
                          ) : null}
                          {wnotes ? (
                            <p className="whitespace-pre-wrap">
                              <span className="font-semibold text-info-text">
                                Descriptif Travaux —{" "}
                              </span>
                              <span className="text-muted-foreground">{wnotes}</span>
                            </p>
                          ) : null}
                          {e.psp_numero_commande_interne ? (
                            <p className="flex justify-between gap-2">
                              <span className="font-semibold text-info-text">COMN_NUM</span>
                              <span className="font-semibold text-foreground">
                                {e.psp_numero_commande_interne}
                              </span>
                            </p>
                          ) : null}
                        </div>
                      );
                    })()}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function TravauxStatus({ statut }: { statut: string }) {
  const labels: Record<string, string> = {
    realise: "Réalisé",
    planifie: "Planifié",
    a_prevoir: "À prévoir",
  };
  return <Badge variant="outline">{labels[statut] ?? statut}</Badge>;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("fr-FR");
}

function Info({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | null | undefined;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {icon} {label}
      </dt>
      <dd className="mt-0.5 break-words font-medium">{value || "—"}</dd>
    </div>
  );
}
