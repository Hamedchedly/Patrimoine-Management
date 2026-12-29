/**
 * Vue « Devis reçus » : devis lus dans les mails par l'agent, à valider un par un.
 * Rien n'est rattaché à une opération sans clic.
 */
import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Inbox, Upload } from "lucide-react";
import { toast } from "sonner";

import { EtatVide } from "@/components/commun/Etats";
import { useActionPreparation } from "@/components/operations/AvantTravaux";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { money0 } from "@/lib/formats";
import {
  ignorerDevisRecu,
  importerDevisRecus,
  validerDevisRecu,
} from "@/lib/psp/chantier.functions";
import {
  demandeOuverte,
  fichierDevisRecusSchema,
  proposerOperations,
  type DevisRecu,
  type OperationCandidate,
} from "@/lib/psp/devis.recus";

const dateFr = (v: string | null) => v?.slice(0, 10).split("-").reverse().join("/");

export default function DevisRecus({
  devis,
  operations,
  surChangement,
}: {
  devis: DevisRecu[];
  operations: OperationCandidate[];
  surChangement: () => Promise<void>;
}) {
  const importer = useServerFn(importerDevisRecus);
  const { agir, enCours } = useActionPreparation();
  const fichierRef = useRef<HTMLInputElement>(null);

  const lireFichier = (f: File) =>
    agir(async () => {
      let brut: unknown;
      try {
        brut = JSON.parse(await f.text());
      } catch {
        throw new Error("Ce fichier n'est pas un fichier de devis reçus (.json).");
      }
      const lu = fichierDevisRecusSchema.safeParse(brut);
      if (!lu.success) {
        const p = lu.error.issues[0];
        throw new Error(`Fichier non conforme (${p?.path.join(" › ")} : ${p?.message})`);
      }
      const r = await importer({ data: lu.data.devis });
      toast.success(`${r.crees} devis ajoutés, ${r.dejaConnus} déjà connus.`);
    });

  const boutonImport = (
    <>
      <input
        ref={fichierRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Fichier de devis reçus"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void lireFichier(f);
        }}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={enCours}
        onClick={() => fichierRef.current?.click()}
      >
        <Upload className="size-4" /> Importer un fichier de l'agent
      </Button>
    </>
  );
  if (devis.length === 0)
    return (
      <EtatVide
        icone={Inbox}
        titre="Aucun devis à valider"
        texte="Les devis que l'agent mail repère dans votre boîte arrivent ici. Vous les validez avant qu'ils soient rattachés à une opération."
        action={boutonImport}
      />
    );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Devis lus dans vos mails. Vérifiez l'opération et le montant, puis enregistrez.
        </p>
        {boutonImport}
      </div>
      <ul className="space-y-3">
        {devis.map((d) => (
          <CarteDevisRecu
            key={d.id}
            devis={d}
            operations={operations}
            surChangement={surChangement}
          />
        ))}
      </ul>
    </div>
  );
}

function CarteDevisRecu({
  devis,
  operations,
  surChangement,
}: {
  devis: DevisRecu;
  operations: OperationCandidate[];
  surChangement: () => Promise<void>;
}) {
  const valider = useServerFn(validerDevisRecu);
  const ignorer = useServerFn(ignorerDevisRecu);
  const { agir, enCours } = useActionPreparation();
  const propositions = useMemo(() => proposerOperations(devis, operations), [devis, operations]);
  const sure = propositions.find((p) => p.sure);
  const [choix, setChoix] = useState<string | null>(null);
  const opId = choix ?? sure?.operation.id ?? "";
  const [montant, setMontant] = useState(String(devis.montant_ttc ?? devis.montant_ht ?? ""));
  const operation = operations.find((o) => o.id === opId);
  const demande = operation ? demandeOuverte(operation, devis.entreprise) : null;
  const valeur = montant.trim() === "" ? null : Number(montant.replace(",", "."));
  const montantValide = valeur === null || (Number.isFinite(valeur) && valeur > 0);

  // Propositions d'abord, puis toutes les autres opérations de l'exercice.
  const proposees = new Set(propositions.map((p) => p.operation.id));
  const autres = operations.filter((o) => !proposees.has(o.id));
  const libelle = (o: OperationCandidate) =>
    `${o.tranche} · ${(o.nature ?? "Sans description").slice(0, 80)}`;

  return (
    <li className="grid gap-4 rounded-xl border bg-card p-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-1 text-sm">
        <p className="font-semibold">{devis.entreprise}</p>
        <p className="tabnum">
          {[
            devis.montant_ht != null && `${money0(devis.montant_ht)} HT`,
            devis.montant_ttc != null && `${money0(devis.montant_ttc)} TTC`,
          ]
            .filter(Boolean)
            .join(" · ") || "Montant non lu dans le mail"}
          {devis.numero_devis ? ` · devis n° ${devis.numero_devis}` : ""}
        </p>
        <p>{[devis.travaux, devis.adresse].filter(Boolean).join(", ")}</p>
        {devis.resume ? <p className="text-muted-foreground">{devis.resume}</p> : null}
        <p className="break-words text-xs text-muted-foreground">
          {[
            devis.recu_le && `Reçu le ${dateFr(devis.recu_le)}`,
            devis.expediteur,
            devis.objet && `« ${devis.objet} »`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="space-y-2 text-sm">
        <Select value={opId} onValueChange={setChoix}>
          <SelectTrigger aria-label="Opération concernée" className="w-full [&>span]:truncate">
            <SelectValue placeholder="Choisir l'opération" />
          </SelectTrigger>
          <SelectContent className="max-w-[90vw]">
            {propositions.map((p) => (
              <SelectItem key={p.operation.id} value={p.operation.id}>
                {libelle(p.operation)} ({p.motif})
              </SelectItem>
            ))}
            {autres.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {libelle(o)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {!operation
            ? "Aucune correspondance certaine : choisissez l'opération."
            : demande
              ? "Complète la demande envoyée à cette entreprise."
              : "Aucune demande en attente pour cette entreprise : un nouveau devis sera ajouté."}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted-foreground">
            Montant à enregistrer (€
            {devis.montant_ttc != null ? " TTC" : devis.montant_ht != null ? " HT" : ""})
            <Input
              inputMode="decimal"
              value={montant}
              aria-invalid={!montantValide}
              onChange={(e) => setMontant(e.target.value)}
              className="tabnum mt-1 h-9 w-36"
            />
          </label>
          <Button
            disabled={enCours || !operation || !montantValide}
            onClick={() =>
              void agir(async () => {
                await valider({
                  data: { id: devis.id, pspLigneId: opId, devisId: demande, montant: valeur },
                });
                await surChangement();
              }, "Devis enregistré.")
            }
          >
            Enregistrer le devis
          </Button>
          <Button
            variant="ghost"
            disabled={enCours}
            onClick={() =>
              void agir(async () => {
                await ignorer({ data: { id: devis.id, ignorer: true } });
                toast("Devis ignoré.", {
                  action: {
                    label: "Annuler",
                    onClick: () =>
                      void agir(() => ignorer({ data: { id: devis.id, ignorer: false } })),
                  },
                });
              })
            }
          >
            Ignorer
          </Button>
        </div>
      </div>
    </li>
  );
}
