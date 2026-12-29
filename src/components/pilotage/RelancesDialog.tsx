/** Relances préparées : un mail par entreprise, puis « Marquer comme relancée ». */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import { enregistrerRelanceDevis } from "@/lib/psp/prep.supabase.functions";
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
      <DialogContent className="w-[min(96vw,760px)] max-w-none">
        <DialogHeader>
          <DialogTitle>Relancer les devis</DialogTitle>
          <DialogDescription>
            Un mail par entreprise. Il s'ouvre en brouillon : rien n'est envoyé par le site.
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
  const defaut = composerMail(modele, {
    N_OPERATIONS: String(relance.demandes.length),
    LISTE_OPERATIONS: relance.demandes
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
  const [etat, setEtat] = useState<"libre" | "envoi" | "fait">("libre");
  const enregistrer = useServerFn(enregistrerRelanceDevis);
  const s = sujet ?? defaut.sujet;
  const c = corps ?? defaut.corps;
  const complet = construireMailto({ email, sujet: s, corps: c });
  const tropLong = complet.length > LONGUEUR_MAX_MAILTO;

  const marquer = async () => {
    setEtat("envoi");
    try {
      for (const d of relance.demandes) {
        await enregistrer({ data: { id: d.devisId, motif: "Relance groupée" } });
      }
      setEtat("fait");
      toast.success(`Relance de ${relance.entreprise} enregistrée.`);
      await onEnregistre();
    } catch (e) {
      setEtat("libre");
      toast.error(messageErreur(e).texte);
    }
  };

  return (
    <section className="space-y-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOuvert((v) => !v)}
          className="min-w-0 flex-1 cursor-pointer text-left"
          aria-expanded={ouvert}
        >
          <span className="font-semibold">{relance.entreprise}</span>
          <span className="block text-xs text-muted-foreground">
            {relance.demandes.length} demande(s) sans réponse · {email ?? "e-mail non renseigné"}
          </span>
        </button>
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
        <Button
          size="sm"
          variant="outline"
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
          disabled={etat !== "libre"}
          onClick={() => void marquer()}
        >
          <Check className="size-4" />
          {etat === "fait" ? "Relancée" : "Marquer comme relancée"}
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
