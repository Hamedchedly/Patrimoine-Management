-- PRÉPARATION DES TRAVAUX (page Opérations).
--
--   · psp_devis_recus          : devis lus par l'agent mail (ou importés par fichier), en
--                                attente de validation. Rien n'entre dans psp_devis sans clic.
--   · psp_planning             : dates prévues des travaux, une ligne par opération.
--   · psp_points_avant_travaux : plan de prévention, amiante, locataires… et leur état.
--                                Absence de ligne = point pas encore vérifié.
--
-- N'altère aucune table existante. RLS activée SANS policy : service_role uniquement.

create table if not exists public.psp_devis_recus (
  id uuid primary key default gen_random_uuid(),
  -- Identifiant du mail + numéro d'opération : relancer l'agent ne crée pas de doublon.
  source_ref text not null unique,
  recu_le date,
  expediteur text,
  objet text,
  entreprise text not null,
  reference text,
  tranche_code text,
  adresse text,
  travaux text,
  numero_devis text,
  date_devis date,
  montant_ht numeric check (montant_ht >= 0),
  montant_ttc numeric check (montant_ttc >= 0),
  resume text,
  statut text not null default 'a_traiter' check (statut in ('a_traiter', 'enregistre', 'ignore')),
  psp_devis_id uuid references public.psp_devis(id) on delete set null,
  traite_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists psp_devis_recus_statut_idx on public.psp_devis_recus (statut);

create table if not exists public.psp_planning (
  psp_ligne_id uuid primary key references public.psp_lignes(id) on delete cascade,
  debut_prevu date,
  fin_prevue date,
  updated_at timestamptz not null default now(),
  check (fin_prevue is null or debut_prevu is null or fin_prevue >= debut_prevu)
);

create table if not exists public.psp_points_avant_travaux (
  psp_ligne_id uuid not null references public.psp_lignes(id) on delete cascade,
  -- Type de point (plan_prevention, amiante…) ou identifiant libre pour un sujet spécifique.
  cle text not null,
  libelle text,
  statut text not null default 'a_faire'
    check (statut in ('a_faire', 'en_cours', 'fait', 'sans_objet')),
  echeance date,
  note text,
  updated_at timestamptz not null default now(),
  primary key (psp_ligne_id, cle)
);

alter table public.psp_devis_recus enable row level security;
alter table public.psp_planning enable row level security;
alter table public.psp_points_avant_travaux enable row level security;
