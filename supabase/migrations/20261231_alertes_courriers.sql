-- ALERTES ET COURRIERS.
--
--   · alertes_reponses      : choix et commentaire saisis sur une alerte (ou remarque libre).
--   · parametres_courriers  : chargé de clientèle et responsable par sous-secteur.
--
-- N'altère aucune table existante. RLS activée SANS policy : service_role uniquement.

create table if not exists public.alertes_reponses (
  -- Clé stable de l'alerte, ou « libre:<identifiant> » pour une remarque libre.
  cle text primary key,
  titre text not null,
  choix text,
  commentaire text,
  statut text not null default 'a_appliquer' check (statut in ('a_appliquer', 'applique')),
  updated_at timestamptz not null default now()
);

create table if not exists public.parametres_courriers (
  sous_secteur text primary key,
  charge_nom text,
  charge_email text,
  responsable_nom text,
  responsable_email text,
  updated_at timestamptz not null default now()
);

alter table public.alertes_reponses enable row level security;
alter table public.parametres_courriers enable row level security;
