import { useEffect, useState } from "react";
import { TileLayer } from "react-leaflet";

/** Délai au-delà duquel on prévient que le fond de carte n'arrive pas. */
const DELAI_MAX_MS = 8000;

/**
 * Fond OpenStreetMap commun. Si aucune image n'arrive dans le délai, un message le dit :
 * les repères restent utilisables, l'écran ne reste jamais gris sans explication.
 */
export default function FondDeCarte() {
  const [etat, setEtat] = useState<"attente" | "ok" | "absent">("attente");
  useEffect(() => {
    if (etat !== "attente") return;
    const t = window.setTimeout(() => setEtat("absent"), DELAI_MAX_MS);
    return () => window.clearTimeout(t);
  }, [etat]);

  return (
    <>
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        eventHandlers={{ tileload: () => setEtat("ok") }}
      />
      {etat === "absent" ? (
        <p
          role="status"
          className="absolute right-3 top-3 z-[1000] max-w-64 rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground"
        >
          Le fond de carte ne s'affiche pas. Les repères restent utilisables.
        </p>
      ) : null}
    </>
  );
}
