/**
 * PARAMÈTRES du site : écran unique (menu, Préparation PSP et Courriers).
 * Chargés de clientèle et e-mails, modèles de mail, corps d'état, enveloppes budgétaires.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { EtatErreur, EtatVide } from "@/components/commun/Etats";
import ModeleMailEditor from "@/components/preparation-psp/ModeleMailEditor";
import { ReferentielChargesClienteleBody } from "@/components/preparation-psp/PspChargesClienteleDialog";
import { ReferentielCorpsEtatsBody } from "@/components/preparation-psp/PspCorpsEtatsDialog";
import { useAnneesFigees } from "@/components/preparation-psp/useAnneesFigees";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { messageErreur } from "@/lib/erreurs";
import { PSP_ANNEES } from "@/lib/psp/prep";
import { getSousSecteursConnus } from "@/lib/psp/prep.data.functions";
import {
  getPspBrouillon,
  getPspEnveloppes,
  savePspEnveloppes,
} from "@/lib/psp/prep.supabase.functions";

export type OngletParametres = "charges" | "mails" | "corps" | "enveloppes";

const CATEGORIES = [
  { code: "GT", label: "GT" },
  { code: "GE", label: "GE" },
  { code: "CP", label: "CP" },
] as const;

export function ParametresDialog({
  open,
  onClose,
  ongletInitial = "charges",
}: {
  open: boolean;
  onClose: () => void;
  ongletInitial?: OngletParametres;
}) {
  const queryClient = useQueryClient();
  const fetchSousSecteurs = useServerFn(getSousSecteursConnus);
  const { data: sousSecteurs } = useQuery({
    queryKey: ["parametres-sous-secteurs"],
    queryFn: () => fetchSousSecteurs(),
    enabled: open,
    staleTime: 1000 * 60 * 5,
  });
  const rafraichir = (cle: string) => () => void queryClient.invalidateQueries({ queryKey: [cle] });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(96vw,960px)] overflow-y-auto sm:max-w-[960px]">
        <DialogHeader>
          <DialogTitle>Paramètres</DialogTitle>
          <DialogDescription>
            Ces réglages s'appliquent à toutes les pages du site.
          </DialogDescription>
        </DialogHeader>
        <Tabs key={ongletInitial} defaultValue={ongletInitial}>
          <TabsList className="h-auto w-full flex-wrap justify-start">
            <TabsTrigger value="charges">Chargés de clientèle</TabsTrigger>
            <TabsTrigger value="mails">Modèles de mail</TabsTrigger>
            <TabsTrigger value="corps">Corps d'état</TabsTrigger>
            <TabsTrigger value="enveloppes">Enveloppes budgétaires</TabsTrigger>
          </TabsList>
          <TabsContent value="charges" className="pt-3">
            <ReferentielChargesClienteleBody
              sousSecteursConnus={sousSecteurs ?? []}
              onChanged={rafraichir("psp-reference-patrimoine")}
            />
          </TabsContent>
          <TabsContent value="mails" className="pt-3">
            <ModeleMailEditor />
          </TabsContent>
          <TabsContent value="corps" className="pt-3">
            <ReferentielCorpsEtatsBody onChanged={rafraichir("psp-referentiel-corps-etats")} />
          </TabsContent>
          <TabsContent value="enveloppes" className="pt-3">
            <Enveloppes />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/** Grille année × catégorie. Une cellule vidée n'efface jamais l'enveloppe enregistrée. */
function Enveloppes() {
  const queryClient = useQueryClient();
  const brouillonFn = useServerFn(getPspBrouillon);
  const lireFn = useServerFn(getPspEnveloppes);
  const ecrireFn = useServerFn(savePspEnveloppes);
  /** Uniquement les cellules modifiées par l'utilisateur. */
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const [enCours, setEnCours] = useState(false);
  const figees = useAnneesFigees();

  const brouillon = useQuery({
    queryKey: ["psp-brouillon-supabase"],
    queryFn: () => brouillonFn(),
    staleTime: 1000 * 30,
    retry: 1,
  });
  const programmationId = brouillon.data?.programmation?.id as string | undefined;
  const enveloppes = useQuery({
    queryKey: ["psp-enveloppes", programmationId ?? "aucune"],
    queryFn: () => lireFn({ data: { programmationId: programmationId as string } }),
    enabled: Boolean(programmationId),
    staleTime: 1000 * 60,
    retry: 1,
  });

  const erreur = brouillon.error ?? enveloppes.error;
  if (erreur) {
    return (
      <EtatErreur
        erreur={erreur}
        surReessayer={() => {
          void brouillon.refetch();
          void enveloppes.refetch();
        }}
      />
    );
  }
  if (brouillon.data && !programmationId) {
    return (
      <EtatVide
        titre="Aucune programmation en préparation"
        texte="Créez d'abord la préparation depuis la page Préparation PSP. Vous pourrez ensuite saisir ses enveloppes ici."
      />
    );
  }
  if (!enveloppes.data) {
    return <p className="p-4 text-sm text-muted-foreground">Chargement des enveloppes…</p>;
  }

  const base: Record<string, string> = {};
  for (const e of enveloppes.data as { annee: number; categorie: string; montant: number }[]) {
    base[`${e.annee}|${e.categorie}`] = String(e.montant);
  }
  const valeurs = { ...base, ...saisies };

  const enregistrer = async () => {
    setEnCours(true);
    try {
      const lignes = Object.entries(valeurs)
        .filter(([cle, v]) => v !== "" && !figees.has(Number(cle.split("|")[0])))
        .map(([cle, v]) => {
          const [annee, categorie] = cle.split("|");
          return {
            annee: Number(annee),
            categorie: categorie as "GE" | "GT" | "CP",
            montant: Number(v) || 0,
          };
        });
      await ecrireFn({
        data: { programmationId: programmationId as string, enveloppes: lignes },
      });
      setSaisies({});
      await queryClient.invalidateQueries({ queryKey: ["psp-enveloppes"] });
      await queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
      toast.success("Enveloppes enregistrées.");
    } catch (e) {
      toast.error(`Enveloppes non enregistrées. ${messageErreur(e).texte}`);
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
              <th className="p-2 text-left font-medium">Catégorie</th>
              {PSP_ANNEES.map((a) => (
                <th key={a} className="tabnum p-2 text-right font-medium">
                  {a}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map((cat) => (
              <tr key={cat.code} className="border-b last:border-0">
                <th className="whitespace-nowrap p-2 text-left font-medium">{cat.label}</th>
                {PSP_ANNEES.map((a) => {
                  const cle = `${a}|${cat.code}`;
                  return (
                    <td key={a} className="p-1.5">
                      <Input
                        inputMode="numeric"
                        aria-label={`Enveloppe ${cat.code} ${a}`}
                        placeholder="À définir"
                        className="tabnum h-8 min-w-24 text-right"
                        disabled={figees.has(a)}
                        title={figees.has(a) ? `L'année ${a} est figée` : undefined}
                        value={valeurs[cle] ?? ""}
                        onChange={(e) =>
                          setSaisies((p) => ({ ...p, [cle]: e.target.value.replace(/[^\d]/g, "") }))
                        }
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end">
        <Button onClick={() => void enregistrer()} disabled={enCours}>
          {enCours ? "Enregistrement…" : "Enregistrer les enveloppes"}
        </Button>
      </div>
    </div>
  );
}
