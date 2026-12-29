/** Fiche d'une opération arbitrée : contexte, puis décision modifiable. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { money0 } from "@/lib/formats";
import {
  CHOIX,
  CHOIX_LABELS,
  PRIORITES,
  corpsRetenu,
  decisionArbitrageSchema,
  montantsRetenus,
  operationRetenue,
  prioriteRetenue,
  type ArbitrageLigne,
  type ChoixArbitrage,
} from "@/lib/psp/arbitrages";
import { enregistrerDecisionArbitrage } from "@/lib/psp/arbitrages.functions";
import { ANNEES_PSP_OFFICIEL } from "@/lib/psp/prep";

export default function ArbitrageDecisionDialog({
  ligne,
  onFermer,
  onEnregistre,
}: {
  ligne: ArbitrageLigne;
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const enregistrer = useServerFn(enregistrerDecisionArbitrage);
  const [choix, setChoix] = useState<ChoixArbitrage | "">(ligne.choix ?? "");
  const [montants, setMontants] = useState(() => montantsRetenus(ligne).map(String));
  const [commentaire, setCommentaire] = useState(ligne.commentaire ?? "");
  const [operation, setOperation] = useState(operationRetenue(ligne));
  const [priorite, setPriorite] = useState(prioriteRetenue(ligne) ?? "");
  const [enCours, setEnCours] = useState(false);
  const c = ligne.contexte;
  const s = c.sollicitations;

  const valider = async () => {
    const lu = decisionArbitrageSchema.safeParse({
      id: ligne.id,
      choix,
      montants: choix === "ajuster" ? montants.map((v) => (v.trim() ? Number(v) : 0)) : null,
      commentaire,
      operation,
      priorite: priorite || null,
    });
    if (!lu.success) {
      toast.error(
        choix === "" ? "Choisissez une décision" : "Vérifiez l'intitulé et les montants saisis",
      );
      return;
    }
    setEnCours(true);
    try {
      const r = await enregistrer({ data: lu.data });
      await onEnregistre();
      if (r.journal) toast.success("Décision enregistrée");
      else toast.warning("Décision enregistrée, mais pas ajoutée au journal");
      onFermer();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
      setEnCours(false);
    }
  };

  const infos: Array<[string, string | null | undefined]> = [
    ["Adresse", c.adresse],
    ["Statut", c.statut],
    ["Justification", c.justification],
    ["Calcul", c.calcul],
    ["Alerte", c.alerte],
    ["Copropriété", c.copropriete],
    [
      "Sollicitations 2026",
      s
        ? [
            `${s.nombre} liée(s)`,
            s.urgence ? `urgence : ${s.urgence.toLowerCase()}` : null,
            s.pourquoi,
            s.motifs
              ? Object.entries(s.motifs)
                  .map(([m, n]) => `${m} ×${n}`)
                  .join(", ")
              : null,
            s.recurrences?.length ? `Récurrences : ${s.recurrences.join(", ")}` : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : null,
    ],
    ["Déjà fait ou engagé", s?.dejaFait?.join(" · ")],
    ["Proposition", c.proposition ? `${c.proposition.titre} : ${c.proposition.motif}` : null],
  ];

  return (
    <Dialog open onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="max-h-[90vh] w-[min(96vw,780px)] max-w-none overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{operationRetenue(ligne)}</DialogTitle>
          <DialogDescription>
            {[ligne.tranche_code, ligne.ville, corpsRetenu(ligne)].filter(Boolean).join(" · ")}
          </DialogDescription>
        </DialogHeader>
        <dl className="space-y-1.5 text-sm">
          {infos
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="inline font-semibold">{k} : </dt>
                <dd className="inline">{v}</dd>
              </div>
            ))}
        </dl>
        <div className="space-y-4 border-t pt-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1">
              <Label htmlFor="arb-operation">Intitulé</Label>
              <Input
                id="arb-operation"
                value={operation}
                onChange={(e) => setOperation(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="arb-priorite">Priorité</Label>
              <select
                id="arb-priorite"
                className="block h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={priorite}
                onChange={(e) => setPriorite(e.target.value)}
              >
                <option value="">Aucune</option>
                {PRIORITES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="arb-choix">Décision</Label>
            <select
              id="arb-choix"
              className="block h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={choix}
              onChange={(e) => setChoix(e.target.value as ChoixArbitrage | "")}
            >
              <option value="" disabled>
                Choisir…
              </option>
              {CHOIX.map((x) => (
                <option key={x} value={x}>
                  {CHOIX_LABELS[x]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {ANNEES_PSP_OFFICIEL.map((a, i) => {
              const calcule = montantsRetenus({ ...ligne, choix: choix || null, montants: null });
              return (
                <div key={a} className="space-y-1">
                  <Label htmlFor={`arb-${a}`}>{a} (€)</Label>
                  <Input
                    id={`arb-${a}`}
                    type="number"
                    min={0}
                    step={500}
                    className="tabnum text-right"
                    disabled={choix !== "ajuster"}
                    value={choix === "ajuster" ? (montants[i] ?? "") : (calcule[i] ?? 0)}
                    onChange={(e) =>
                      setMontants(montants.map((v, j) => (j === i ? e.target.value : v)))
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    fournie : {money0(ligne.programme_fourni[i] ?? 0)}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="space-y-1">
            <Label htmlFor="arb-commentaire">Commentaire</Label>
            <Textarea
              id="arb-commentaire"
              rows={4}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={enCours} onClick={onFermer}>
            Annuler
          </Button>
          <Button disabled={enCours} onClick={() => void valider()}>
            Enregistrer la décision
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
