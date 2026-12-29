/**
 * Accès au site par code partagé (SEC-02), sans dépendance à un service externe.
 *
 * Actif UNIQUEMENT si la variable d'environnement `SITE_ACCESS_CODE` est définie : sans
 * elle, le site se comporte comme avant. Le cookie contient une date d'expiration signée ;
 * changer le code invalide donc toutes les sessions.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_ACCES = "patrimoine_acces";
export const CHEMIN_ACCES = "/acces";
const DUREE_S = 60 * 60 * 24 * 30;

const signer = (contenu: string, code: string) =>
  createHmac("sha256", code).update(contenu).digest("hex");

const egal = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export const codeValide = (saisi: string, code: string) => egal(saisi.trim(), code.trim());

export function creerJeton(code: string, maintenant = Date.now()): string {
  const expire = String(Math.floor(maintenant / 1000) + DUREE_S);
  return `${expire}.${signer(expire, code)}`;
}

export function jetonValide(
  jeton: string | null | undefined,
  code: string,
  maintenant = Date.now(),
): boolean {
  const [expire, signature] = (jeton ?? "").split(".");
  if (!expire || !signature || !/^\d+$/.test(expire)) return false;
  return Number(expire) * 1000 > maintenant && egal(signature, signer(expire, code));
}

export function lireCookie(entete: string | null, nom: string): string | null {
  for (const morceau of (entete ?? "").split(";")) {
    const i = morceau.indexOf("=");
    if (i > 0 && morceau.slice(0, i).trim() === nom) return morceau.slice(i + 1).trim();
  }
  return null;
}

/** Retour après connexion : chemin interne seulement (jamais un autre site). */
export const cheminInterne = (suite: string | null | undefined): string =>
  suite && /^\/(?![/\\])[^\s\\]*$/.test(suite) ? suite : "/";

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const page = (suite: string, erreur: boolean) => `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Accès au site Patrimoine</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <style>
      body { font: 16px/1.5 system-ui, sans-serif; background: #f6f8fa; color: #1b2733; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1rem; box-sizing: border-box; }
      form { background: #fff; border: 1px solid #dbe2e8; border-radius: 12px; padding: 1.5rem; width: 100%; max-width: 22rem; box-sizing: border-box; }
      h1 { font-size: 1.15rem; margin: 0 0 1rem; }
      label { display: block; font-size: .875rem; margin-bottom: .35rem; }
      input, button { width: 100%; box-sizing: border-box; font: inherit; padding: .6rem .75rem; border-radius: 8px; }
      input { border: 1px solid #b8c4ce; }
      button { margin-top: 1rem; border: 0; background: #17608a; color: #fff; font-weight: 600; cursor: pointer; }
      .erreur { color: #a3211b; font-size: .875rem; margin: .5rem 0 0; }
    </style>
  </head>
  <body>
    <form method="post" action="${CHEMIN_ACCES}">
      <h1>Patrimoine S11</h1>
      <input type="hidden" name="suite" value="${echapper(suite)}" />
      <label for="code">Code d'accès</label>
      <input id="code" name="code" type="password" autocomplete="current-password" required autofocus />
      ${erreur ? '<p class="erreur" role="alert">Ce code ne correspond pas. Vérifiez-le puis réessayez.</p>' : ""}
      <button type="submit">Ouvrir le site</button>
    </form>
  </body>
</html>`;

const reponsePage = (suite: string, statut: number, erreur = false) =>
  new Response(page(suite, erreur), {
    status: statut,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });

/** Réponse à renvoyer à la place du site, ou `null` si la requête peut continuer. */
export async function controlerAcces(
  request: Request,
  type: "serverFn" | "router",
): Promise<Response | null> {
  const code = process.env["SITE_ACCESS_CODE"]?.trim();
  const url = new URL(request.url);

  if (!code) {
    return url.pathname === CHEMIN_ACCES
      ? new Response(null, { status: 303, headers: { location: "/" } })
      : null;
  }

  if (url.pathname === CHEMIN_ACCES && request.method === "POST") {
    const formulaire = await request.formData();
    const suite = cheminInterne(String(formulaire.get("suite") ?? "/"));
    if (!codeValide(String(formulaire.get("code") ?? ""), code)) {
      // Ralentit les essais successifs.
      await new Promise((r) => setTimeout(r, 800));
      return reponsePage(suite, 401, true);
    }
    const securise = url.protocol === "https:" || process.env["VERCEL"] ? "; Secure" : "";
    return new Response(null, {
      status: 303,
      headers: {
        location: suite,
        "set-cookie": `${COOKIE_ACCES}=${creerJeton(code)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DUREE_S}${securise}`,
      },
    });
  }

  if (jetonValide(lireCookie(request.headers.get("cookie"), COOKIE_ACCES), code)) {
    return url.pathname === CHEMIN_ACCES
      ? new Response(null, { status: 303, headers: { location: "/" } })
      : null;
  }
  if (type === "serverFn") {
    return new Response(JSON.stringify({ message: "ACCES_REFUSE" }), {
      status: 401,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  const suite = url.pathname === CHEMIN_ACCES ? "/" : url.pathname + url.search;
  return reponsePage(cheminInterne(suite), 401);
}
