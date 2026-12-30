-- FACTURATION (page Facturation).
--   · travaux_factures : factures lues dans l'export « Factures ER », une ligne par facture.
--     Le réimport met à jour le stade et les dates ; aucune facture n'est supprimée.
-- N'altère aucune table existante. RLS activée SANS policy : service_role uniquement.

create table if not exists public.travaux_factures (
  id uuid primary key default gen_random_uuid(),
  -- Numéro interne de la facture (FTUN_NUM) : relancer l'import ne crée pas de doublon.
  numero_facture text not null unique,
  numero_commande text,
  reference text,
  fournisseur text,
  numero_fournisseur text,
  montant numeric,
  stade text,
  date_facture date,
  date_creation date,
  date_echeance date,
  date_visa date,
  date_analytique date,
  exercice_comptable integer,
  fichier text,
  importe_le timestamptz not null default now()
);
create index if not exists travaux_factures_commande_idx on public.travaux_factures (numero_commande);

alter table public.travaux_factures enable row level security;
