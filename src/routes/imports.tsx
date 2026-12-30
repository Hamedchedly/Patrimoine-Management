/** Un seul endroit pour déposer n'importe quel export : le site reconnaît le fichier. */
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";

import PageHeader from "@/components/PageHeader";
import ZoneImport from "@/components/imports/ZoneImport";
import { detecterType, garderFichier, TYPES_FICHIER } from "@/lib/imports/detecter";
import { chargerXlsx } from "@/lib/xlsx";

export const Route = createFileRoute("/imports")({
  head: () => ({ meta: [{ title: "Déposer un fichier · Patrimoine S11" }] }),
  component: ImportsPage,
});

function ImportsPage() {
  const navigate = useNavigate();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const deposer = async (fichier: File) => {
    setOccupe(true);
    setErreur(null);
    try {
      const XLSX = await chargerXlsx();
      const classeur = XLSX.read(await fichier.arrayBuffer(), { sheetRows: 10 });
      const lignes = classeur.SheetNames.flatMap((n) =>
        XLSX.utils.sheet_to_json<unknown[]>(classeur.Sheets[n]!, { header: 1, defval: null }),
      );
      const type = detecterType(lignes);
      if (!type) {
        setErreur(
          "Ce fichier n'est pas reconnu. Les exports acceptés sont listés sous la zone de dépôt.",
        );
        return;
      }
      garderFichier(fichier);
      await navigate({ to: TYPES_FICHIER[type].page });
    } catch {
      setErreur("Ce fichier ne peut pas être lu. Déposez un export Excel (.xlsx ou .xls).");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Déposer un fichier"
        subtitle="Le site reconnaît l'export et ouvre le bon import. Vous gardez la main avant tout enregistrement."
      />
      <main className="w-full space-y-4 px-4 py-6 sm:px-6">
        <ZoneImport
          aide="N'importe lequel de vos exports Excel"
          etapes={["Déposer le fichier", "Le site le reconnaît", "Vérifier puis lancer"]}
          occupe={occupe}
          surFichier={(f) => void deposer(f)}
        />
        {erreur ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {erreur}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Reconnus :{" "}
          {Object.values(TYPES_FICHIER).map((t, i) => (
            <span key={t.page}>
              {i ? ", " : ""}
              <Link to={t.page} className="underline underline-offset-2 hover:text-foreground">
                {t.label}
              </Link>
            </span>
          ))}
          .
        </p>
      </main>
    </div>
  );
}
