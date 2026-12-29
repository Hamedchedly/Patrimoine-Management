-- DB : tables créées à l'origine dans l'éditeur Supabase, absentes des migrations.
-- Relevé du schéma de production le 2026-12-29 (structure seule, aucune donnée).
-- Rejouable : sans effet sur une base où ces tables existent déjà.
create extension if not exists pgcrypto;

create or replace function public.update_updated_at_column()
returns trigger language plpgsql set search_path to 'public' as $$
begin new.updated_at = now(); return new; end;
$$;

-- ── Patrimoine ──────────────────────────────────────────────────────────────
create table if not exists public.tranches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  libelle text,
  localite text,
  copro_numero text,
  secteur text,
  sous_secteur text,
  quartier text,
  zone_edf text,
  zone_apl text,
  nb_logements integer not null default 0,
  actif boolean not null default true,
  vu_le date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lots (
  id uuid primary key default gen_random_uuid(),
  code_patrimoine text not null unique,
  tranche_code text not null references public.tranches(code) on update cascade,
  type_lot text,
  batiment text,
  etage text,
  porte text,
  surface_utile numeric,
  dpe text,
  date_dpe date,
  identifiant_insee text,
  individuel_collectif text,
  date_achevement_travaux date,
  adresse text,
  code_postal text,
  ville text,
  locataire_nom text,
  locataire_telephone text,
  locataire_email text,
  date_entree date,
  actif boolean not null default true,
  vu_le date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lots_tranche_idx on public.lots (tranche_code);
create index if not exists lots_ville_idx on public.lots (ville);
create index if not exists lots_batiment_idx on public.lots (tranche_code, batiment);

create table if not exists public.occupants (
  id uuid primary key default gen_random_uuid(),
  lot_code text not null references public.lots(code_patrimoine) on update cascade on delete cascade,
  nom text,
  prenom text,
  date_naissance date,
  date_entree date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lot_code, nom, prenom, date_naissance)
);
create index if not exists occupants_lot_idx on public.occupants (lot_code);

create table if not exists public.travaux (
  id uuid primary key default gen_random_uuid(),
  niveau text not null default 'lot',
  tranche_code text,
  batiment text,
  lot_code text,
  libelle text not null,
  statut text not null default 'a_prevoir',
  date_travaux date,
  cout numeric not null default 0,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists travaux_tranche_idx on public.travaux (tranche_code);
create index if not exists travaux_lot_idx on public.travaux (lot_code);

create table if not exists public.imports (
  id uuid primary key default gen_random_uuid(),
  fichier text,
  lignes integer not null default 0,
  tranches_creees integer not null default 0,
  lots_crees integer not null default 0,
  lots_maj integer not null default 0,
  lots_disparus integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.adresses_geo (
  id uuid primary key default gen_random_uuid(),
  cle text not null unique,
  adresse text not null,
  ville text not null,
  lat double precision,
  lng double precision,
  statut text not null default 'ok',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['tranches', 'lots', 'occupants', 'travaux', 'adresses_geo'] loop
    execute format('drop trigger if exists trg_%s_updated on public.%I', t, t);
    execute format(
      'create trigger trg_%s_updated before update on public.%I
         for each row execute function public.update_updated_at_column()', t, t);
  end loop;
end $$;

-- ── Historique des commandes (« Données CMD ») ──────────────────────────────
create table if not exists public.psp_imports (
  id uuid primary key default gen_random_uuid(),
  fichier_nom text not null,
  exercice integer,
  statut text not null default 'analyse',
  lignes_total integer not null default 0,
  lignes_valides integer not null default 0,
  lignes_erreur integer not null default 0,
  doublons integer not null default 0,
  erreurs_detail jsonb not null default '[]'::jsonb,
  structure_detectee jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.psp_import_rows (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.psp_imports(id) on delete cascade,
  ligne_numero integer not null,
  numero_commande text,
  er_reference text,
  tranche_er text,
  batiment_er text,
  entree_er text,
  lot_er text,
  corps_etat_code text,
  corps_etat_libelle text,
  nature_analytique text,
  annee_exercice integer,
  montant_engage numeric,
  montant_paye numeric,
  donnees_brutes jsonb not null default '{}'::jsonb,
  erreurs jsonb not null default '[]'::jsonb,
  statut text not null default 'valide',
  created_at timestamptz not null default now(),
  numero_commande_interne text,
  patrimoine text,
  secteur text,
  date_commande text,
  etat text,
  montant_budget numeric,
  montant_ecart numeric,
  fournisseur text,
  adresse text,
  commune text,
  batiment_num text,
  entree_num text,
  unique (import_id, ligne_numero)
);
create index if not exists idx_psp_import_rows_commande on public.psp_import_rows (numero_commande);
create index if not exists idx_psp_import_rows_er on public.psp_import_rows (er_reference);
create index if not exists idx_psp_import_rows_import on public.psp_import_rows (import_id);

create table if not exists public.psp_command_analysis (
  id uuid primary key default gen_random_uuid(),
  numero_commande text not null,
  source_import_id uuid references public.psp_imports(id) on delete set null,
  modele text,
  prompt_version text,
  type_intervention text,
  cause_probable text,
  phase_patrimoniale text,
  composant text,
  niveau_rattachement text,
  er_reference text,
  utilisable_cycle boolean,
  confiance numeric check (confiance is null or (confiance >= 0 and confiance <= 1)),
  justification text,
  analyse_json jsonb not null default '{}'::jsonb,
  statut text not null default 'a_analyser',
  analyzed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists idx_psp_command_analysis_er on public.psp_command_analysis (er_reference);
create index if not exists idx_psp_command_analysis_status on public.psp_command_analysis (statut);

create table if not exists public.psp_patrimoine_context (
  id uuid primary key default gen_random_uuid(),
  er_id text not null unique,
  niveau text not null,
  type_patrimoine text,
  date_reference_gestion date,
  source_date_reference text,
  perimetre_psp text not null default 'a_confirmer',
  parent_er_id text,
  exception boolean not null default false,
  justification text,
  donnees_contextuelles jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_psp_context_parent on public.psp_patrimoine_context (parent_er_id);
create index if not exists idx_psp_context_perimetre on public.psp_patrimoine_context (perimetre_psp);

create table if not exists public.psp_feedback (
  id uuid primary key default gen_random_uuid(),
  cible_type text not null,
  cible_id text not null,
  proposition_initiale jsonb not null default '{}'::jsonb,
  decision_utilisateur text,
  correction jsonb not null default '{}'::jsonb,
  motif text,
  created_at timestamptz not null default now()
);

create table if not exists public.psp_rules (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  type_regle text not null,
  condition jsonb not null default '{}'::jsonb,
  resultat jsonb not null default '{}'::jsonb,
  priorite integer not null default 100,
  statut text not null default 'active' check (statut in ('active', 'inactive', 'brouillon')),
  justification text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_psp_rules_type on public.psp_rules (type_regle);
create index if not exists idx_psp_rules_statut_priorite on public.psp_rules (statut, priorite);

-- psp_ligne_id, annee_cible et montant sont ajoutés par 20260815_psp_preparation_persistance.
create table if not exists public.psp_decisions (
  id uuid primary key default gen_random_uuid(),
  type_decision text not null,
  cible_type text not null,
  cible_id text not null,
  cle_metier text,
  source_historique text,
  source_suivi_annuel text,
  proposition_initiale jsonb not null default '{}'::jsonb,
  decision_utilisateur text,
  valeur_retenue jsonb not null default '{}'::jsonb,
  motif text,
  statut text not null default 'validee' check (statut in ('proposee', 'validee', 'annulee')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_psp_decisions_cible on public.psp_decisions (cible_type, cible_id);
create index if not exists idx_psp_decisions_cle_metier on public.psp_decisions (cle_metier);
create index if not exists idx_psp_decisions_type on public.psp_decisions (type_decision);
create index if not exists idx_psp_decisions_statut on public.psp_decisions (statut);

-- Accès réservé au serveur du site (service_role), qui n'est pas soumis à la RLS.
do $$
declare t text;
begin
  foreach t in array array['tranches', 'lots', 'occupants', 'travaux', 'imports', 'adresses_geo',
    'psp_imports', 'psp_import_rows', 'psp_command_analysis', 'psp_patrimoine_context',
    'psp_feedback', 'psp_rules', 'psp_decisions'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
