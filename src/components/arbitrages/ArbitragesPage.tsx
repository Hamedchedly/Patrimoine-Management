/**
 * V9.1 — ARBITRAGES de la programmation PSP (page « Arbitrages »).
 * Budget retenu, décisions par opération, constats de sécurité, écarts avec la
 * Préparation PSP (lecture seule) et journal.
 */
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import ArbitrageDecisionDialog from "@/components/arbitrages/ArbitrageDecisionDialog";
import ArbitragesEcarts from "@/components/arbitrages/ArbitragesEcarts";
import ArbitragesOperations from "@/components/arbitrages/ArbitragesOperations";
import ArbitragesSynthese from "@/components/arbitrages/ArbitragesSynthese";
import PageHeader from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { money0 } from "@/lib/formats";
import {
  comparerAvecPsp,
  fichierArbitragesSchema,
  securiteProgrammee,
  type ArbitrageLigne,
} from "@/lib/psp/arbitrages";
import { getArbitrages, importerArbitrages } from "@/lib/psp/arbitrages.functions";

const CLE = ["psp-arbitrages"] as const;
const dateHeure = (iso: string): string =>
  new Date(iso).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  });

export default function ArbitragesPage() {
  const queryClient = useQueryClient();
  const lire = useServerFn(getArbitrages);
  const importer = useServerFn(importerArbitrages);
  const { data, isPending, error, refetch } = useQuery({ queryKey: CLE, queryFn: () => lire() });
  const [edition, setEdition] = useState<ArbitrageLigne | null>(null);
  const [importEnCours, setImportEnCours] = useState(false);
  const fichierRef = useRef<HTMLInputElement>(null);
  const ecarts = useMemo(() => (data?.psp ? comparerAvecPsp(data.lignes, data.psp) : null), [data]);
  const nbEcarts = ecarts?.filter((e) => e.statut !== "identique").length ?? 0;

  const lireFichier = async (fichier: File) => {
    setImportEnCours(true);
    try {
      let brut: unknown;
      try {
        brut = JSON.parse(await fichier.text());
      } catch {
        throw new Error("Ce fichier n'est pas un fichier d'arbitrages (.json).");
      }
      const lu = fichierArbitragesSchema.safeParse(brut);
      if (!lu.success) {
        const p = lu.error.issues[0];
        throw new Error(
          `Fichier non conforme (${p?.path.join(" › ") || "racine"} : ${p?.message})`,
        );
      }
      const r = await importer({ data: lu.data });
      await queryClient.invalidateQueries({ queryKey: CLE });
      toast.success(
        `${r.lignes} opération(s) importée(s)` +
          (r.dejaPresentes
            ? `, ${r.dejaPresentes} déjà présente(s) et laissée(s) telles quelles`
            : ""),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import impossible");
    } finally {
      setImportEnCours(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-12 text-foreground">
      <main className="mx-auto max-w-[2200px] space-y-4 px-4 pt-6 sm:px-6">
        <PageHeader
          title="Arbitrages 2027-2031"
          subtitle="Décisions prises sur la programmation du secteur. Une décision enregistrée ici ne modifie pas la Préparation PSP."
        >
          {data?.disponible ? (
            <>
              <input
                ref={fichierRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                aria-label="Fichier d'arbitrages"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void lireFichier(f);
                }}
              />
              <Button
                variant={data.lignes.length ? "outline" : "default"}
                size="sm"
                disabled={importEnCours}
                onClick={() => fichierRef.current?.click()}
              >
                {importEnCours ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                Importer les arbitrages
              </Button>
            </>
          ) : null}
        </PageHeader>

        {isPending ? (
          <Message titre="Chargement des arbitrages…" />
        ) : error ? (
          <Message titre="Impossible de lire les arbitrages" detail={error.message}>
            <Button className="mt-4" onClick={() => void refetch()}>
              Réessayer
            </Button>
          </Message>
        ) : !data.disponible ? (
          <Message
            titre="Les tables des arbitrages n'existent pas encore"
            detail="Appliquez la migration supabase/migrations/20261222_psp_arbitrages.sql, puis rechargez la page."
          />
        ) : data.lignes.length === 0 ? (
          <Message
            titre="Aucun arbitrage enregistré"
            detail="Importez le fichier d'arbitrages (.json) pour remplir cet écran."
          />
        ) : (
          <Tabs defaultValue="synthese">
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="synthese">Synthèse</TabsTrigger>
              <TabsTrigger value="operations">Opérations ({data.lignes.length})</TabsTrigger>
              <TabsTrigger value="ecarts">Écarts avec la PSP ({nbEcarts})</TabsTrigger>
              <TabsTrigger value="securite">Sécurité ({data.securite.length})</TabsTrigger>
              <TabsTrigger value="journal">Journal</TabsTrigger>
            </TabsList>
            <TabsContent value="synthese">
              <ArbitragesSynthese
                lignes={data.lignes}
                securite={data.securite}
                budgets={data.budgets}
                enveloppes={data.enveloppes}
              />
            </TabsContent>
            <TabsContent value="operations">
              <ArbitragesOperations lignes={data.lignes} onOuvrir={setEdition} />
            </TabsContent>
            <TabsContent value="ecarts">
              <ArbitragesEcarts ecarts={ecarts} />
            </TabsContent>
            <TabsContent value="securite">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tranche</TableHead>
                    <TableHead>Constat</TableHead>
                    <TableHead>Suite donnée</TableHead>
                    <TableHead>Commentaire</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.securite.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="whitespace-nowrap align-top font-mono text-xs">
                        {s.tranche_code}
                        <span className="block font-sans text-muted-foreground">{s.ville}</span>
                      </TableCell>
                      <TableCell className="align-top">
                        {s.constat}
                        <span className="block text-xs text-muted-foreground">
                          {[s.action, s.porteur].filter(Boolean).join(" · ")}
                        </span>
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge variant={s.statut ? "secondary" : "destructive"}>
                          {s.statut ?? "sans réponse"}
                        </Badge>
                        {securiteProgrammee(s) ? (
                          <span className="mt-1 block text-xs">
                            {s.categorie} {s.annee} · {money0(Number(s.montant))}, compté dans le
                            budget
                          </span>
                        ) : null}
                        {s.destinataire ? (
                          <span className="mt-1 block text-xs">à {s.destinataire}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="align-top text-xs">
                        {s.commentaire || s.question}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>
            <TabsContent value="journal">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Objet</TableHead>
                    <TableHead>Décision</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.journal.map((j) => (
                    <TableRow key={j.id}>
                      <TableCell className="whitespace-nowrap align-top text-xs">
                        {dateHeure(j.survenu_le)}
                      </TableCell>
                      <TableCell className="align-top">{j.objet}</TableCell>
                      <TableCell className="align-top text-xs">{j.detail}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        )}
      </main>
      {edition ? (
        <ArbitrageDecisionDialog
          key={edition.id}
          ligne={edition}
          onFermer={() => setEdition(null)}
          onEnregistre={() => queryClient.invalidateQueries({ queryKey: CLE })}
        />
      ) : null}
    </div>
  );
}

function Message({
  titre,
  detail,
  children,
}: {
  titre: string;
  detail?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <p className="text-lg font-black">{titre}</p>
      {detail ? <p className="mt-1 text-sm text-muted-foreground">{detail}</p> : null}
      {children}
    </div>
  );
}
