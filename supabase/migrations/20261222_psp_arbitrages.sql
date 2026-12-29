-- V9.1 — ARBITRAGES de la programmation PSP (écran /arbitrages).
--
--   · psp_arbitrages          : une ligne par opération arbitrée. Les montants sont des
--                               tableaux de 5 nombres (2027 → 2031), en euros.
--   · psp_arbitrages_securite : constats de sécurité (P0) et la suite donnée.
--   · psp_arbitrages_journal  : historique daté des décisions (jamais modifié par l'app).
--   · psp_arbitrages_budgets  : budget annuel par catégorie retenu pour l'arbitrage.
--
-- Indépendant de psp_lignes : rien n'est écrit dans la Préparation PSP.
-- RLS activée SANS policy : seule la clé service_role (serveur) y accède.
--
-- ⚠️ À APPLIQUER dans l'éditeur SQL Supabase (aucune CLI disponible).

create table if not exists public.psp_arbitrages (
  id text primary key,
  tranche_code text not null,
  ville text,
  corps_etat text not null,
  operation text not null,
  programme_fourni jsonb not null,
  programme_propose jsonb not null,
  programme_base jsonb not null,
  priorite text,
  contexte jsonb not null default '{}'::jsonb,
  choix text check (choix in ('valider', 'ajuster', 'fournie', 'retirer', 'hors', 'clarifier')),
  montants jsonb,
  commentaire text,
  operation_modifiee text,
  corps_etat_modifie text,
  priorite_modifiee text,
  decide_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (choix is distinct from 'ajuster' or montants is not null)
);
create index if not exists psp_arbitrages_tranche_idx on public.psp_arbitrages (tranche_code);

create table if not exists public.psp_arbitrages_securite (
  id text primary key,
  tranche_code text not null,
  ville text,
  constat text not null,
  action text,
  cout numeric,
  porteur text,
  statut text,
  categorie text check (categorie in ('GE', 'GT', 'CP')),
  annee integer check (annee between 2000 and 2100),
  montant numeric check (montant >= 0),
  destinataire text,
  question text,
  commentaire text,
  decide_le timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.psp_arbitrages_journal (
  id text primary key default gen_random_uuid()::text,
  survenu_le timestamptz not null default now(),
  objet text not null,
  detail text not null
);
create index if not exists psp_arbitrages_journal_date_idx
  on public.psp_arbitrages_journal (survenu_le desc);

create table if not exists public.psp_arbitrages_budgets (
  categorie text not null check (categorie in ('GE', 'GT', 'CP')),
  annee integer not null check (annee between 2000 and 2100),
  montant numeric not null check (montant >= 0),
  primary key (categorie, annee)
);

alter table public.psp_arbitrages enable row level security;
alter table public.psp_arbitrages_securite enable row level security;
alter table public.psp_arbitrages_journal enable row level security;
alter table public.psp_arbitrages_budgets enable row level security;

comment on table public.psp_arbitrages is
  'V9.1 — arbitrages de la programmation 2027-2031 (écran /arbitrages). N''alimente pas psp_lignes.';
