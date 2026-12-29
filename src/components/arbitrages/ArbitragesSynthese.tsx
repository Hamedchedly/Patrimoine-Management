import { CarteChiffre } from "@/components/commun/Indicateurs";
import PspSecteurBadge from "@/components/preparation-psp/PspSecteurBadge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { money0 } from "@/lib/formats";
import {
  CATEGORIES_ARBITRAGE,
  CHOIX,
  CHOIX_LABELS,
  syntheseBudget,
  totalMontants,
  type ArbitrageLigne,
  type ArbitrageSecurite,
  type BudgetsArbitrage,
} from "@/lib/psp/arbitrages";
import { ANNEES_PSP_OFFICIEL } from "@/lib/psp/prep";
import { cn } from "@/lib/utils";

const LIBELLES = { GT: "Gros travaux", GE: "Gros entretien", CP: "Composants" } as const;

export default function ArbitragesSynthese({
  lignes,
  securite,
  budgets,
  enveloppes,
}: {
  lignes: ArbitrageLigne[];
  securite: ArbitrageSecurite[];
  budgets: BudgetsArbitrage;
  enveloppes: BudgetsArbitrage | null;
}) {
  const synthese = syntheseBudget(lignes, securite, budgets);
  const enveloppesDifferentes = enveloppes
    ? CATEGORIES_ARBITRAGE.flatMap((c) =>
        ANNEES_PSP_OFFICIEL.flatMap((annee, i) =>
          enveloppes[c][i] !== budgets[c][i]
            ? [`${c} ${annee} : ${money0(enveloppes[c][i])} au lieu de ${money0(budgets[c][i])}`]
            : [],
        ),
      )
    : [];
  const sansDecision = lignes.filter((l) => l.choix === null).length;

  const total = (cle: "budget" | "retenu" | "ecart") =>
    synthese.reduce((n, s) => n + totalMontants(s[cle]), 0);
  const ecart = total("ecart");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CarteChiffre label="Budget sur 5 ans" valeur={money0(total("budget"))} />
        <CarteChiffre label="Retenu après arbitrage" valeur={money0(total("retenu"))} />
        <CarteChiffre
          label="Écart au budget"
          valeur={`${ecart > 0 ? "+" : ""}${money0(ecart)}`}
          ton={ecart > 0 ? "danger" : "succes"}
        />
        <CarteChiffre
          label="Opérations décidées"
          valeur={`${lignes.length - sansDecision} sur ${lignes.length}`}
          ton={sansDecision ? "alerte" : "succes"}
        />
      </div>
      <p className="text-sm">
        {CHOIX.map((c) => ({ c, n: lignes.filter((l) => l.choix === c).length }))
          .filter(({ n }) => n > 0)
          .map(({ c, n }) => `${CHOIX_LABELS[c]} : ${n}`)
          .join(" · ")}
        {sansDecision ? ` · Sans décision : ${sansDecision}` : ""}
      </p>
      {enveloppesDifferentes.length > 0 ? (
        <div className="rounded-md border border-warning/40 bg-warning/15 p-3 text-sm text-warning-text">
          <p className="font-semibold">
            Les enveloppes de la Préparation PSP ne sont pas celles de l'arbitrage
          </p>
          <p>{enveloppesDifferentes.join(" · ")}</p>
        </div>
      ) : null}
      {synthese.map((s) => (
        <section key={s.categorie} className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <PspSecteurBadge categorie={s.categorie} />
            {LIBELLES[s.categorie]}
          </h2>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead />
                  {ANNEES_PSP_OFFICIEL.map((a) => (
                    <TableHead key={a} className="text-right">
                      {a}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <Rangee libelle="Programmation fournie" valeurs={s.fourni} />
                <Rangee libelle="Budget" valeurs={s.budget} />
                <Rangee libelle="Retenu après arbitrage" valeurs={s.retenu} fort />
                <TableRow>
                  <TableCell>Écart au budget</TableCell>
                  {[...s.ecart, totalMontants(s.ecart)].map((v, i) => (
                    <TableCell
                      key={i}
                      className={cn(
                        "tabnum whitespace-nowrap text-right font-semibold",
                        v > 0 ? "text-destructive" : v < 0 ? "text-warning-text" : "text-success",
                      )}
                    >
                      {v > 0 ? "+" : ""}
                      {money0(v)}
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </section>
      ))}
    </div>
  );
}

function Rangee({
  libelle,
  valeurs,
  fort,
}: {
  libelle: string;
  valeurs: number[];
  fort?: boolean;
}) {
  return (
    <TableRow className={fort ? "font-semibold" : undefined}>
      <TableCell className="min-w-44">{libelle}</TableCell>
      {[...valeurs, totalMontants(valeurs)].map((v, i) => (
        <TableCell key={i} className="tabnum whitespace-nowrap text-right">
          {money0(v)}
        </TableCell>
      ))}
    </TableRow>
  );
}
