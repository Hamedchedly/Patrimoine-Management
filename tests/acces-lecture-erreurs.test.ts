import assert from "node:assert/strict";
import test from "node:test";

import {
  COOKIE_ACCES,
  cheminInterne,
  codeValide,
  controlerAcces,
  creerJeton,
  jetonValide,
  lireCookie,
} from "../src/lib/acces.ts";
import { messageErreur } from "../src/lib/erreurs.ts";
import { TAILLE_PAGE, nettoyerRecherche, toutLire } from "../src/lib/lecture.ts";

test("le jeton d'accès expire, se signe avec le code et résiste aux retouches", () => {
  const jeton = creerJeton("abc", 0);
  assert.ok(jetonValide(jeton, "abc", 1000));
  assert.ok(!jetonValide(jeton, "autre", 1000), "un nouveau code invalide les anciens accès");
  assert.ok(!jetonValide(jeton, "abc", 31 * 24 * 3600 * 1000), "expiré après 30 jours");
  assert.ok(!jetonValide(`9${jeton}`, "abc", 1000), "date retouchée");
  assert.ok(!jetonValide(null, "abc"));
  assert.ok(codeValide(" abc ", "abc"));
  assert.ok(!codeValide("ab", "abc"));
});

test("retour après connexion : jamais vers un autre site", () => {
  assert.equal(cheminInterne("/operations?annee=2026"), "/operations?annee=2026");
  for (const s of ["//pirate.fr", "https://pirate.fr", "/\\pirate.fr", "", null])
    assert.equal(cheminInterne(s), "/");
  assert.equal(lireCookie("a=1; patrimoine_acces=x.y", COOKIE_ACCES), "x.y");
});

test("contrôle d'accès : inactif sans variable, sinon bloque pages et fonctions", async () => {
  const req = (chemin: string, init?: RequestInit) =>
    new Request(`http://localhost${chemin}`, init);
  delete process.env["SITE_ACCESS_CODE"];
  assert.equal(await controlerAcces(req("/operations"), "router"), null);

  process.env["SITE_ACCESS_CODE"] = "secret";
  try {
    assert.equal((await controlerAcces(req("/operations"), "router"))?.status, 401);
    assert.equal((await controlerAcces(req("/_serverFn/x"), "serverFn"))?.status, 401);
    const cookie = `${COOKIE_ACCES}=${creerJeton("secret")}`;
    assert.equal(
      await controlerAcces(req("/_serverFn/x", { headers: { cookie } }), "serverFn"),
      null,
    );

    const corps = new URLSearchParams({ code: "secret", suite: "/operations" });
    const ok = await controlerAcces(req("/acces", { method: "POST", body: corps }), "router");
    assert.equal(ok?.status, 303);
    assert.equal(ok?.headers.get("location"), "/operations");
    assert.match(ok?.headers.get("set-cookie") ?? "", /HttpOnly; SameSite=Lax/);
  } finally {
    delete process.env["SITE_ACCESS_CODE"];
  }
});

test("messageErreur : phrase claire, détail technique à part", () => {
  assert.match(messageErreur(new Error("fetch failed")).texte, /ne répond pas/);
  assert.match(messageErreur(new Error('relation "x" does not exist')).texte, /mise à jour/);
  assert.equal(messageErreur(new Error("ACCES_REFUSE")).detail, null);
  assert.equal(messageErreur(new Error("bizarre")).detail, "bizarre");
});

/** Faux constructeur PostgREST sur `total` lignes. */
const fausseTable =
  (total: number, erreurPage = -1) =>
  () => ({
    order: () => ({
      range: async (de: number, a: number) =>
        de / TAILLE_PAGE === erreurPage
          ? { data: null, error: { message: "panne" } }
          : {
              data: Array.from({ length: Math.max(0, Math.min(total, a + 1) - de) }, (_, i) => ({
                id: de + i,
              })),
              error: null,
            },
    }),
  });

test("toutLire dépasse la limite de 1000 lignes, sans trou ni doublon", async () => {
  for (const total of [0, 999, 1000, 1001, 6523]) {
    const { data, error } = await toutLire(fausseTable(total));
    assert.equal(error, null);
    assert.equal(data?.length, total);
    assert.equal(new Set(data?.map((l) => l.id)).size, total);
  }
  assert.equal((await toutLire(fausseTable(6523, 3))).error?.message, "panne");
});

test("nettoyerRecherche retire ce qui casserait un filtre", () => {
  assert.equal(nettoyerRecherche("  2, rue (du) 100%  "), "2 rue du 100");
  assert.equal(nettoyerRecherche("x".repeat(200)).length, 80);
});
