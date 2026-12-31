/** En-têtes de tableau triables : une colonne, ou plusieurs tris réunis dans la même cellule. */
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import { cn } from "@/lib/utils";

export type Tri = { key: string; direction: "asc" | "desc" } | null;

export function BoutonTri({
  cle,
  tri,
  surTri,
  droite = false,
  children,
}: {
  cle: string;
  tri: Tri;
  surTri: (cle: string) => void;
  droite?: boolean;
  children: ReactNode;
}) {
  const actif = tri?.key === cle;
  const Icone = tri?.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => surTri(cle)}
      className={cn(
        "flex cursor-pointer items-center gap-1 whitespace-nowrap hover:text-foreground",
        droite && "ml-auto",
        actif && "text-foreground",
      )}
    >
      {children}
      {actif ? <Icone className="size-3" /> : null}
    </button>
  );
}

const sensTri = (tri: Tri, cles: string[]) =>
  tri && cles.includes(tri.key)
    ? tri.direction === "asc"
      ? ("ascending" as const)
      : ("descending" as const)
    : ("none" as const);

export function EnTeteTri(props: Parameters<typeof BoutonTri>[0]) {
  return (
    <th aria-sort={sensTri(props.tri, [props.cle])}>
      <BoutonTri {...props} />
    </th>
  );
}

/** Une cellule qui porte plusieurs informations garde le tri de chacune. */
export function EnTeteTris({
  tris,
  tri,
  surTri,
  className,
}: {
  tris: { cle: string; label: string }[];
  tri: Tri;
  surTri: (cle: string) => void;
  className?: string;
}) {
  return (
    <th
      className={className}
      aria-sort={sensTri(
        tri,
        tris.map((t) => t.cle),
      )}
    >
      <span className="flex flex-wrap gap-x-3">
        {tris.map((t) => (
          <BoutonTri key={t.cle} cle={t.cle} tri={tri} surTri={surTri}>
            {t.label}
          </BoutonTri>
        ))}
      </span>
    </th>
  );
}
