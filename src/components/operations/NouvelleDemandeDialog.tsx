/**
 * Demande arrivée en cours d'année : chargé de clientèle, urgence ou rachat. Le serveur décide
 * si elle va hors programme (année en cours ou figée) ou dans la programmation à ajuster.
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { toast } from "sonner";

import { Segments } from "@/components/commun/Segments";
import PspAdressePanel from "@/components/preparation-psp/PspAdressePanel";
import PspCorpsEtatSelect from "@/components/preparation-psp/PspCorpsEtatSelect";
import { useAnneesFigees } from "@/components/preparation-psp/useAnneesFigees";
import { useRecherchePatrimoine } from "@/components/preparation-psp/useRecherchePatrimoine";
import { useReferentielCorpsEtats } from "@/components/preparation-psp/useReferentielCorpsEtats";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { messageErreur } from "@/lib/erreurs";
import { TYPES_DEMANDE, demandeHorsProgramme, type TypeDemande } from "@/lib/psp/annees.figees";
import { PSP_ANNEES, construirePerimetresDepuisSaisie } from "@/lib/psp/prep";
import { construireReferencePatrimoine } from "@/lib/psp/prep.data";
import { getPspReferencePatrimoine } from "@/lib/psp/prep.data.functions";
import { creerDemandeTravaux } from "@/lib/psp/prep.supabase.functions";
import { extraireCodeCorpsEtat } from "@/lib/psp/prep.v7";
import { exerciceCourant } from "@/lib/dates";

export default function NouvelleDemandeDialog({
  exercice,
  onClose,
  surCreee,
}: {
  exercice: number;
  onClose: () => void;
  surCreee: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const refFn = useServerFn(getPspReferencePatrimoine);
  const creerFn = useServerFn(creerDemandeTravaux);
  const { data: brut } = useQuery({
    queryKey: ["psp-reference-patrimoine"],
    queryFn: () => refFn(),
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });
  const reference = useMemo(
    () =>
      brut
        ? construireReferencePatrimoine(
            brut.tranches,
            brut.lots,
            brut.commandes,
            brut.chargesClientele,
          )
        : null,
    [brut],
  );
  const rec = useRecherchePatrimoine({ reference });
  const { categorieDe } = useReferentielCorpsEtats();
  const figees = useAnneesFigees();

  const enCours = exerciceCourant();
  const annees = useMemo(
    () =>
      [...new Set([enCours, exercice, ...PSP_ANNEES])]
        .filter((a) => a >= enCours)
        .sort((a, b) => a - b),
    [enCours, exercice],
  );
  const [type, setType] = useState<TypeDemande>("charge_clientele");
  const [annee, setAnnee] = useState(Math.max(exercice, enCours));
  const [corpsEtat, setCorpsEtat] = useState("");
  const [travaux, setTravaux] = useState("");
  const [montant, setMontant] = useState("");
  const [demandeur, setDemandeur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const horsProgramme = demandeHorsProgramme(annee, enCours, [...figees]);
  const valide =
    Boolean(rec.tranche) && !rec.conflit && corpsEtat !== "" && travaux.trim().length >= 3;

  const enregistrer = async () => {
    if (!rec.tranche || !valide || envoi) return;
    setEnvoi(true);
    try {
      const r = await creerFn({
        data: {
          type,
          trancheCode: rec.tranche,
          categorie: categorieDe(corpsEtat),
          corpsEtatCode: extraireCodeCorpsEtat(corpsEtat),
          corpsEtat,
          natureTravaux: travaux.trim(),
          annee,
          montant: Number(montant) || 0,
          demandeur: demandeur.trim(),
          perimetres: construirePerimetresDepuisSaisie(rec.perimetres),
        },
      });
      if (r.doublon) {
        toast.error(`Ces travaux existent déjà sur la tranche ${rec.tranche} en ${annee}.`);
        return;
      }
      toast.success(
        r.horsProgramme
          ? `Demande ajoutée en ${annee}, hors programme.`
          : `Demande ajoutée à la programmation ${annee}.`,
      );
      await queryClient.invalidateQueries({ queryKey: ["psp-brouillon-supabase"] });
      await surCreee();
      onClose();
    } catch (e) {
      toast.error(`Demande non enregistrée. ${messageErreur(e).texte}`);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] w-[min(94vw,620px)] overflow-y-auto sm:max-w-[620px]">
        <DialogHeader>
          <DialogTitle>Nouvelle demande</DialogTitle>
          <DialogDescription>
            {horsProgramme
              ? `Elle sera suivie en ${annee}, hors programme. La programmation ne bouge pas.`
              : `Elle rejoint la programmation ${annee}, que vous pouvez encore ajuster.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Segments
            label="Origine de la demande"
            valeur={type}
            surChange={setType}
            options={[
              { valeur: "charge_clientele", label: "Chargé de clientèle" },
              { valeur: "urgence", label: "Urgence" },
              { valeur: "rachat", label: "Rachat" },
            ]}
          />

          <div className="space-y-1">
            <Label htmlFor="demande-lieu">Tranche ou logement</Label>
            {rec.tranche ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
                <span className="font-semibold">
                  {rec.tranche}
                  {rec.referenceTranche?.localite ? `, ${rec.referenceTranche.localite}` : ""}
                </span>
                <button
                  type="button"
                  onClick={rec.effacerTranche}
                  aria-label="Changer de tranche"
                  className="cursor-pointer text-muted-foreground hover:text-destructive"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <>
                <Input
                  id="demande-lieu"
                  autoComplete="off"
                  value={rec.searchQuery}
                  onChange={(e) => rec.setSearchQuery(e.target.value)}
                  placeholder="Numéro de tranche, ville, ER ou locataire"
                />
                {rec.sugTranches.length > 0 || rec.sugLotsVisibles.length > 0 ? (
                  <ul className="max-h-44 overflow-auto rounded-lg border p-1 text-sm">
                    {rec.sugTranches.map((t) => (
                      <li key={t.code}>
                        <Suggestion
                          titre={t.code}
                          detail={t.localite ?? t.libelle}
                          surClic={() => rec.choisirTranche(t.code)}
                        />
                      </li>
                    ))}
                    {rec.sugLotsVisibles.map((l) => (
                      <li key={l.id}>
                        <Suggestion
                          titre={l.code_patrimoine}
                          detail={[l.locataire_nom, l.adresse].filter(Boolean).join(" · ")}
                          surClic={() => rec.choisirLotGlobal(l)}
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {rec.alerteTranche ? (
                  <p className="text-xs text-warning-text">{rec.alerteTranche}</p>
                ) : null}
              </>
            )}
            {rec.tranche ? <PspAdressePanel rec={rec} /> : null}
            {rec.conflit ? <p className="text-xs text-destructive">{rec.conflit}</p> : null}
          </div>

          <div className="space-y-1">
            <Label>Corps d'état</Label>
            <PspCorpsEtatSelect value={corpsEtat} onValueChange={setCorpsEtat} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="demande-travaux">Travaux demandés</Label>
            <Textarea
              id="demande-travaux"
              rows={2}
              value={travaux}
              onChange={(e) => setTravaux(e.target.value)}
              placeholder="Ex. remplacement de la chaudière"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="demande-annee">Année</Label>
              <Select value={String(annee)} onValueChange={(v) => setAnnee(Number(v))}>
                <SelectTrigger id="demande-annee">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {annees.map((a) => (
                    <SelectItem key={a} value={String(a)}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="demande-montant">Montant estimé (€)</Label>
              <Input
                id="demande-montant"
                inputMode="numeric"
                value={montant}
                onChange={(e) => setMontant(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="Facultatif"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="demande-par">Demandé par</Label>
              <Input
                id="demande-par"
                maxLength={120}
                value={demandeur}
                onChange={(e) => setDemandeur(e.target.value)}
                placeholder="Facultatif"
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button disabled={!valide || envoi} onClick={() => void enregistrer()}>
            {envoi ? "Enregistrement…" : `Ajouter : ${TYPES_DEMANDE[type].toLowerCase()}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Suggestion({
  titre,
  detail,
  surClic,
}: {
  titre: string;
  detail: string | null;
  surClic: () => void;
}) {
  return (
    <button
      type="button"
      onClick={surClic}
      className="flex w-full cursor-pointer justify-between gap-3 rounded px-2 py-1.5 text-left hover:bg-accent"
    >
      <span className="font-semibold">{titre}</span>
      <span className="truncate text-muted-foreground">{detail}</span>
    </button>
  );
}
