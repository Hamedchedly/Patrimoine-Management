# Patrimoine S11 — Inventaire des fonctionnalités (référentiel d'audit)

> Document produit à partir de l'analyse du code source (branche `main`, version `2.1.0`).
> Il recense **toutes** les fonctionnalités visibles et les règles métier qui les portent,
> pour servir de grille d'audit fonctionnel, technique et sécurité.
>
> **Comment l'utiliser :** chaque fonctionnalité a un identifiant (`ACC-01`, `PSP-12`…).
> La colonne « À vérifier » liste les points de contrôle concrets. Cochez `[x]` au fur et à
> mesure, et notez les écarts dans la section 15 (« Journal d'audit »).

---

## Sommaire

1. [Vue d'ensemble et architecture](#1-vue-densemble-et-architecture)
2. [Transverse : navigation, erreurs, signalement de bugs, paramètres](#2-transverse)
3. [Accueil — carte du patrimoine](#3-accueil--carte-du-patrimoine-)
4. [Patrimoine](#4-patrimoine-adresses)
5. [Fournisseurs — liste et fiche](#5-fournisseurs)
6. [Dashboard annuel (travaux)](#6-dashboard-annuel-dashboard-travaux)
7. [Opérations](#7-opérations-operations)
8. [Préparation PSP 2027-2031](#8-préparation-psp-preparation-psp)
9. [Vue Kanban](#9-vue-kanban-operationsvuekanban)
10. [Données CMD — validation des classifications](#10-données-cmd--validation-des-classifications-psp-validation)
11. [Imports (ISIS, Suivi budgétaire annuel, Historique CMD)](#11-imports)
12. [Moteurs métier transverses (règles de calcul)](#12-moteurs-métier-transverses)
13. [Modèle de données (Supabase)](#13-modèle-de-données-supabase)
14. [Sécurité, qualité, exploitation](#14-sécurité-qualité-exploitation)
15. [Journal d'audit](#15-journal-daudit)
16. [Annexe — fonctions serveur](#16-annexe--fonctions-serveur-server-functions)

---

## 1. Vue d'ensemble et architecture

| Élément | Valeur |
| --- | --- |
| Objet | Gestion et suivi du patrimoine immobilier du Secteur 11 : patrimoine (ISIS), fournisseurs, programmation pluriannuelle des travaux (PSP), suivi budgétaire annuel, demandes de devis, pilotage des commandes |
| Framework | TanStack Start (SSR) + TanStack Router (routage par fichiers) + TanStack Query |
| UI | React 19, Tailwind CSS v4, shadcn/ui (Radix), Leaflet / OpenStreetMap, Sonner (toasts) ; composants communs `PageHeader` et `components/commun/` |
| Données | Supabase (Postgres + Storage), accès via **server functions** (`createServerFn`) avec la clé `service_role` |
| Fichiers | Lecture Excel côté navigateur (`xlsx`), export Excel (programmation PSP) |
| Géocodage | Base Adresse Nationale (api-adresse.data.gouv.fr), repli Photon/Komoot (OSM) |
| Hébergement | Vercel (Nitro, preset `vercel`), Docker/Node conservé pour Railway (`Procfile`, `railway.json`) |
| Langue | Interface 100 % français, formats fr-FR (€, dates) |
| Accès | Code partagé facultatif : variable d'environnement `SITE_ACCESS_CODE` (voir §14, SEC-01/02) |

### 1.1 Carte des routes

| URL | Libellé navigation | Fichier |
| --- | --- | --- |
| `/` | Accueil | `src/routes/index.tsx` |
| `/adresses` | Référentiels › Patrimoine | `src/routes/adresses.tsx` |
| `/fournisseurs` | Référentiels › Fournisseurs | `src/routes/fournisseurs.index.tsx` |
| `/fournisseurs/$fournisseurId` | Fiche fournisseur | `src/routes/fournisseurs.$fournisseurId.tsx` |
| `/psp-validation` | Référentiels › Historique des commandes | `src/routes/psp-validation.tsx` |
| `/dashboard-travaux` | Budget | `src/routes/dashboard-travaux.tsx` |
| `/operations` | Opérations (tableau, Kanban, préparer, devis reçus, à rapprocher) | `src/routes/operations.tsx` → `components/operations/OperationsPage.tsx` |
| `/suivi`, `/pilotage` | Anciennes adresses, redirigées vers `/operations` | `src/routes/suivi.tsx`, `src/routes/pilotage.tsx` |
| `/acces` | Saisie du code d'accès (si `SITE_ACCESS_CODE` est défini) | `src/lib/acces.ts` |
| `/preparation-psp` | Préparation PSP | `src/routes/preparation-psp.tsx` |
| `/arbitrages`, `/analyse` | — | Redirections vers Préparation PSP et Budget |
| `/import` | Admin › Import Patrimoine (ISIS) | `src/routes/import.tsx` |
| `/import-travaux` | Admin › Import Suivi budgétaire annuel | `src/routes/import-travaux.tsx` |
| `/import-psp` | Admin › Import Historique CMD | `src/routes/import-psp.tsx` |
| *(toute autre URL)* | Page 404 « Page introuvable » | `src/routes/__root.tsx` |

### 1.2 Sources de données métier

| Source | Fichier d'origine | Table(s) principale(s) | Clé d'identité |
| --- | --- | --- | --- |
| Patrimoine | Export complet ISIS (.xlsx, 1 ligne = 1 membre du foyer) | `tranches`, `lots`, occupants | code tranche (TR), code patrimoine (ER.xxx) |
| Suivi budgétaire annuel | Export annuel des commandes de travaux (ANM) | `travaux_commandes`, `travaux_commandes_historique`, `import_travaux`, `travaux_import_details` | `numero_commande` (unique, immuable) |
| Historique CMD | Export historique complet des commandes | `psp_imports`, `psp_import_rows`, `psp_command_analysis`, `psp_feedback` | COMN_NUM + COMC_NOLIG |
| Programmation PSP | Saisie dans l'app (+ esquisse Excel 2027 non stockée) | `psp_programmations`, `psp_lignes`, `psp_ligne_patrimoine`, `psp_devis`, `psp_enveloppes`, `psp_reports`, `psp_command_links`… | `psp_lignes.id` |
| Référentiels manuels | Saisie dans l'app | `fournisseurs*`, `psp_charges_clientele`, `psp_corps_etats`, `mail_modeles`, étiquettes de tranches | — |

---

## 2. Transverse

### 2.1 Navigation globale (`components/AppNavigation.tsx`, `lib/navigation.ts`)

| ID | Fonctionnalité | Règles / comportement | À vérifier |
| --- | --- | --- | --- |
| NAV-01 | Menu latéral permanent et barre du haut | Quatre rubriques : Pilotage (Vue d'ensemble, Opérations avec compteur à rapprocher, Budgets), Gestion technique (Programmation, Commandes, Facturation, Alertes, Courriers), Référentiels (Patrimoine, Fournisseurs), Administration (Imports et données, Paramètres, Signalements). En bas : date des données, mode sombre, signaler un problème, réduire. Icônes seules sur tablette, tiroir sur téléphone ; le choix réduit/ouvert est gardé dans le navigateur. Barre du haut : fil d'Ariane cliquable, recherche (Ctrl+K), exercice, notifications, « Créer » | [ ] Lien actif surligné · [ ] Le tiroir se ferme au clic |
| NAV-01 bis | Mode sombre (`lib/theme.ts`) | Bouton en bas du menu ; clair par défaut, choix gardé dans le navigateur et posé avant le premier affichage | [ ] Pas d'éclair blanc au rechargement |
| NAV-02 | Exercice commun (`ChoixExercice`) | Choisi une seule fois dans la barre du haut, porté par l'adresse de la page (`exercice`, ou `de` et `a` pour Budgets) et gardé d'une page à l'autre. Affiché seulement sur Vue d'ensemble, Opérations et Budgets ; Budgets garde en plus son curseur de plusieurs années | [ ] Changer d'exercice vide la sélection d'opérations |
| NAV-03 | Imports | Menu « Imports et données » : dépôt d'un fichier reconnu automatiquement, puis Patrimoine (ISIS), Suivi annuel ou Historique CMD | [ ] Liens fonctionnels |
| NAV-04 | Admin › Paramètres | Ouvre `ParametresDialog` : référentiel Chargés clientèle et Corps d'état | [ ] Dialogue s'ouvre / se ferme · [ ] Modifications persistées |
| NAV-05 | Admin › « Historique de changements » | Pointe vers `/dashboard-travaux` (journal des versions et résolutions) | [ ] **Pas de page dédiée** : l'utilisateur trouve-t-il le journal ? |
| NAV-06 | Admin › « Rapports d'import » | Pointe vers `/import-travaux` | [ ] **Pas de page dédiée** : le rapport d'un import passé est-il consultable ? |
| NAV-07 | Admin › Support › Signalements de bugs | Ouvre le tableau des signalements (BUG-03) | [ ] Ouverture |
| NAV-08 | Source unique des chemins/libellés | `ROUTES` / `LABELS` dans `lib/navigation.ts` | [ ] Aucun libellé divergent entre barre et raccourcis de l'accueil |

### 2.1 bis Design system

| Élément | Où | Règle |
| --- | --- | --- |
| Couleurs, arrondis | `src/styles.css` | Uniquement les variables ; aucun code couleur dans un écran |
| Statuts | variantes de `ui/badge` (`TonStatut`) | neutre, accent, succès, attention, danger, info : une couleur, un sens |
| Tableaux | `ui/table`, ou classes `.tableau` et `.tableau-cadre` | En-tête fixe, lignes serrées, montants à droite |
| En-tête de page | `PageHeader` | Titre, actions, `onglets` (vues), `bas` (filtres, visibles au défilement) |
| Texte | — | Rien sous 12 px |

### 2.2 Gestion des erreurs

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| ERR-01 | Page 404 | « Page introuvable » + bouton Accueil | [ ] URL inconnue → 404 (code HTTP 404 ?) |
| ERR-02 | Page d'erreur globale | « Impossible d'afficher la page » + Réessayer (invalide le routeur) + Accueil | [ ] Réessayer relance réellement le chargement |
| ERR-03 | Capture d'erreurs (`lib/error-capture.ts`, `lib/error-page.ts`) | Capture globale des erreurs (SSR / client) | [ ] Les erreurs serveur ne divulguent pas de secrets dans la page |
| ERR-04 | Repli silencieux si table absente | Plusieurs modules affichent « table absente — appliquer la migration » ou `{ disponibles: false }` au lieu de planter | [ ] Messages explicites sans écran blanc |

### 2.3 Signalement de bugs (V8.20)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| BUG-01 | « Signaler un bug » dans le menu Admin | Formulaire : page/module concerné (facultatif), description (3 à 4000 car.) | [ ] Validation de longueur |
| BUG-02 | Contexte joint automatiquement | URL, titre de page, navigateur, date, **derniers clics**, capture d'écran (`html-to-image`, délai max 8 s, exclut carte Leaflet, images externes, canvas, iframes) ; repli texte seul si capture impossible | [ ] Capture fonctionne sur chaque page · [ ] Pas de données personnelles sensibles capturées à l'insu (locataires, téléphones…) · [ ] Taille de la capture stockée |
| BUG-03 | Tableau des signalements | Liste (date, description, page, statut Ouvert/Résolu), filtre, « Valider la résolution », Supprimer | [ ] Changement de statut persisté (`resolu_le`) · [ ] Suppression confirmée ? · [ ] Accès non restreint (cf. §14) |

### 2.4 Paramètres globaux (`ParametresDialog`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| PAR-01 | Référentiel Chargés clientèle (CC) | Sous-secteur (code ISIS, non modifiable) → nom CC + ID CC (1ʳᵉ lettre du prénom + nom, ex. `CMICHEL`), actif/inactif ; ajout, modification | [ ] Unicité sous-secteur · [ ] Format ID · [ ] Impact immédiat sur Patrimoine / PSP / Suivi / Kanban |
| PAR-02 | Référentiel Corps d'état | Code (ex. `(d)`), libellé, catégorie GE/GT/CP, actif ; ajout, modification | [ ] Unicité du code · [ ] Catégorie obligatoire · [ ] Désactivation sans casser l'historique |

---

## 3. Accueil — carte du patrimoine (`/`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| ACC-01 | Une seule action d'en-tête | « Voir toutes les adresses » ; les raccourcis en double avec le menu ont été retirés | [ ] — |
| ACC-02 | Taille du patrimoine | Villes, rues (rue + ville distinctes), lots et logements (type de lot numérique), en tête du panneau « Patrimoine » ; la carte, elle, compte les numéros de rue | [ ] Cohérence avec `/adresses` et l'import ISIS |
| ACC-03 | Carte Leaflet niveau 1 : une bulle par **ville** | Position = barycentre des adresses localisées ; taille/couleur = nombre de lots (« Peu de lots » → « Beaucoup de lots ») ; garages comptés à part, jamais dans « lots » | [ ] Garages exclus du compte · [ ] Villes sans coordonnées non affichées |
| ACC-04 | Carte niveau 2 : une entrée par **adresse** | Détail par tranche (lots/garages), lien vers `/adresses?rue=…&tranche=…` | [ ] Lien profond correct |
| ACC-05 | Sélecteur « Toutes les villes » | Filtre/zoom sur une ville | [ ] Zoom adapté |
| ACC-06 | Adresses non localisées + « Relancer le géocodage » | Liste les adresses sans coordonnées ; relance BAN → Photon ; « Toutes les adresses sont localisées ✓ » si aucune | [ ] Géocodage ne place jamais une adresse dans une autre ville (contrôle de correspondance de ville) · [ ] Limites de débit API |
| ACC-07 | Vues récemment | 5 dernières adresses consultées (stockage `localStorage`), sous la carte, lien vers `/adresses?ville=…` ; rien n'est affiché si la liste est vide | [ ] Persistance par navigateur uniquement |
| ACC-08 | Fond de carte absent | Message après 8 s si aucune image OpenStreetMap n'arrive ; message après 15 s si aucune adresse n'est localisée | [ ] — |
| ACC-BUD | Bandeau financier (`BandeauFinancier`) | Disponible ou dépassement de l'exercice, budget, engagé, facturé, reste à facturer ; répartition GE, GT, CP, Hors Prog, syndic. Mêmes calculs que Budgets (`indices`) | [ ] Chaque ligne ouvre ses travaux ; syndic mène à Facturation |
| ACC-ETAT | Où en sont les opérations (`EtatOperations`) | Opérations actives, commandes en cours, devis attendus (dont à relancer), devis reçus à enregistrer, alertes à traiter | [ ] Le nombre d'alertes est celui de `/alertes` (`useAlertes`) |
| ACC-SEM | Actions prioritaires (`ActionsPrioritaires`) | Une liste, du plus urgent au moins urgent : travaux en retard, points urgents avant travaux, commandes à passer sur ISIS, devis à relancer, devis reçus, factures en attente ; filtre par type | [ ] Chaque groupe mène à l'écran qui permet d'agir |
| ACC-ECH | Prochaines échéances | Débuts et fins de travaux, réponses de devis attendues et factures non payées des 45 prochains jours (`src/lib/pilotage/cockpit.ts`) ; une ligne par fournisseur et par état : « À viser » ou « Paiement » (visée, pas encore payée) | [ ] Une ligne ouvre l'opération ou Facturation |
| ACC-PLA | Planning des travaux | Frise du mois, du trimestre ou des 3 mois à venir, couleurs des pastilles ; sans travaux ce mois-ci, la suite s'affiche d'office | [ ] — |
| ACC-OPE | Opérations modifiées en dernier | Les 8 opérations modifiées en dernier, avec état, budget prévu et engagé (« Pas commandé » tant qu'aucune commande n'est passée) | [ ] — |
| ACC-ACT | Activité récente | Imports, devis demandés ou reçus, relances, commandes et factures ; regroupés par jour et par type | [ ] — |
| ACC-REL | Relances groupées | Un mail par entreprise (modèle « Relance groupée »), brouillon à envoyer soi-même, puis « Marquer comme relancée » ; une entreprise relancée depuis moins de 7 jours n'est pas reproposée | [ ] — |

**Vue d'ensemble** (sous « À faire cette semaine », même exercice) : programmation sur 5 ans par catégorie (GE, GT, CP), opérations par statut, prévu et engagé par corps d'état. Le prévu et l'engagé ne portent que sur les lignes programmées ; le hors programme est indiqué à part.

---

## 4. Patrimoine (`/adresses`)

Paramètres d'URL : `q`, `ville`, `tranche`, `rue`, `adresse`, `cc`, `lot` (fiche logement ouverte), `vue` (onglet de la fiche : `programmation`, `commandes`, `budget`, `historique`), `retour` (provenance, ex. fiche fournisseur).

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| ADR-01 | Recherche globale patrimoine (`PatrimoineSearch`) | Recherche sur ville, tranche, rue, lot, locataire ; joker `*` = toute suite de caractères | [ ] Pertinence · [ ] Accents/casse ignorés · [ ] Performance |
| ADR-02 | Navigation hiérarchique | Arborescence Secteur → Ville → Tranche → Rue → Entrée (`ArbrePatrimoine`, `lib/patrimoine.arbre.ts`), logements par bâtiment et étage dans la fiche, fil d'emplacement. Un lien ne portant que `tranche` ou `adresse` retrouve sa ville. L'onglet et le chargé de clientèle sont gardés d'un lieu à l'autre. Sous 1400 px, l'arborescence s'ouvre par un bouton | [ ] Liens profonds (URL partageable) · [ ] Bouton retour navigateur |
| ADR-FIC | Fiche d'un lieu (secteur, ville, résidence, bâtiment) | Logements, adresses, prévu / engagé / payé de l'exercice (mêmes calculs que Budgets) ; onglets contenu, Programmation (exercice en cours et suivants), Commandes, Budget par exercice, Historique ; surface moyenne, DPE, chargé de clientèle, copropriété ; lien vers Opérations. Pour un bâtiment, seules les commandes qui désignent son adresse ou l'un de ses logements lui sont rattachées ; le budget affiché est celui de la tranche | [ ] Total de la ville identique à Budgets · [ ] Commande sans adresse visible au niveau tranche |
| ADR-CAR | Carte du lieu | Villes du secteur, puis adresses de la ville ; le lieu affiché en vert, les autres en gris ; un clic ouvre le lieu | [ ] Adresse sans position signalée |
| ADR-03 | Filtre Chargé clientèle | « Tous », « Sans CC », ou un CC précis (CC dérivé de `tranches.sous_secteur` → référentiel) | [ ] « Sans CC » liste les tranches sans référentiel |
| ADR-04 | « Afficher les garages » | Garages/boxes/parkings masqués par défaut (code `ER.G…` ou type PAR/GAR/BOX/MOT) | [ ] Règle appliquée partout de la même façon (attention : PSP n'utilise que GAR/BOX) |
| ADR-05 | Étiquette de tranche (V8.18) | VEFA, RACHAT, USUFRUIT, BAIL À CONSTRUIRE… ou saisie libre ; ajouter/modifier/effacer | [ ] Persistance · [ ] Affichage partout où la tranche apparaît |
| ADR-06 | Fiche logement (lot), en panneau latéral | Adresse, ville, bâtiment, étage/porte, type de lot, surface, DPE, locataire actuel (nom, téléphone, e-mail, date d'entrée), occupants enregistrés | [ ] **Données personnelles** affichées sans contrôle d'accès · [ ] « Aucun locataire actuel » correct |
| ADR-07 | Travaux contextuels | « Voir les travaux » de la ville / tranche / adresse / lot : fournisseur, date commande, catégorie, corps d'état, nature, COMN_NUM | [ ] Rattachement lot ↔ commande (cf. RAT-01) · [ ] États chargement / erreur / vide |
| ADR-08 | Ouverture fiche commande en overlay | `CommandeFicheDialog` sans quitter la page (cf. DSH-12) | [ ] — |
| ADR-09 | Retour contextuel « ← Fiche fournisseur » | Si arrivé depuis une fiche fournisseur (`retour`) | [ ] Retour au bon fournisseur |
| ADR-10 | Réinitialiser la recherche | Bouton dans l'état « Aucun résultat » | [ ] — |
| ADR-REP | Repères de travaux | À chaque niveau (ville, tranche, adresse, logement, recherche) : pictogramme « travaux ces 5 dernières années » et « travaux prévus cette année » (commandes non terminées, travaux saisis, programmation). Pâle quand les travaux portent sur toute la tranche (`lib/travaux/indicateurs.ts`) | [ ] Le repère suit l'année en cours |

---

## 5. Fournisseurs

### 5.1 Liste (`/fournisseurs`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| FRN-01 | Liste des fournisseurs avec KPI | Fournisseurs du référentiel **et** identifiants rencontrés dans les commandes (Ref ISIS / FRAN_NUM) | [ ] Aucun doublon entre fiche et alias |
| FRN-02 | Recherche | Nom d'entreprise ou identifiant (ex. `Dupont, 12562, 218021`) | [ ] Recherche multi-valeurs |
| FRN-03 | Filtres | Corps d'état (multi-sélection avec recherche, « Tout sélectionner », « Effacer »), famille métier (CEA / CVC-P / TCE / AUTRE), années (plage), profil d'activité (Principal / Secondaire / Occasionnel), activité (toutes périodes / année / 3 ans / 5 ans), « Afficher les entreprises sans commande », Favoris | [ ] Filtres combinés · [ ] Persistance dans l'URL |
| FRN-04 | Favoris | Stockés dans le `localStorage` du navigateur (pas de compte utilisateur) | [ ] Perte des favoris en changeant de poste — comportement attendu ? |
| FRN-04 bis | Ajouter depuis les factures | « Ajouter des fournisseurs » s'ouvre sur ceux qui ont facturé le Secteur 11 (case pour les autres secteurs) : multisélection, puis « Enregistrer comme entreprises » ou « comme syndics ». Crée les fiches manquantes et classe toutes leurs factures (`travaux_factures.categorie`) ; à l'import, les nouvelles factures d'un syndic suivent. Dans la liste : filtre Type, badge Syndic, nombre de factures ; `?ajouter=true` ouvre la fenêtre | [ ] Ligne « Syndic et copro » de l'accueil mise à jour · [ ] Pas de fiche en double |
| FRN-04 ter | Lot de travaux d'une commande (`src/lib/fournisseurs/lots.ts`) | L'objet de la commande quand il désigne un seul métier, sinon le code corps d'état ; les codes d'un même métier sont réunis. Sert aux activités, à « Par lot de travaux » et aux suggestions de devis ; la commande n'est jamais modifiée | [ ] « Divers » avec un objet « plomberie » compte en Plomberie |
| FRN-05 | Ajouter un fournisseur, saisie manuelle | Nom* obligatoire, identifiants sources (Suivi annuel ex. 12562 / Historique CMD FRAN_NUM ex. 218021), adresse, CP, ville, pays, site web, notes, 2 responsables (nom, fonction, email, téléphone) | [ ] « Le nom est obligatoire » · [ ] Un alias ne peut être rattaché qu'à une fiche |
| FRN-06 | Créer la fiche depuis une Ref ISIS | Pour un identifiant sans fiche : crée la fiche, « renseignez le nom réel » ; signale « Fiche à compléter : email manquant » | [ ] Pas de fiches orphelines en double |

En tête de liste : entreprises affichées, commandes, montant commandé et montant moyen sur la période choisie. Sur mobile, les filtres secondaires sont repliés. Chaque filtre actif s'affiche en puce, à retirer d'un clic. Une colonne peut porter plusieurs tris (Entreprise et Ref ISIS ; Activités, Famille et Nb corps d'état).

Onglet « Par lot de travaux » : les entreprises de chaque corps d'état, les habituelles d'abord, avec leurs commandes et l'e-mail manquant.

### 5.2 Fiche fournisseur (`/fournisseurs/$fournisseurId`, paramètres `cmd`, `annee`, `vue`)

En haut, les chiffres de l'année choisie. À gauche, quatre onglets (`vue` : commandes par défaut, activites, annees, patrimoine) ; à droite, contacts, carte et identité.

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| FRN-10 | Analyse annuelle | Navigation année précédente/suivante ; Commandes, Montant engagé, évolution commandes / montant, part de marché, part de marché moyenne | [ ] Évolution nulle affichée « 0 % » sans signe · [ ] Part de marché = engagé fournisseur ÷ engagé total |
| FRN-11 | Activités | Famille ; activités principales / autres, **dérivées des commandes** (jamais stockées) | [ ] Cohérence avec les commandes |
| FRN-12 | Modifier les activités (ajustement manuel) | Niveau Principal / Secondaire / Occasionnel par corps d'état, ajout d'un corps d'état, « Réinitialiser les niveaux » (confirmation) ; table `fournisseur_activites` | [ ] Effet sur les suggestions d'entreprises (SUI-08) · [ ] Message si migration absente |
| FRN-13 | Contacts | Liste, ajout, suppression | [ ] Validation email/téléphone |
| FRN-14 | Historique annuel | Onglet « Année par année » : tableau avec barres comparant les montants ; un clic choisit l'année des chiffres | [ ] — |
| FRN-15 | Carte des villes du patrimoine | Cercle ∝ nombre de commandes ; liste des villes non géolocalisables (jamais placées) ; compteurs Tranches / Bâtiments / Entrées / Lots / Villes ; lien vers `/adresses` | [ ] « Rattachement patrimoine ambigu » signalé |
| FRN-16 | Commandes rattachées | Les plus récentes d'abord tant qu'aucun tri n'est choisi. Filtre et tri par état, ouverture fiche commande en overlay (`cmd` dans l'URL) | [ ] Lien profond `?cmd=` |
| FRN-17 | Modifier les informations | Identité, coordonnées, contacts, notes internes | [ ] Toast « Fiche fournisseur enregistrée » · [ ] `updated_at` mis à jour |
| FRN-18 | Identifiants sources | Ref ISIS, FRAN_NUM affichés | [ ] — |

---

## 6. Budget (`/dashboard-travaux`)

Paramètres d'URL : `commande` (fiche ouverte), `de`, `a` (bornes d'années). Requiert `EXT_SUPABASE_URL` et `EXT_SUPABASE_SERVICE_ROLE_KEY` (message explicite sinon).

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| DSH-00 | Tableau de bord | Même bandeau financier que l'accueil ; évolution par exercice (prévu, engagé et payé côte à côte, ou une mesure par nature) avec son tableau et l'écart ; répartition par ville, nature, tranche ou corps d'état (lignes programmées, hors programme indiqué à part) ; opérations par statut | [ ] Aucun budget initial en base : seul le budget actuel est montré |
| DSH-01 | Bandeau « Dernier import » | Date du dernier import de l'exercice ; bouton de vérification manuelle d'un nouvel import (toasts « Nouvelle importation détectée », « Aucune… », « L'import affiché a été supprimé ») | [ ] Détection correcte |
| DSH-02 | Filtres | Période (slider d'années), recherche et « Anomalies seulement » visibles ; le reste dans le menu « Filtres » : nature (GT/GE/CP), programmées ou hors programme, tranches, villes, corps d'état, états, chargés d'opération, montant, archivées. Les filtres actifs sont rappelés en puces, retirées d'un clic. Tous les filtres s'appliquent aux chiffres, à la carte, aux tuiles, à la liste et à l'export | [ ] Les archivées (absentes du dernier fichier de leur année) ne comptent que si « Inclure les commandes archivées » est coché |
| DSH-03 | Chiffres clés | Budget, engagé, reste à engager, facturé (= payé du suivi), reste à facturer (engagé non payé, commande par commande) | [ ] Formules (§12.3) · [ ] Enveloppe = somme des budgets par **ligne budgétaire distincte** |
| DSH-04 | Avancement budgétaire par catégorie | Barres GT/GE/CP : programmé + hors programmation + reste, dépassement signalé | [ ] Dépassement > 100 % affiché |
| DSH-05 | Répartition (`lib/travaux/repartition.ts`) | Tuiles corps d'état, lignes budgétaires, tranches, villes, adresses, logements, entreprises, chargés ; un clic ouvre le détail en fenêtre (recherche, tri, puis lignes du groupe et fiche commande). Carte des villes dans sa propre fenêtre | [ ] Totaux = chiffres clés |
| DSH-06 | Export Excel unique | Reste à facturer, facturé, toutes les lignes (sous-secteur, suivi, début, fin), puis totaux par entreprise, corps d'état, nature et tranche. Suit les filtres de la page | [ ] Totaux = chiffres clés |
| DSH-07 | Liste des lignes | En bas de page, 10 par page, triable ; la carte « Montant engagé par ville » est affichée à côté de la nature du budget | [ ] Lignes « Sans commande » · [ ] Un filtre ramène à la page 1 |
| DSH-08 | États métier | Terminés · Attente validation · Annulée · En cours · Pas réalisé · Sans état (règle §12.2) | [ ] « Pas réalisé » jamais sur l'exercice courant |
| DSH-09 | Anomalies de données | Alertes par commande (`getAlertesCommande`) : montants négatifs, payé > engagé, etc. | [ ] Liste exhaustive des contrôles |
| DSH-10 | Conflit de version | Comparaison Version actuelle (A) / importée (B) ; « Garder l'ancienne » / « Garder la nouvelle » ; décision **réutilisée aux prochains imports** | [ ] Décision mémorisée · [ ] Traçabilité (`travaux_commandes_historique`) |
| DSH-11 | Analyse des erreurs d'import | Total scanné, réussites, détail des erreurs | [ ] — |
| DSH-12 | Fiche commande (`CommandeFicheDialog`) | Historique CMD, « À VALIDER », PMR hors PSP, rapprochement (méthode, confiance), incohérence de nature ; localisation (adresse, tranche, lot ou « Non rattaché »), corps d'état suivi vs WNATURE / NAAC, intervenants (fournisseur référentiel, chargé d'opération), finance (budget, engagé, payé, écart) ; **MODIFIER / SAUVER / ANNULER** (édition directe), HISTORIQUE | [ ] Quels champs sont éditables ? · [ ] Une édition manuelle est-elle écrasée au prochain import ? · [ ] Historique des modifications |
| DSH-13 | Historique d'une commande | Événements avec ancienne / nouvelle version, validation de décision | [ ] — |
| DSH-14 | Année sans suivi importé | Le budget vient de la programmation PSP, l'engagé des commandes saisies dans Opérations. Le premier import de l'année les remplace | [ ] 2027 au 1er janvier |

---

## 7. Opérations (`/operations`)

> Depuis le 2026-12-29, une seule page remplace « Suivi devis » et « Pilotage » : mêmes lignes et mêmes compteurs pour le tableau et le Kanban (`lib/kanban/lignes.ts`). Les tableaux des §7 et §9 décrivent les règles métier, inchangées.

« Registre opérationnel annuel — données réelles du fichier annuel + commandes. »

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| SUI-01 | Onglets « Suivi annuel {année} » et « PSP {année+1} » | KPI du haut dynamiques selon l'onglet : barres Engagé/Reste, Travaux En cours/Terminées/Autres, Devis Sans/Demande faite/Reçus | [ ] Années non codées en dur (`lib/dates.ts › exerciceCourant`, heure de Paris) |
| SUI-02 | Tableau des demandes de devis (`TableauDemandesDevis`) | Colonnes : adresse, ville, opération, catégorie · corps d'état, budget prévu, avancement devis ; tri ; filtres recherche / origine (PSP, hors PSP) / étape (consultation, commande, travaux en cours, terminés, à rapprocher) ; mention « Hors programme » | [ ] Filtres purs, sans écriture |
| SUI-03 | Envoi groupé de demandes de devis | Sélection multiple → entreprises suggérées (1ʳᵉ opération) → ajout d'autres entreprises → mail (sujet, corps, modèle réinitialisable) → Copier / Ouvrir dans ma messagerie (`mailto:`) → « Demande groupée envoyée ? Oui, marquer comme envoyée » | [ ] **Aucun envoi réel** : l'app ne fait qu'ouvrir le client mail · [ ] Enregistrement uniquement après confirmation · [ ] Longueur max d'URL `mailto:` |
| SUI-04 | Fiche opération (`SuiviOperationFiche`), en panneau latéral : montants clés, avancement, onglets Aperçu / Devis / Travaux et commandes / Suivi et historique | Identité, origine, sous-secteur, adresse, corps d'état, nature, périmètre, programmation (répartition par année, estimation), budget / reste estimatif, commandé / engagé / payé / solde (lecture seule depuis commandes liées) | [ ] Programmation jamais confondue avec un montant de commande |
| SUI-05 | Consultation & devis | Devis par entreprise, « Aucun devis retenu (la décision reste à l'utilisateur) », relance nécessaire → « Préparer une relance » (mail) | [ ] Délai de relance = date d'envoi + délai du modèle |
| SUI-06 | États | État réel/système (dérivé des commandes : payé/engagé), état importé, consultation, **statut de pilotage manuel** (ne remplace pas l'état réel) | [ ] Distinction claire des trois états |
| SUI-07 | Correspondances commandes | Propositions de rapprochement avec « Pourquoi cette correspondance ? », Rattacher / Retirer (confirmation) ; seul un lien `psp_command_links` est créé, la commande importée reste intacte | [ ] Réversibilité · [ ] **Texte mal encodé (mojibake « Ã© »)** dans `PspCorrespondancesSection.tsx` |
| SUI-08 | Suggestions d'entreprises | Basées uniquement sur l'historique réel + activités validées manuellement ; libellés « Correspondance forte » / « Entreprise compatible » (jamais « meilleure entreprise ») | [ ] Neutralité / pas d'invention |
| SUI-09 | Commandes à rapprocher (`PspCommandesARapprocherPanel`) | Total, propositions fortes, à confirmer, faibles, sans correspondance, déjà rattachées ; Examiner → dialogue | [ ] Seuils (§12.5) |
| SUI-10 | Rechercher une commande | Par n° commande, entreprise, TR, adresse, descriptif → opérations correspondantes | [ ] — |
| SUI-11 | Modèles de mail (`ModeleMailEditor`) | Sujet, corps, délai de réponse (défaut 7 jours), variables, Enregistrer / Réinitialiser ; table `mail_modeles` (repli constantes si absente) | [ ] Variables remplacées correctement · [ ] Partagé entre envoi unitaire et groupé |
| SUI-12 | Historique de l'opération | Événements historisés | [ ] — |
| SUI-13 | Liens Préparation PSP / Dashboard travaux | Boutons d'en-tête | [ ] — |
| OPS-NAV | Vues Tableau, Kanban, Planning, Devis et À rapprocher | « Devis » regroupe la campagne, la liste de contrôle et les devis reçus ; les adresses `?vue=campagne`, `preparer` et `devis-recus` restent valables | [ ] Anciens liens |
| OPS-FIL | Barre de filtres (`FiltresOperations`, `lib/kanban/filtres.ts`) | Recherche, chargé, ville, corps d'état, entreprise et pastille se cumulent, restent d'une vue à l'autre et sont dans l'adresse de la page ; chaque filtre actif se retire d'un clic | [ ] Rechargement de la page |
| OPS-ACT | Actions par ligne (`MenuLigne`) | Étape suivante ou fin de travaux en direct ; menu ⋯ : fiche, dates et points avant travaux, demande et saisie de devis, tranche dans Patrimoine, retrait d'un signalement, suppression d'une commande saisie | [ ] Mêmes actions dans le tableau et le Kanban |
| OPS-TAB | Tableau | Échéance en rouge si la fin prévue est dépassée ; budget et ligne, entreprise et chargé partagent une colonne avec un tri chacun | [ ] Actions toujours visibles |
| OPS-PLN | Vue « Planning » | Frise de l'année par opération datée, dates à poser pour les autres | [ ] Retards en rouge |
| OPS-VUE | Vues enregistrées (Opérations et Budget) | Filtres nommés, gardés dans le navigateur utilisé | [ ] — |
| CMD-PAN | Fiche commande | S'ouvre en panneau latéral | [ ] — |
| FIC-01 | Fiches par-dessus l'écran (`components/fiches/`) | Un clic sur une commande, une entreprise, une opération, une tranche, une adresse ou un lot ouvre sa fiche en panneau sur la page en cours, depuis tous les écrans et la recherche. Les fiches s'empilent ; Échap, la croix ou Retour ferme la dernière. « Ouvrir en pleine page » et Ctrl + clic mènent à la page complète | [ ] Filtres de la page gardés |
| FIC-02 | Commande hors suivi annuel | La fiche reprend les données de l'export des commandes ; absente des deux, un message le dit | [ ] Aucune donnée inventée |

---

### 7.0 Alertes (`/alertes`) et courriers (`/courriers`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| ALE-01 | Alertes à traiter | Calculées par `calculerAlertes`, regroupées par type et rangées par priorité (`REGLES_ALERTE`) : d'abord factures à viser, lignes dépassées, montants différents ; puis non commandé, absences du SUIVSECT ; enfin sans facture, doublons possibles. Filtres par type, année et texte ; liens vers la commande, la tranche ou les factures | [ ] Même compte qu'à l'accueil |
| ALE-02 | Répondre | Une résolution proposée, une autre réponse écrite, ou les deux ; la réponse est enregistrée puis appliquée à part | [ ] Les alertes persistantes restent affichées avec la réponse |
| ALE-03 | Demander une correction · Vos réponses | Remarque libre sans alerte ; onglet des réponses avec leur état (à appliquer, appliqué) | [ ] — |
| COU-01 | Courriers | Un courrier par sous-secteur pour les travaux à venir de l'année : liste à gauche (e-mail manquant signalé), courrier complet à droite ; copier le texte ou l'ouvrir dans la messagerie | [ ] Rien n'est envoyé par le site |

### 7.1 Préparation des travaux et devis reçus

| Réf. | Fonction | Règles | À vérifier |
| --- | --- | --- | --- |
| TRX-01 | Vue « Liste de contrôle » (`?vue=preparer`, `lib/kanban/etapes.ts`) | Cinq étapes par ligne : devis, plan de prévention, commande ISIS, travaux, facturation. Tout est déduit des données existantes. Filtre par étape à faire, action suivante, demande de devis ou mise à jour d'un point pour plusieurs lignes | [ ] Une commande importée sans opération n'a pas de plan de prévention suivi |
| TRX-02 | Points avant travaux (`lib/psp/chantier.ts`) | Plan de prévention et repérage amiante suivis d'office ; plomb, SPS, copropriété, locataires, accès, réseaux ou sujet libre à ajouter ; état, échéance, note | [ ] Aussi dans la fiche opération |
| TRX-03 | Alertes | Urgent : point non clos alors que la commande est passée, que le début est à 15 jours ou moins, ou que l'échéance est dépassée. À prévoir : début à 60 jours ou moins, devis retenu, ou repérage amiante non vérifié pendant la consultation. L'application ne dit jamais qu'un document est obligatoire | [ ] Bandeau, tableau, Kanban |
| TRX-04 | Vue « Devis reçus » (`?vue=devis-recus`) | Devis déposés par l'agent mail dans `psp_devis_recus` ou importés par fichier ; opération proposée par référence, ou par tranche et entreprise ; rien n'est écrit dans `psp_devis` sans validation | [ ] Un même mail n'est importé qu'une fois |
| TRX-06 | Commande ISIS | Informations à copier dans ISIS, numéro et date à enregistrer ; rappel si le plan de prévention ou l'amiante ne sont pas réglés, sans bloquer | [ ] Confirmée au prochain import |
| TRX-07 | Nouvelle demande (`NouvelleDemandeDialog`) | Chargé de clientèle, urgence ou rachat. Année en cours ou figée : opération hors programme, visible sur cette année seulement. Année suivante : ligne ajoutée à la programmation. Urgence = priorité « prioritaire » | [ ] Même travaux, même tranche, même année : refusé |
| TRX-05 | Demande groupée | Référence `S11-XXXXXX` par opération, date limite enregistrée, texte copié si le mail est trop long pour un lien | [ ] Relances selon la date limite |

Limite : les commandes importées sans opération rattachée n'ont pas de suivi avant travaux.

Format du fichier de l'agent : `{"format":"devis-recus","devis":[{"source_ref":"…","entreprise":"…"}]}`,
une entrée par opération chiffrée. Champs facultatifs : voir `devisRecuEntreeSchema`.

## 8. Préparation PSP (`/preparation-psp`)

Programmation pluriannuelle **2027 → 2031** (`ANNEES_PSP_OFFICIEL` : export, totaux). La saisie va jusqu'à **2032** (`PSP_ANNEES`), hors totaux et hors export.
Une année peut être figée seule (`annees_figees`, triggers en base) : ses montants, tranches et enveloppes ne bougent plus, les devis et commandes continuent. Une copie est gardée à ce moment-là pour afficher les tranches gardées les années suivantes (`lib/psp/annees.figees.ts`). Statuts : brouillon / **figée** (gel défendu par triggers en base).

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| PSP-01 | Création de la préparation | « Créer la préparation 2027-2031 » → brouillon v1 (si aucune programmation) | [ ] Une seule programmation active |
| PSP-02 | En-tête (`PspHeader`) | Paramètres, menu « Fichier » (importer, exporter), « Ajouter une opération » | [ ] — |
| PSP-03 | Chargement « Esquisse 2027 » (.xlsx) | Lecture locale, **non stockée** ; erreurs par ligne signalées | [ ] Fichier mal formé · [ ] Message clair des colonnes |
| PSP-04 | Chiffres et enveloppes (`PspKpi`) | Enveloppes, programmé, reste, nombre d'opérations, puis une ligne dépliable par année ; « Enveloppe à définir » si elle manque | [ ] — |
| PSP-05 | Tableau des opérations (`PspTable`) | Vues par ligne, tranche ou chargé de clientèle ; TR et adresse figés ; colonnes masquables (mémorisées dans le navigateur) ; filtres et tri | [ ] Filtres = visualisation seule |
| PSP-06 | Ajout rapide en ligne (`PspQuickAddRow`) | Recherche TR (tranches / lots / ER · locataire), périmètre adresse, corps d'état (catégorie C auto), nature, montant, devis initial ; brouillon : corps d'état, montant et année facultatifs | [ ] C toujours recalculée depuis le corps d'état |
| PSP-07 | Formulaire complet (`PspOperationForm`) | TR, tranche, C auto, chargé d'opération fixe, périmètre patrimonial, corps d'état, nature, « Hors programmation PSP », montants 2027-2031, statut, priorité, notes (`psp_lignes.remarques`) | [ ] Totaux calculés, jamais saisis |
| PSP-08 | Périmètre adresse (`PspAdressePanel`) | Toute la rue (tranche entière) ou numéros / lots précis, garages masqués par défaut ; cohérence vérifiée par trigger `check_psp_patrimoine_coherence` | [ ] Suppression de la sélection sans perdre la TR |
| PSP-09 | Édition en ligne (`PspOperationRowEdit`) et fiche détail (`PspOperationDetail`) | Adresse « ER prioritaire », alerte « Interférence ER », devis, historique des modifications (`psp_ligne_historique`), suppression (confirmation) | [ ] Opération figée non modifiable/supprimable (toasts) |
| PSP-10 | Devis (`PspDevisPanel`) | Plusieurs devis par opération : entreprise (recherche référentiel), montant, date, n°, commentaire ; stats min / moyenne / max vs budget programmé, écart | [ ] Persistance `psp_devis` · [ ] Gel respecté |
| PSP-11 | Demande de devis par ligne (`PspDemandeDevisWorkflow`) | Entreprises suggérées, recherche d'une autre, email manquant signalé, mail modifiable, Copier / `mailto:`, confirmation « Oui, marquer comme envoyée » → visible dans le Suivi | [ ] Enregistrement de la relance |
| PSP-12 | Informations des lots pour le mail (`PspLotsDevisSection`) | Pré-rempli depuis le référentiel (locataire, téléphone, surface, pièces) + saisie : localisation précise, accès, contraintes, créneaux, observations ; choix des champs à inclure ; retrait d'un lot de la demande sans toucher au référentiel | [ ] **Données locataire transmises à un tiers** : consentement/RGPD · [ ] Jamais d'information inventée |
| PSP-13 | Revue des reports (`PspRevueReports`) | Décision par opération : Conserver / Réévaluer / Reporter (année cible) / Annuler ; « HORS PROGRAMMATION / HORS BUDGET » ; modifications détectées par les imports (conflits) à confirmer | [ ] Certaines décisions sont **locales** (non persistées) — documenté à l'utilisateur ? · [ ] Report persisté dans `psp_reports` |
| PSP-14 | Anciennes programmations (`PspRevueAnciennes`) | Filtre année ; adresse, descriptif, corps d'état, montant, origine, commande, état, devis | [ ] — |
| PSP-17 | Export Excel | `programmation-psp-2027-2031.xlsx` ; contrôle des lignes incomplètes (champs manquants) : « Retourner aux lignes » ou « Exporter malgré tout » | [ ] Adresse d'export reconstruite depuis le périmètre structuré · [ ] Aucune donnée inventée |
| PSP-18 | Paramètres | Une seule fenêtre `ParametresDialog` pour tout le site (chargés de clientèle, corps d'état, enveloppes, modèle de mail) | [ ] — |
| PSP-19 | Aperçu suivi (`PspSuiviApercu`) | Relance nécessaire, programmé, commandé, engagé, payé, reste | [ ] — |
| PSP-20 | Opérations hors PSP | Création d'opérations sans programmation de rattachement (`origine` = hors_psp), lignes « suivi » matérialisées depuis l'import annuel | [ ] Anti-doublon TR + corps d'état + nature |

### 8.1 Arbitrages

Page retirée le 2026-12-30 (doublon de la Préparation PSP) ; `/arbitrages` y renvoie.

## 9. Vue Kanban (`/operations?vue=kanban`)

« Kanban devis → commande → travaux ».

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| KAN-01 | Colonnes affichées | Sans devis · Devis (demande en attente / reçus / retenu, pastilles) · Commande / travaux · Travaux terminés (dérivées de 7 colonnes fines) | [ ] Chaque carte dans une seule colonne |
| KAN-02 | Filtres et tri | Exercice, chargé clientèle (tous / sans CC / un CC), recherche (TR, ville, description, entreprise, LB, corps d'état), « uniquement terminées », tri : dernière modification / n° de tranche / état interne | [ ] — |
| KAN-03 | Assistant « Étape suivante » | ① Demander des devis (une ou plusieurs entreprises) · ② Saisir le devis reçu (montant) · ③ Retenir un devis · ④ Commande passée (entreprise*, n° si connu, date) | [ ] Chaque étape persistée |
| KAN-04 | Commande passée manuelle | Table `kanban_commandes_passees`, statut « à confirmer à l'import » ; suppression de la saisie | [ ] Ne crée jamais de `travaux_commandes` |
| KAN-05 | Confrontation à l'import | Bouton : retrouve la commande réelle pour chaque saisie → « confirmée » (+ lien `psp_command_links`) / « écart » / en attente | [ ] Toast « X confirmée(s), Y en attente » |
| KAN-06 | Forçage d'état (validation manuelle) | `etat_pilotage` ; badge « État forcé ≠ import » ; « Garder l'état forcé » ou retirer le forçage | [ ] Conflits détectés et listés (« Examiner le 1er conflit ») |
| KAN-07 | Déclarer terminée / clôture | Cases Facturé / PV de réception / Rapport, note, pièces jointes (bucket Storage **privé** `kanban-clotures`, liens signés temporaires), ouvrir / supprimer une pièce, retirer le signalement | [ ] Types/tailles de fichiers autorisés |
| KAN-08 | Ouvrir la fiche complète | Vers la fiche opération du Suivi | [ ] — |
| KAN-09 | Indicateurs de l'exercice | Chargement des KPI de l'exercice | [ ] — |

---

## 10. Données CMD — validation des classifications (`/psp-validation`)

« Analyse, classification et identification des commandes hors périmètre PSP ».

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| VAL-01 | KPI | Commandes à valider, groupes, haute priorité, multi-domaines, exceptionnelles, montant PSP éligible, éligibles, hors périmètre, à examiner, PMR (hors PSP), montant total, chargés d'opération | [ ] Totaux cohérents avec l'import |
| VAL-02 | Classification automatique déterministe | NAAC_CODE (GE/GT/CP/AC/HO) = vérité budgétaire jamais modifiée ; WNATURE → type d'intervention + domaine technique ; descriptif en secours seulement ; multi-domaines et libellés génériques → validation humaine obligatoire ; cas exceptionnels signalés ; cas « RELAIS DE CHELLES » particulier | [ ] Reproductibilité · [ ] Aucune écriture sur la source |
| VAL-03 | Périmètre PSP | Éligible / Hors périmètre / À examiner, motif d'exclusion (NAAC AC/HO, PMR, chargé d'opération exclu…) | [ ] Chargés d'opération exclus configurables · [ ] Réintégration manuelle d'un COMN_NUM |
| VAL-04 | Score de priorité de validation | Score 0-100 transparent, niveau Haute/Moyenne/Faible, « Pourquoi cette priorité ? » | [ ] Explication affichée pour chaque ligne |
| VAL-05 | Filtres | Recherche (COMN_NUM, COMC_NOLIG, ER, WNATURE, adresse, commune…), priorité/cas, NAAC, domaine, type, périmètre, motif, chargé d'opération, « PMR seulement », « À valider seulement » | [ ] — |
| VAL-06 | Groupes de validation | Valider le groupe entier, Voir, Modifier ; confirmation avec montant total et nombre de commandes ; « Aucune autre commande ne sera modifiée automatiquement » | [ ] Portée exacte de la validation |
| VAL-07 | Détail commande | Données source non modifiables + JSON brut (`donnees_brutes`) ; proposition IA + justification + confiance ; Rejeter / Indéterminé ; motif facultatif | [ ] Champs source réellement verrouillés (garde anti-modification) |
| VAL-08 | Feedback et règles récurrentes | Feedback enregistré (`psp_feedback`) ; détection « Cette correction semble récurrente » → « Créer une règle » (intention tracée, règle générale non appliquée automatiquement) | [ ] Traçabilité |
| VAL-09 | Décision de résolution | `resoudreDecisionPsp` | [ ] — |

> Remarque : les libellés « IA » désignent un **moteur de règles déterministe** (`lib/psp/classification.ts`), pas un modèle d'IA externe. À clarifier pour les utilisateurs.

---

## 11. Imports

Les trois imports partagent la même zone de dépôt (`components/imports/ZoneImport.tsx`) : étapes annoncées, choix du fichier ou glisser-déposer.

### 11.1 Import Patrimoine — ISIS (`/import`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| IMP-01 | Dépôt du fichier ISIS (.xlsx/.xls) | Analyse locale (colonnes ISIS : quartier, localité, zone EDF/APL, INSEE, I/C, DPE, membres du foyer, dates, surface, code patrimoine, bâtiment, étage, porte, locataire, adresse, CP, ville, téléphone, email) | [ ] Colonnes manquantes → message clair |
| IMP-02 | Envoi par lots | Tranches par 200, lots par 400, occupants par 400 ; barre de progression | [ ] Reprise après erreur réseau (import partiel ?) |
| IMP-03 | Rapprochement final | Lignes connues mises à jour, nouvelles créées, absentes **marquées sorties de patrimoine** (historique conservé) | [ ] Un export partiel sort-il à tort tout le reste du patrimoine ? (risque majeur) |
| IMP-04 | Rapport d'import | Tranches actives, lots actifs, lots sortis, tranches sorties | [ ] Rapport conservé / consultable plus tard ? |

### 11.2 Import Suivi budgétaire annuel (`/import-travaux`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| IMP-10 | Choix de l'année d'exercice + fichier | Sélecteur d'année, .xlsx/.xls | [ ] Mauvaise année sélectionnée → conséquences (archivage) |
| IMP-11 | Moteur de décision par commande | Identité = `numero_commande` ; aucune existante → **créée** ; identique → **inchangée** ; seule l'année change → **report d'exercice** ; autre champ modifié → **conflit** | [ ] Conformité de la règle |
| IMP-12 | Archivage | Commandes actives de **la même année** absentes du fichier → archivées ; si pas d'année, rien n'est archivé | [ ] Non destructif |
| IMP-13 | Rapport d'import par catégorie | créée(s), inchangée(s), conflit(s) à valider, report(s), archivée(s), doublon(s), rattachement(s) non résolu(s), sans n° de commande, erreur(s) ; détail ligne Excel, colonnes modifiées, motif ; pagination | [ ] Totaux = lignes du fichier |
| IMP-14 | Validation des conflits | Catégorie (financier > fournisseur > descriptif > localisation > état > autre) ; cocher = nouvelle version, décocher = garder l'ancienne ; Tout cocher / décocher ; Valider | [ ] Historisation dans `travaux_commandes_historique` |
| IMP-15 | Matérialisation des lignes sans commande | Ligne annuelle sans n° → opération `psp_lignes` (`origine='suivi'`) avec anti-doublon | [ ] Pas de doublons après réimport |
| IMP-16 | Rattachement commande → lot | Voir §12.4 | [ ] — |

### 11.3 Import Historique CMD (`/import-psp`)

| ID | Fonctionnalité | Règles | À vérifier |
| --- | --- | --- | --- |
| IMP-20 | Analyse du fichier sans écriture | Synthèse : lignes totales, valides, en erreur, doublons, conflits, commandes, références ER, codes corps d'état ; filtre par statut (Valide / À contrôler / Erreur / Doublon / Conflit) | [ ] Aucune écriture avant validation |
| IMP-21 | Confirmation puis import | « Confirmer l'import dans l'historique CMD » → tables `psp_*` uniquement, par lots ; échec marqué (`failPspImport`) | [ ] Atomicité / import partiel |
| IMP-22 | Règles de parsing | N° de commande = clé ; ER extraits jamais inventés ; plusieurs ER → ligne ambiguë ; code corps d'état « (j) » = clé de classification ; aucune ligne supprimée | [ ] — |
| IMP-23 | Erreurs / contrôles | Liste détaillée | [ ] — |

---

## 12. Moteurs métier transverses

### 12.1 Hiérarchie patrimoniale
S11 › Ville › Tranche (TR, clé prioritaire) › Bâtiment › Entrée › Lot (ER). L'adresse Excel n'est **jamais** une clé d'identification.

### 12.2 État métier d'une commande (`lib/travaux/index.ts › etatMetier`)
Priorité : 1) « Terminés » (ou « Close ») ; 2) « Attente validation » ; 3) « Annulée » ; 4) « En cours » (ou « Planifiés », ou engagé ≠ 0) ; 5) « Pas réalisé » = exercice clôturé **et** engagé nul **et** payé nul ; 6) « Sans état ».

### 12.3 Statistiques budgétaires (`lib/travaux/suivi.stats.ts`)
- Programmé = ligne portant une ligne budgétaire (LB) ; hors programmation = sans LB.
- Une seule définition par notion, utilisée par Opérations, Budget, la liste de contrôle, la fiche et l'export (`totaliser`) :
  - **Budget** = somme des budgets par **LB distincte** ; si une LB porte plusieurs montants, le plus élevé est retenu et l'alerte « montants différents » s'affiche.
  - **Reste à facturer** = engagé − payé, ligne par ligne, jamais négatif. **Soldée** = engagé et reste à facturer d'au plus 1 €.
  - **Travaux terminés** = « Terminés » dans le fichier, ou commande soldée.
  - **Année importée** = au moins une commande ou une ligne de suivi. Avant : budget de la programmation (demandes hors programme exclues) et engagé des commandes saisies.
  - Une ligne de suivi rattachée à une commande n'est comptée qu'une fois ; une commande archivée ne compte pas.
- % engagé programmé = engagé programmé ÷ enveloppe ; % engagé total = (programmé + hors) ÷ enveloppe ; % payé = payé ÷ engagé ; % hors budget = engagé hors prog ÷ enveloppe.
- Reste = budget − engagé total ; dépassement = engagé au-delà de l'enveloppe.

### 12.4 Rattachement commande → lot (`lib/commande/rattachement.lots.ts`)
Source : Historique CMD d'abord, sinon ER trouvé dans adresse/descriptif de la ligne de suivi. Seuls les ER existant dans `lots` sont retenus. Statuts : `rattache` (1 lot) · `multi_lots` · `hors_referentiel` · `non_rattache`.

### 12.5 Rapprochement opération ↔ commande (`lib/psp/suivi.rapprochement.ts`)
Lecture seule, réversible. Score : ≥ 90 → AUTO, ≥ 60 → À CONFIRMER, sinon faible. Écart de montant > 30 % interdit AUTO ; écart < 10 points entre les deux meilleurs candidats → À CONFIRMER (ambiguïté). Un champ absent n'est pas une différence. Identité opération = `psp_lignes.id` (jamais TR + C).

### 12.6 Catégorie C (GE / GT / CP)
Dérivée du corps d'état (règle issue des 114 lignes réelles de `Prog_Secteur_11_2026.xlsx`), indépendante du code corps d'état affiché.

### 12.7 Chargé clientèle
Toujours `tranches.sous_secteur` → `psp_charges_clientele`, jamais déduit des commandes.

### 12.8 Fournisseurs
Familles CEA / CVC-P / TCE / AUTRE ; profil principal / secondaire / occasionnel ; part de marché et évolutions **calculées** depuis les commandes, jamais stockées. Les sources (`travaux_commandes`, `psp_import_rows`) ne sont jamais modifiées.

### 12.9 Formats (`lib/formats.ts`)
Montants fr-FR en € (2 décimales ou arrondis), pourcentages « 12,3 % », évolutions « +12 % / -8 % / 0 % » (zéro sans signe). Affichage uniquement.

### 12.10 Géocodage (`lib/geo`)
BAN (data.gouv) puis Photon ; requête assainie (début alphanumérique) ; la ville renvoyée doit correspondre à la ville demandée (jamais de géocodage « à l'aveugle ») ; cache `adresses_geo`, centres communaux `villes_geo`.

---

## 13. Modèle de données (Supabase)

**Tables créées par les migrations** (`supabase/migrations/`, 31 fichiers) :
`bug_reports`, `fournisseurs`, `fournisseurs_contacts`, `fournisseur_aliases`, `fournisseur_activites`, `fournisseur_favoris`, `import_travaux`, `travaux_commandes`, `travaux_commandes_historique`, `travaux_import_details`, `kanban_commandes_passees`, `kanban_clotures`, `mail_modeles`, `psp_programmations`, `psp_lignes`, `psp_ligne_patrimoine`, `psp_ligne_historique`, `psp_devis`, `psp_enveloppes`, `psp_reports`, `psp_charges_clientele`, `psp_corps_etats`, `villes_geo`.

**Tables utilisées mais non créées par ces migrations** (schéma antérieur / hors dépôt) : `tranches`, `lots`, occupants, `adresses_geo`, `psp_imports`, `psp_import_rows`, `psp_command_analysis`, `psp_patrimoine_context`, `psp_feedback`, `psp_decisions`, `psp_command_links`, vue `v_travaux_commandes_enrichies`.

**Garde-fous en base :** triggers `prevent_*_mutation_if_figee` (gel de la programmation sur lignes, devis, enveloppes, périmètres, reports, historique), `check_psp_enveloppe_periode`, `check_psp_patrimoine_coherence`, `log_psp_ligne_history`, triggers `updated_at` ; fonctions `create_psp_operation` / `update_psp_operation` (création multi-tranche atomique).

| À vérifier |
| --- |
| [ ] Le schéma complet est-il reproductible depuis le dépôt ? (plusieurs tables manquent dans les migrations) |
| [ ] RLS activée sur toutes les tables (13 migrations sur 31 la mentionnent) |
| [ ] Index sur `numero_commande`, `tranche_code`, `code_patrimoine` |
| [ ] Sauvegardes (`scripts/backup-db.mjs`) planifiées et testées |

---

## 14. Sécurité, qualité, exploitation

| ID | Sujet | Constat dans le code | À vérifier |
| --- | --- | --- | --- |
| SEC-01 | Accès au site | Code partagé (`lib/acces.ts`, `start.ts`), cookie signé 30 jours. **Inactif tant que `SITE_ACCESS_CODE` n'est pas défini dans Vercel** | [ ] Variable définie en production |
| SEC-02 | Fonctions serveur | Utilisent la clé `service_role` ; le code d'accès les protège toutes (réponse 401 sans cookie valide) dès que `SITE_ACCESS_CODE` est défini | [ ] Variable définie en production |
| SEC-03 | Données personnelles (RGPD) | Locataires : nom, téléphone, e-mail, date d'entrée, membres du foyer, dates de naissance (import ISIS) ; transmis dans les mails aux entreprises | [ ] Base légale, minimisation, durée de conservation, registre |
| SEC-04 | Pièces jointes de clôture | Bucket privé, créé par le code au premier dépôt, liens signés | [ ] — |
| SEC-05 | Captures d'écran des signalements | Peuvent contenir des données personnelles | [ ] Conservation / accès |
| SEC-06 | Secrets | `service_role` uniquement côté serveur (`EXT_*`, `SUPABASE_SERVICE_ROLE_KEY`) ; clé publishable côté client | [ ] Aucun secret dans le bundle client · [ ] `.env` non versionné |
| SEC-07 | Validation des entrées | Schémas `zod` sur les server functions | [ ] Couverture de toutes les fonctions |
| SEC-08 | Appels externes | BAN, Photon, Google Fonts | [ ] Données d'adresse envoyées à des tiers (acceptable ?) |
| QUA-01 | Encodage | **Corrigé le 2026-12-16.** Texte double-encodé (mojibake « Ã© ») dans `PspRevueAnciennes.tsx`, `PspCorrespondancesSection.tsx`, `suivi.rapprochement.ts` — visible à l'écran | [ ] Corriger en UTF-8 |
| QUA-02 | Fonctionnalités inachevées | Retirées le 2026-12-29 : Analyser, Simulation, Ancienne programmation | [ ] — |
| QUA-03 | Tests | 9 fichiers de tests unitaires dans `tests/` (`npm test`) ; scripts archivés dans `scripts/archive/` | [ ] Couverture des moteurs critiques |
| QUA-04 | Taille des fichiers | Plusieurs fichiers > 1 500 lignes (`dashboard-travaux.tsx` 2 787, `prep.supabase.functions.ts` 3 372, `KanbanDevisDialog.tsx` 2 028) | [ ] Maintenabilité |
| QUA-05 | Lint | ESLint : 0 erreur, 4 avertissements de rechargement à chaud, sans effet en production | [ ] — |
| QUA-06 | Accessibilité | Composants Radix (bonne base) | [ ] Contraste, navigation clavier, libellés des cartes |
| QUA-07 | Performance | Lectures complètes par pages parallèles (`lib/lecture.ts`) ; fonctions Vercel dans la même région que la base | [ ] — |
| EXP-01 | Déploiement | `main` → Vercel automatiquement ; config Railway résiduelle | [ ] Un seul hébergeur de référence |
| EXP-02 | Scripts d'exploitation | `scripts/` : backup, backfills, rapports, régénération des types, audit de schéma | [ ] Documentés, idempotents |

---

## 15. Journal d'audit

| Date | ID | Constat | Gravité (Bloquant / Majeur / Mineur) | Action / responsable | Statut |
| --- | --- | --- | --- | --- | --- |
| 2026-12-16 | QUA-01 | Mojibake corrigé dans `PspRevueAnciennes.tsx`, `PspCorrespondancesSection.tsx` et `suivi.rapprochement.ts` (aucun « Ã » restant dans `src/`) | Majeur | Corrigé (branche `claude/great-hypatia-7yf2ym`) | Fait |
| 2026-12-16 | SUI-* | **Bug fonctionnel lié au mojibake** : le moteur de rapprochement produisait des conflits mal encodés (« TR diffÃ©rente », « dÃ©jÃ  liÃ©e »…). `PspCorrespondanceCommandeDialog.tsx` les cherche en UTF-8 correct, donc les conflits bloquants (TR différente, corps d'état, descriptif, écart de montant > 30 %, commande déjà liée) n'étaient pas reconnus comme bloquants dans cette boîte de dialogue | Majeur | Corrigé + test de non-régression `tests/suivi-rapprochement.test.ts` | Fait |
| 2026-12-16 | QUA-03 | Tests : 8/8 passent (`npm test`), dont le nouveau test du moteur de rapprochement | — | — | OK |
| 2026-12-16 | QUA-05 | ESLint : 0 erreur, 30 avertissements · TypeScript `tsc --noEmit` : 0 erreur · `npm run build` : OK | Mineur | Traiter les 30 avertissements | Fait le 2026-12-29 |
| 2026-12-16 | SEC-02 | 126 `createServerFn` et aucun middleware d'authentification sur les fonctions de `src/lib` : toutes appelables sans être connecté, avec la clé `service_role` | Bloquant | Ajouter une authentification (Supabase Auth ou protection d'accès Vercel) et un contrôle par fonction | Code prêt, à activer (`SITE_ACCESS_CODE`) |
| 2026-12-16 | SEC-06 | `.env` ignoré par git (seul `.env.example` versionné). Bundle client : aucune clé `service_role`, seul le **nom** de variable `EXT_SUPABASE_SERVICE_ROLE_KEY` apparaît dans un message d'erreur du dashboard | Mineur | — | OK |
| 2026-12-16 | SEC-04 | Le bucket `kanban-clotures` est déclaré public dans `20260908_kanban_cloture.sql` | Majeur | Passer le bucket en privé et servir des URL signées (`getUrlFichierCloture`) | Fait le 2026-12-29 |
| 2026-12-16 | DB-* | 15 tables/vues lues par le code ne sont créées par aucune migration : `adresses_geo`, `imports`, `lots`, `occupants`, `psp_command_analysis`, `psp_command_links`, `psp_decisions`, `psp_feedback`, `psp_import_rows`, `psp_imports`, `psp_patrimoine_context`, `psp_rules`, `tranches`, `travaux`, `v_travaux_commandes_enrichies` | Majeur | Exporter le schéma de production (`supabase db dump --schema-only`) en migration de base | Fait le 2026-12-29 |
| 2026-12-16 | QUA-07 | `getAdressesGeo` (`lib/geo/functions.ts:12`) tronque à 5 000 lignes sans avertissement | Mineur | Paginer comme les autres lectures | Fait le 2026-12-29 |
| 2026-12-16 | EXP-01 | `railway.json` et `Procfile` toujours présents alors que le déploiement de référence est Vercel | Mineur | Supprimer si Railway n'est plus utilisé | Ouvert |
| 2026-12-29 | UI/UX | Refonte de toutes les pages : en-tête, états vides, erreurs et chiffres communs ; textes sans jargon ; une action principale par page ; recherche Ctrl+K ; adaptation au téléphone | Majeur | — | Fait |
| 2026-12-29 | SUI-*, KAN-* | Suivi et Pilotage réunis dans `/operations` ; compteurs calculés une seule fois | Majeur | — | Fait |
| 2026-12-29 | PSP-05 | L'ordre des lignes d'une même tranche changeait après chaque enregistrement | Mineur | Tri stable par date de création | Fait |
| 2026-12-29 | DSH-03, SUI-01 | Opérations et Budget calculaient chacune le budget, l'engagé et le reste à facturer : formules réunies dans `lib/travaux/suivi.stats.ts` (§12.3), test commun `tests/formules.test.ts` | Majeur | — | Fait |
| 2026-12-29 | DB-* | Migrations du schéma de base écrites (`20260601000000`, `20260811000000`, `20261228`). Sur une base vierge, l'ordre alphabétique bloque trois anciens fichiers (`20260811_add_report_travaux`, `20260813_fournisseurs_activites`, `20260813_fournisseurs_favoris`) : les rejouer une seconde fois suffit | Mineur | — | Connu |

---

## 16. Annexe — fonctions serveur (server functions)

| Fichier | Fonctions |
| --- | --- |
| `lib/isis/functions.ts` | `getPatrimoine`, `getOccupants`, `getTravaux`, `getCcParTranche`, `getTranchesEtiquettes`, `updateTrancheEtiquette`, `importIsisBatch`, `finalizeIsisImport` |
| `lib/geo/functions.ts` | `getAdressesGeo`, `getVillesGeo`, `geocodeAdresses` |
| `lib/fournisseurs/functions.ts` | `getFournisseursList`, `getFournisseurDetail`, `getFournisseursPourCommandes`, `createFournisseur`, `creerFournisseurDepuisRef`, `updateFournisseur`, `saveActivitesManuelles`, `getFournisseurFavoris`, `toggleFournisseurFavori` |
| `lib/travaux/functions.ts` | `createTravauxImport`, `importTravauxBatch`, `finalizeTravauxImport`, `failTravauxImport` |
| `lib/travaux/dashboard.functions.ts` | `getTravauxDashboard`, `getTravauxImportDetails`, `checkTravauxLatestImport`, `getCommandeHistorique`, `getPspEnrichissementCommandes`, `updateCommandeTravaux`, `resolveHistoriqueTravaux`, `resoudreConflitsImport` |
| `lib/psp/functions.ts` | `createPspImport`, `importPspBatch`, `finalizePspImport`, `failPspImport`, `savePspCommandAnalysis`, `savePspPatrimoineContext`, `savePspFeedback` |
| `lib/psp/validation.functions.ts` | `getPspValidationApercu`, `getPspValidationDetail`, `getPspDecision`, `savePspDecision`, `resoudreDecisionPsp` |
| `lib/psp/prep.data.functions.ts` | `getPspReferencePatrimoine`, `getPspChargesClientele`, `getPspFichiers2026`, `getSousSecteursConnus` |
| `lib/psp/prep.supabase.functions.ts` | Programmation : `getPspBrouillon`, `createPspProgrammation`, `getPspEnveloppes`, `savePspEnveloppes` · Opérations : `createPspLigne`, `updatePspLigne`, `deletePspLigne`, `createPspOperationComplete`, `updatePspOperationComplete`, `updatePspLigneStatutPriorite`, `updatePspLigneEtatPilotage`, `getPspLignesHistorique`, `createPspPerimetres`, `getPspPerimetres` · Devis : `createPspDevis`, `updatePspDevis`, `deletePspDevis`, `enregistrerRelanceDevis`, `getPspEntreprisesSuggestions`, `rechercherFournisseursDevis` · Reports/décisions : `createPspReport`, `saveDecisionPsp`, `getPspRevueAnciennes` · Suivi : `getPspSuiviAnnuel`, `getPspSuiviOperations`, `getPspSuiviOperation`, `getPspCorrespondances`, `getPspCommandesARapprocher`, `createPspCommandLink`, `deletePspCommandLink`, `rechercherCommandes`, `rechercherOperationsPourCommande` · Recherche patrimoine : `rechercherTranches`, `rechercherRuesTranche`, `rechercherNumerosRue`, `rechercherLotsAdresse`, `rechercherLotsV7`, `rechercherPatrimoineGlobal`, `getLotsParRefsEr` · Référentiels : `getCorpsEtats`, `savePspCorpsEtat`, `savePspChargeClientele` |
| `lib/psp/devis.lots.functions.ts` | `getLotsPourDevis` |
| `lib/psp/mail.functions.ts` | `getMailModeles`, `saveMailModele` |
| `lib/kanban/functions.ts` | `getKanbanCommandesPassees`, `creerCommandePassee`, `supprimerCommandePassee`, `marquerEcartCommandePassee`, `confronterKanbanCommandesPassees`, `getKanbanClotures`, `declarerTerminee`, `retirerCloture`, `ajouterFichierCloture`, `supprimerFichierCloture`, `getUrlFichierCloture` |
| `lib/bugs/reports.functions.ts` | `creerBugReport`, `getBugReports`, `resoudreBugReport`, `supprimerBugReport` |

> Chaque fonction de cette annexe est un point d'entrée HTTP du serveur : pour l'audit sécurité, vérifier pour chacune l'authentification, la validation des entrées et l'effet en base (lecture / écriture / suppression).
