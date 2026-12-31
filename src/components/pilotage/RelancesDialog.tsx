/** Relances préparées : un mail par entreprise, puis « Marquer comme relancée ». */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, Check, Copy, Inbox, Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { messageErreur } from "@/lib/erreurs";
import { getEmailsFournisseurs } from "@/lib/pilotage/functions";
import type { RelanceEntreprise } from "@/lib/pilotage/relances";
import { referenceOperation } from "@/lib/psp/devis.recus";
import { useMailModeles } from "@/lib/psp/mail.hooks";
import { enregistrerRelanceDevis, updatePspDevis } from "@/lib/psp/prep.supabase.functions";
import { LONGUEUR_MAX_MAILTO } from "@/lib/psp/devis.groupes";
import {
  MAIL_MODELES,
  composerMail,
  construireMailto,
  dateRetourParDefaut,
} from "@/lib/psp/suivi.foundation";

const jourFr = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");

export default function RelancesDialog({
  relances,
  ouvert,
  onFermer,
  onEnregistre,
}: {
  relances: RelanceEntreprise[];
  ouvert: boolean;
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const emailsFn = useServerFn(getEmailsFournisseurs);
  const { data: emails } = useQuery({
    queryKey: ["emails-fournisseurs"],
    queryFn: () => emailsFn(),
    enabled: ouvert,
    staleTime: 5 * 60_000,
  });
  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,760px)] max-w-none overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Relancer les devis</DialogTitle>
          <DialogDescription>
            Cochez les opérations à traiter : les autres restent en attente. Le mail s'ouvre en
            brouillon, rien n'est envoyé par le site.
          </DialogDescription>
        </DialogHeader>
        {relances.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune entreprise à relancer.</p>
        ) : (
          relances.map((r) => (
            <Relance
              key={r.cle}
              relance={r}
              email={(r.fournisseur_id && emails?.[r.fournisseur_id]) || r.emailSaisi}
              onEnregistre={onEnregistre}
            />
          ))
        )}
      </DialogContent>
    </Dialog>
  );
}

function Relance({
  relance,
  email,
  onEnregistre,
}: {
  relance: RelanceEntreprise;
  email: string | null;
  onEnregistre: () => Promise<void>;
}) {
  const { modeles } = useMailModeles();
  const modele =
    modeles.find((m) => m.id === "relance_groupee") ??
    MAIL_MODELES.find((m) => m.id === "relance_groupee")!;
  const [ecartees, setEcartees] = useState<ReadonlySet<string>>(new Set());
  const choisies = relance.demandes.filter((d) => !ecartees.has(d.devisId));
  const defaut = composerMail(modele, {
    N_OPERATIONS: String(choisies.length),
    LISTE_OPERATIONS: choisies
      .map(
        (d, i) =>
          `${i + 1}. TR ${d.tranche} – ${d.adresse ?? "adresse à préciser"} – ${d.nature ?? ""} (demande du ${jourFr(d.demandeLe)}, réf. ${referenceOperation(d.pspLigneId)})`,
      )
      .join("\n"),
    DATE_RETOUR: dateRetourParDefaut(new Date()),
  });
  const [ouvert, setOuvert] = useState(false);
  const [sujet, setSujet] = useState<string | null>(null);
  const [corps, setCorps] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const enregistrer = useServerFn(enregistrerRelanceDevis);
  const modifier = useServerFn(updatePspDevis);
  const s = sujet ?? defaut.sujet;
  const c = corps ?? defaut.corps;
  const complet = construireMailto({ email, sujet: s, corps: c });
  const tropLong = complet.length > LONGUEUR_MAX_MAILTO;

  const appliquer = async (action: (id: string) => Promise<unknown>, fait: string) => {
    setEnCours(true);
    try {
      for (const d of choisies) await action(d.devisId);
      toast.success(`${relance.entreprise} : ${choisies.length} ${fait}.`);
    } catch (e) {
      toast.error(messageErreur(e).texte);
    }
    // Relit même après un échec : une partie a pu être enregistrée.
    await onEnregistre();
    setSujet(null);
    setCorps(null);
    setEnCours(false);
  };
  const rien = choisies.length === 0 || enCours;
  const basculer = (id: string) => {
    setEcartees((avant) => {
      const apres = new Set(avant);
      if (!apres.delete(id)) apres.add(id);
      return apres;
    });
    // La liste du mail suit la sélection.
    setCorps(null);
  };

  return (
    <section className="space-y-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <span className="font-semibold">{relance.entreprise}</span>
          <span className="block text-xs text-muted-foreground">
            {choisies.length} sur {relance.demandes.length} cochée(s) ·{" "}
            {email ?? "e-mail non renseigné"}
          </span>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setOuvert((v) => !v)}>
          {ouvert ? "Masquer le texte" : "Voir le texte"}
        </Button>
      </div>
      <ul className="divide-y">
        {relance.demandes.map((d) => (
          <li key={d.devisId}>
            <label className="flex cursor-pointer items-start gap-2 py-1.5">
              <Checkbox
                className="mt-0.5"
                checked={!ecartees.has(d.devisId)}
                onCheckedChange={() => basculer(d.devisId)}
              />
              <span className="min-w-0">
                <span className="block">
                  TR {d.tranche} · {d.nature ?? "travaux à préciser"}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {d.adresse ?? "adresse à préciser"} · demandé le {jourFr(d.demandeLe)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        {rien ? (
          <Button size="sm" disabled>
            <Mail className="size-4" /> Ouvrir le mail
          </Button>
        ) : (
          <Button asChild size="sm">
            <a
              href={tropLong ? construireMailto({ email, sujet: s, corps: "" }) : complet}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                if (!tropLong) return;
                void navigator.clipboard?.writeText(c);
                toast.info("Texte copié : collez-le dans le mail avec Ctrl+V.");
              }}
            >
              <Mail className="size-4" /> Ouvrir le mail
            </a>
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={rien}
          onClick={() => {
            void navigator.clipboard?.writeText(`${s}\n\n${c}`);
            toast.success("Mail copié.");
          }}
        >
          <Copy className="size-4" /> Copier
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={rien}
          onClick={() =>
            void appliquer(
              (id) => enregistrer({ data: { id, motif: "Relance groupée" } }),
              "relance(s) enregistrée(s)",
            )
          }
        >
          <Check className="size-4" /> Marquer relancées
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={rien}
          onClick={() =>
            void appliquer(
              (id) =>
                modifier({
                  data: { id, statut: "recu", dateDevis: new Date().toISOString().slice(0, 10) },
                }),
              "devis reçu(s), montant à saisir avec « Saisir un devis »",
            )
          }
        >
          <Inbox className="size-4" /> Marquer reçus
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={rien}
          onClick={() =>
            void appliquer(
              (id) => modifier({ data: { id, statut: "expire" } }),
              "demande(s) archivée(s)",
            )
          }
        >
          <Archive className="size-4" /> Archiver
        </Button>
      </div>
      {ouvert ? (
        <>
          <Input value={s} onChange={(e) => setSujet(e.target.value)} aria-label="Sujet" />
          <Textarea
            value={c}
            onChange={(e) => setCorps(e.target.value)}
            rows={8}
            aria-label="Texte du mail"
          />
        </>
      ) : null}
    </section>
  );
}
