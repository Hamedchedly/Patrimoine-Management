-- Tâches à cocher et notes libres de l'accueil. Accès par les fonctions serveur uniquement.
create table if not exists public.notes_accueil (
  id uuid primary key default gen_random_uuid(),
  texte text not null,
  tache boolean not null default true,
  fait boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.notes_accueil enable row level security;
