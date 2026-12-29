/**
 * V9 — DEMANDES DE DEVIS GROUPÉES PAR LOT DE TRAVAUX.
 *
 * Remplace l'ancien « envoi groupé » (un seul mail, entreprises suggérées pour
 * la 1re opération seulement). Les opérations sont découpées par corps d'état :
 * chaque lot reçoit UN mail (destinataires en copie cachée) adressé aux
 * entreprises qui réalisent habituellement ce type de travaux, cochées d'office.
 *
 * Étape 1 — Entreprises : par lot, entreprises proposées (historique réel),
 *   ajout d'une autre entreprise ou d'e-mails libres.
 * Étape 2 — Envoi : un mail par lot (ouvrir / copier), puis UNE confirmation
 *   qui enregistre les demandes (psp_devis « demande envoyée ») pour chaque
 *   couple opération × entreprise.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckSquare, ChevronDown, ChevronRight, Copy, Mail, Square, X } from "lucide-react";
import { toast } from "sonner";

import PspFournisseurSearch, {
  type FournisseurSelection,
} from "@/components/preparation-psp/PspFournisseurSearch";
import { Badge } from "@/components/ui/badge";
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
import {
  LONGUEUR_MAX_MAILTO,
  compterDemandes,
  grouperParLot,
  listeOperationsMail,
  preselectionnerEntreprises,
  type EntrepriseProposee,
  type GroupeLot,
} from "@/lib/psp/devis.groupes";
import { useMailModeles } from "@/lib/psp/mail.hooks";
import { libelleEntrepriseAvecNumero } from "@/lib/psp/prep.v7";
import { createPspDevis, getPspSuggestionsParCorpsEtat } from "@/lib/psp/prep.supabase.functions";
import {
  JOURS_REPONSE_DEFAUT_MAIL,
  composerMail,
  construireMailto,
  dateRetourParDefaut,
} from "@/lib/psp/suivi.foundation";
import type { LigneDemandeDevis } from "@/lib/psp/suivi.view";

/** Entreprise retenue pour un lot (suggestion, recherche libre ou e-mail saisi). */
type Destinataire = {
  cle: string;
  fournisseur_id: string | null;
  nom: string;
  numero?: string | null;
  email: string | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const destinataireDepuis = (e: EntrepriseProposee): Destinataire => ({
  cle: e.fournisseur_id,
  fournisseur_id: e.fournisseur_id,
  nom: e.nom,
  numero: e.numero ?? null,
  email: e.email ?? null,
});

export default function DevisGroupesParLotDialog({
  lignes,
  ouvert,
  onFermer,
  onEnvoye,
}: {
  lignes: LigneDemandeDevis[];
  ouvert: boolean;
  onFermer: () => void;
  onEnvoye?: (() => Promise<void>) | undefined;
}) {
  const groupes = useMemo(() => grouperParLot(lignes), [lignes]);
  const [etape, setEtape] = useState<"entreprises" | "envoi">("entreprises");
  const [choix, setChoix] = useState<Record<string, Destinataire[]>>({});
  const [ouverts, setOuverts] = useState<Record<string, boolean>>({});
  const [mailsOuverts, setMailsOuverts] = useState<Record<string, boolean>>({});
  const [textes, setTextes] = useState<Record<string, { sujet: string; corps: string }>>({});
  const [enCours, setEnCours] = useState(false);
  /** Date limite choisie (AAAA-MM-JJ) ; null = délai du modèle de mail. */
  const [limiteChoisie, setLimiteChoisie] = useState<string | null>(null);

  const fetchSuggestions = useServerFn(getPspSuggestionsParCorpsEtat);
  const creerDevis = useServerFn(createPspDevis);
  const { modeles } = useMailModeles();

  const corpsEtats = groupes.map((g) => g.corps_etat).filter((c): c is string => !!c);
  const { data: suggestions, isLoading } = useQuery({
    queryKey: ["psp-suggestions-par-lot", corpsEtats],
    queryFn: () => fetchSuggestions({ data: { corpsEtats, limite: 10 } }),
    enabled: ouvert && corpsEtats.length > 0,
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });

  const proposeesPour = (g: GroupeLot): EntrepriseProposee[] =>
    g.corps_etat
      ? ((suggestions?.[g.corps_etat] ?? []) as EntrepriseProposee[]).filter(
          (e) => e.correspondance !== "aucune" || e.commandes_corps_etat > 0,
        )
      : [];

  // Réinitialise à chaque ouverture.
  useEffect(() => {
    if (!ouvert) return;
    setEtape("entreprises");
    setChoix({});
    setOuverts({});
    setMailsOuverts({});
    setTextes({});
    setLimiteChoisie(null);
  }, [ouvert]);

  // Pré-sélection automatique dès que les suggestions arrivent (une seule fois par lot).
  useEffect(() => {
    if (!ouvert || !suggestions) return;
    setChoix((prev) => {
      const suivant = { ...prev };
      for (const g of groupes) {
        if (suivant[g.cle] !== undefined) continue;
        suivant[g.cle] = preselectionnerEntreprises(proposeesPour(g)).map(destinataireDepuis);
      }
      return suivant;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert, suggestions, groupes]);

  const destinatairesDe = (cle: string): Destinataire[] => choix[cle] ?? [];
  const basculer = (cle: string, d: Destinataire) =>
    setChoix((prev) => {
      const liste = prev[cle] ?? [];
      return {
        ...prev,
        [cle]: liste.some((x) => x.cle === d.cle)
          ? liste.filter((x) => x.cle !== d.cle)
          : [...liste, d],
      };
    });
  const ajouter = (cle: string, d: Destinataire) =>
    setChoix((prev) => {
      const liste = prev[cle] ?? [];
      return liste.some((x) => x.cle === d.cle) ? prev : { ...prev, [cle]: [...liste, d] };
    });

  // Modèle « demande_devis_groupe » (persisté, sinon constantes).
  const modele = modeles.find((m) => m.id === "demande_devis_groupe") ??
    modeles[0] ?? {
      id: "demande_devis_groupe",
      libelle: "Demande de devis groupée",
      sujet: "Demande de devis – {N_OPERATIONS} opération(s)",
      corps: "",
      delai_jours: JOURS_REPONSE_DEFAUT_MAIL,
    };
  const limiteParDefaut = dateRetourParDefaut(
    new Date(),
    modele.delai_jours ?? JOURS_REPONSE_DEFAUT_MAIL,
  )
    .split("/")
    .reverse()
    .join("-");
  const limite = limiteChoisie || limiteParDefaut;
  const texteParDefaut = (g: GroupeLot) => {
    const vars = {
      N_OPERATIONS: String(g.operations.length),
      LISTE_OPERATIONS: listeOperationsMail(g.operations),
      DATE_RETOUR: limite.split("-").reverse().join("/"),
    };
    const { sujet, corps } = composerMail(modele, vars);
    return {
      sujet: g.corps_etat ? `${sujet} – ${g.corps_etat}` : sujet,
      corps,
    };
  };
  const texteDe = (g: GroupeLot) => textes[g.cle] ?? texteParDefaut(g);

  const groupesAEnvoyer = groupes
    .map((g) => ({ ...g, entreprises: destinatairesDe(g.cle) }))
    .filter((g) => g.entreprises.length > 0);
  const nbDemandes = compterDemandes(groupesAEnvoyer);

  const enregistrer = async () => {
    setEnCours(true);
    let ok = 0;
    let echecs = 0;
    try {
      for (const g of groupesAEnvoyer) {
        for (const op of g.operations) {
          if (!op.pspLigneId) continue;
          for (const e of g.entreprises) {
            try {
              await creerDevis({
                data: {
                  pspLigneId: op.pspLigneId,
                  fournisseurId: e.fournisseur_id,
                  entreprise: e.nom,
                  dateDevis: null,
                  montant: null,
                  statut: "demande_envoyee",
                  commentaire: e.fournisseur_id ? null : e.email ? `E-mail : ${e.email}` : null,
                  documentReference: null,
                  dateLimiteReponse: limite,
                },
              });
              ok += 1;
            } catch {
              echecs += 1;
            }
          }
        }
      }
    } finally {
      setEnCours(false);
    }
    if (echecs > 0) toast.error(`${ok} demande(s) enregistrée(s), ${echecs} en échec.`);
    else toast.success(`${ok} demande(s) de devis enregistrée(s).`);
    await onEnvoye?.();
    onFermer();
  };

  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,820px)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm">Demandes de devis par lot de travaux</DialogTitle>
          <DialogDescription>
            {lignes.length} opération(s) réparties en {groupes.length} lot(s).{" "}
            {etape === "entreprises"
              ? "Étape 1/2 : vérifiez les entreprises proposées pour chaque lot."
              : "Étape 2/2 : ouvrez un mail par lot, puis confirmez les envois."}
          </DialogDescription>
        </DialogHeader>

        {etape === "entreprises" && (
          <div className="space-y-3">
            {isLoading && (
              <p className="text-xs text-muted-foreground">Recherche des entreprises…</p>
            )}
            {groupes.map((g) => (
              <CarteLot
                key={g.cle}
                groupe={g}
                proposees={proposeesPour(g)}
                choisies={destinatairesDe(g.cle)}
                ouvert={!!ouverts[g.cle]}
                onBasculerOuvert={() => setOuverts((p) => ({ ...p, [g.cle]: !p[g.cle] }))}
                onBasculer={(d) => basculer(g.cle, d)}
                onAjouter={(d) => ajouter(g.cle, d)}
              />
            ))}
          </div>
        )}

        {etape === "envoi" && (
          <div className="space-y-3">
            <label className="flex flex-wrap items-center gap-2 text-xs">
              Réponse souhaitée avant le
              <Input
                type="date"
                value={limite}
                onChange={(e) => setLimiteChoisie(e.target.value)}
                className="h-8 w-40 text-xs"
              />
              <span className="text-muted-foreground">
                Sert aussi à signaler les entreprises à relancer.
              </span>
            </label>
            {groupesAEnvoyer.map((g) => {
              const t = texteDe(g);
              const emails = [...new Set(g.entreprises.flatMap((e) => (e.email ? [e.email] : [])))];
              const sansEmail = g.entreprises.filter((e) => !e.email);
              const complet = construireMailto({
                bcc: emails.join(","),
                sujet: t.sujet,
                corps: t.corps,
              });
              const tropLong = complet.length > LONGUEUR_MAX_MAILTO;
              const mailto = tropLong
                ? construireMailto({ bcc: emails.join(","), sujet: t.sujet, corps: "" })
                : complet;
              return (
                <div key={g.cle} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">
                      {g.corps_etat ?? "Sans corps d'état"}
                    </span>
                    <Badge variant="secondary" className="text-[11px]">
                      {g.operations.length} opération(s) · {g.entreprises.length} entreprise(s)
                    </Badge>
                    {mailsOuverts[g.cle] && (
                      <Badge className="bg-success text-[11px] text-success-foreground">
                        Mail ouvert
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Copie cachée : {emails.length > 0 ? emails.join(", ") : "aucun e-mail"}
                    {sansEmail.length > 0 && (
                      <span className="ml-1 font-semibold text-warning-text">
                        · sans e-mail : {sansEmail.map((e) => e.nom).join(", ")}
                      </span>
                    )}
                  </p>
                  <Input
                    value={t.sujet}
                    onChange={(e) =>
                      setTextes((p) => ({ ...p, [g.cle]: { ...t, sujet: e.target.value } }))
                    }
                    className="h-8 text-xs"
                  />
                  <Textarea
                    value={t.corps}
                    onChange={(e) =>
                      setTextes((p) => ({ ...p, [g.cle]: { ...t, corps: e.target.value } }))
                    }
                    rows={6}
                    className="text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={mailto}
                      target="_blank"
                      rel="noreferrer"
                      aria-disabled={emails.length === 0}
                      onClick={(e) => {
                        if (emails.length === 0) e.preventDefault();
                        else {
                          if (tropLong) {
                            void navigator.clipboard?.writeText(t.corps);
                            toast.info("Texte copié : collez-le dans le mail avec Ctrl+V.");
                          }
                          setMailsOuverts((p) => ({ ...p, [g.cle]: true }));
                        }
                      }}
                      className={
                        emails.length === 0
                          ? "inline-flex h-7 cursor-not-allowed items-center gap-1 rounded-md bg-muted px-3 text-xs font-medium text-muted-foreground"
                          : "inline-flex h-7 items-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                      }
                    >
                      <Mail className="size-3" />{" "}
                      {tropLong ? "Ouvrir le mail et copier le texte" : "Ouvrir le mail"}
                    </a>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        void navigator.clipboard?.writeText(
                          `À (copie cachée) : ${emails.join(", ")}\n${t.sujet}\n\n${t.corps}`,
                        );
                        setMailsOuverts((p) => ({ ...p, [g.cle]: true }));
                        toast.success("Mail copié.");
                      }}
                    >
                      <Copy className="size-3" /> Copier
                    </Button>
                  </div>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">
              L'application ne peut pas vérifier l'envoi. « Confirmer les envois » enregistre{" "}
              {nbDemandes} demande(s) (statut « Demande envoyée », date du jour), visibles dans la
              page Opérations.
            </p>
          </div>
        )}

        <DialogFooter className="flex-wrap items-center gap-2">
          {etape === "envoi" && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setEtape("entreprises")}
            >
              Retour
            </Button>
          )}
          {etape === "entreprises" && (
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={groupesAEnvoyer.length === 0}
              onClick={() => setEtape("envoi")}
            >
              Préparer {groupesAEnvoyer.length} mail(s) <ChevronRight className="size-3" />
            </Button>
          )}
          {etape === "envoi" && (
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={enCours || nbDemandes === 0}
              onClick={() => void enregistrer()}
            >
              <CheckSquare className="size-3" />{" "}
              {enCours ? "Enregistrement…" : "Confirmer les envois"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Carte d'un lot : opérations (repliables) + entreprises proposées / ajoutées. */
function CarteLot({
  groupe,
  proposees,
  choisies,
  ouvert,
  onBasculerOuvert,
  onBasculer,
  onAjouter,
}: {
  groupe: GroupeLot<LigneDemandeDevis>;
  proposees: EntrepriseProposee[];
  choisies: Destinataire[];
  ouvert: boolean;
  onBasculerOuvert: () => void;
  onBasculer: (d: Destinataire) => void;
  onAjouter: (d: Destinataire) => void;
}) {
  const [recherche, setRecherche] = useState<FournisseurSelection | null>(null);
  const [email, setEmail] = useState("");
  const clesProposees = new Set(proposees.map((p) => p.fournisseur_id));
  const ajoutees = choisies.filter((c) => !clesProposees.has(c.cle));

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <button
        type="button"
        onClick={onBasculerOuvert}
        className="flex w-full flex-wrap items-center gap-2 text-left"
      >
        {ouvert ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        <span className="text-xs font-semibold">{groupe.corps_etat ?? "Sans corps d'état"}</span>
        <Badge variant="secondary" className="text-[11px]">
          {groupe.operations.length} opération(s)
        </Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          {choisies.length} entreprise(s) retenue(s)
        </span>
      </button>

      {ouvert && (
        <ul className="space-y-0.5 border-l-2 pl-3 text-xs text-muted-foreground">
          {groupe.operations.map((o) => (
            <li key={o.key}>
              TR {o.tranche} ·{" "}
              {[o.adresse_rue ?? o.adresse, o.ville].filter(Boolean).join(", ") || "—"} ·{" "}
              {o.nature ?? "—"}
            </li>
          ))}
        </ul>
      )}

      {proposees.length > 0 ? (
        <ul className="grid gap-1 sm:grid-cols-2">
          {proposees.map((p) => {
            const coche = choisies.some((c) => c.cle === p.fournisseur_id);
            return (
              <li key={p.fournisseur_id}>
                <button
                  type="button"
                  onClick={() => onBasculer(destinataireDepuis(p))}
                  className="flex w-full items-start gap-1.5 rounded border px-2 py-1 text-left text-xs hover:bg-muted"
                >
                  {coche ? (
                    <CheckSquare className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  ) : (
                    <Square className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      {libelleEntrepriseAvecNumero(p.nom, p.numero)}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {p.commandes_corps_etat > 0
                        ? `${p.commandes_corps_etat} commande(s) sur ce lot`
                        : "Activité compatible"}
                      {p.email ? ` · ${p.email}` : ""}
                    </span>
                    {!p.email && (
                      <span className="block text-[11px] font-semibold text-warning-text">
                        E-mail non renseigné
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          Aucune entreprise connue pour ce lot : ajoutez-en une ci-dessous.
        </p>
      )}

      {ajoutees.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {ajoutees.map((d) => (
            <Badge key={d.cle} variant="secondary" className="gap-1 pr-1 text-[11px]">
              {d.nom}
              {d.email ? ` · ${d.email}` : " · e-mail ?"}
              <button
                type="button"
                onClick={() => onBasculer(d)}
                className="rounded p-0.5 hover:bg-muted"
                title="Retirer"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-dashed pt-2">
        <div className="min-w-[200px] flex-1">
          <PspFournisseurSearch
            value={recherche?.nom ?? ""}
            onSelect={setRecherche}
            placeholder="Ajouter une entreprise du référentiel…"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!recherche?.nom}
          onClick={() => {
            if (!recherche?.nom) return;
            onAjouter({
              cle: recherche.id ?? `libre:${recherche.nom}`,
              fournisseur_id: recherche.id ?? null,
              nom: recherche.nom,
              numero: recherche.numero ?? null,
              email: null,
            });
            setRecherche(null);
          }}
        >
          Ajouter
        </Button>
        <Input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ou un e-mail…"
          className="h-7 w-48 text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!EMAIL_RE.test(email.trim())}
          onClick={() => {
            const e = email.trim();
            onAjouter({ cle: `email:${e}`, fournisseur_id: null, nom: e, email: e });
            setEmail("");
          }}
        >
          Ajouter l'e-mail
        </Button>
      </div>
    </div>
  );
}
