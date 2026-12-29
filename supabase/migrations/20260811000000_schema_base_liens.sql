-- DB : suite du schéma de base, à jouer après la création de travaux_commandes.
-- psp_ligne_id est ajouté par 20260815_psp_preparation_persistance.
create table if not exists public.psp_command_links (
  id uuid primary key default gen_random_uuid(),
  commande_id uuid not null references public.travaux_commandes(id) on delete cascade,
  import_row_id uuid not null references public.psp_import_rows(id) on delete cascade,
  type_relation text not null default 'commande'
    check (type_relation in ('commande', 'rattachement_ligne', 'rapprochement_historique')),
  methode text not null default 'numero_commande_interne',
  confiance numeric check (confiance is null or (confiance >= 0 and confiance <= 1)),
  statut text not null default 'automatique'
    check (statut in ('automatique', 'valide', 'a_valider', 'rejete')),
  justification text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (commande_id, import_row_id)
);
create index if not exists idx_psp_command_links_commande on public.psp_command_links (commande_id);
create index if not exists idx_psp_command_links_import_row on public.psp_command_links (import_row_id);
create index if not exists idx_psp_command_links_statut on public.psp_command_links (statut);
alter table public.psp_command_links enable row level security;
