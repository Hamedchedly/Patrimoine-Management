-- Factures classées à la main (appels de fonds des syndics). Le réimport ne touche pas
-- cette colonne. Ajout seul : aucune donnée existante n'est modifiée.
alter table public.travaux_factures
  add column if not exists categorie text check (categorie in ('syndic'));
