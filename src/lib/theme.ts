/** Thème clair ou sombre, gardé dans le navigateur. Clair tant que rien n'est choisi. */
import { useSyncExternalStore } from "react";

const CLE = "patrimoine:theme";

/** Exécuté dans l'en-tête, avant le premier affichage, pour éviter un éclair blanc. */
export const SCRIPT_THEME = `try{if(localStorage.getItem("${CLE}")==="sombre")document.documentElement.classList.add("dark")}catch{}`;

const abonner = (surChangement: () => void) => {
  const observateur = new MutationObserver(surChangement);
  observateur.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observateur.disconnect();
};
const estSombre = () => document.documentElement.classList.contains("dark");

export const useSombre = () => useSyncExternalStore(abonner, estSombre, () => false);

export function basculerTheme() {
  const sombre = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem(CLE, sombre ? "sombre" : "clair");
  } catch {
    // Stockage refusé : le thème vaut pour cette visite.
  }
}
