-- Historique des chargés de clientèle par sous-secteur : l'ancien est gardé à chaque changement,
-- qu'il vienne d'un import ou des réglages.
create table if not exists public.psp_charges_historique (
  id uuid primary key default gen_random_uuid(),
  sous_secteur text not null,
  charge_clientele text,
  identifiant_personnel text,
  fin date not null default ((now() at time zone 'Europe/Paris')::date),
  created_at timestamptz not null default now()
);

create index if not exists psp_charges_historique_ss_idx
  on public.psp_charges_historique (sous_secteur, created_at desc);

-- Accès par les fonctions serveur (service_role) uniquement.
alter table public.psp_charges_historique enable row level security;

create or replace function public.garder_charge_precedent() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.identifiant_personnel is distinct from new.identifiant_personnel
     and coalesce(old.identifiant_personnel, '') <> '' then
    insert into public.psp_charges_historique (sous_secteur, charge_clientele, identifiant_personnel)
    values (old.sous_secteur, old.charge_clientele, old.identifiant_personnel);
  end if;
  return new;
end $$;

drop trigger if exists psp_charges_historique_trg on public.psp_charges_clientele;
create trigger psp_charges_historique_trg
  before update on public.psp_charges_clientele
  for each row execute function public.garder_charge_precedent();
