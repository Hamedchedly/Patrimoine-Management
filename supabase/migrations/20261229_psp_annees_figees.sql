-- ANNÉE FIGÉE DANS UNE PROGRAMMATION PLURIANNUELLE (page Préparation PSP).
--
-- Le statut « figee » bloque TOUTE la programmation, devis compris. Ici, seule une année est
-- verrouillée : ses montants, ses tranches et ses enveloppes ne bougent plus, les autres
-- années restent ajustables, et les devis, dates et commandes continuent.
--
--   · annees_figees   : années verrouillées (vide par défaut, donc aucun effet immédiat).
--   · reference_figee : copie des opérations au moment du verrouillage, pour montrer ensuite
--                       quelles tranches de l'année suivante ont bougé.
--
-- Autorise aussi les enveloppes de l'année qui suit la période (préparation de 2032).
-- Aucune donnée existante n'est modifiée. Idempotent.

alter table public.psp_programmations
  add column if not exists annees_figees integer[] not null default '{}',
  add column if not exists reference_figee jsonb;

create or replace function public.proteger_lignes_annees_figees()
returns trigger language plpgsql as $$
declare
  a integer;
  avant numeric;
  apres numeric;
begin
  for a in
    select distinct unnest(p.annees_figees) from public.psp_programmations p
    where (tg_op <> 'INSERT' and p.id = old.programmation_id)
       or (tg_op <> 'DELETE' and p.id = new.programmation_id)
  loop
    avant := case when tg_op = 'INSERT' then 0
                  else coalesce((old.programme ->> a::text)::numeric, 0) end;
    apres := case when tg_op = 'DELETE' then 0
                  else coalesce((new.programme ->> a::text)::numeric, 0) end;
    if avant <> apres then
      raise exception 'L''année % est figée : ses opérations et ses montants ne changent plus.', a;
    end if;
    if tg_op = 'UPDATE' and avant > 0 and (
      new.tranche_code is distinct from old.tranche_code
      or new.categorie is distinct from old.categorie
      or new.programmation_id is distinct from old.programmation_id
    ) then
      raise exception 'L''année % est figée : la tranche et la catégorie de cette opération ne changent plus.', a;
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists proteger_lignes_annees_figees on public.psp_lignes;
create trigger proteger_lignes_annees_figees before insert or update or delete
  on public.psp_lignes
  for each row execute function public.proteger_lignes_annees_figees();

create or replace function public.proteger_enveloppes_annees_figees()
returns trigger language plpgsql as $$
declare
  pid uuid := case when tg_op = 'DELETE' then old.programmation_id else new.programmation_id end;
  a integer := case when tg_op = 'DELETE' then old.annee else new.annee end;
begin
  if exists (
    select 1 from public.psp_programmations p where p.id = pid and a = any (p.annees_figees)
  )
  -- Réenregistrer la même valeur reste permis (la page envoie toute la grille).
  and (tg_op = 'DELETE' or not exists (
    select 1 from public.psp_enveloppes e
    where e.programmation_id = pid and e.annee = a
      and e.categorie = new.categorie and e.montant = new.montant
  )) then
    raise exception 'L''année % est figée : ses enveloppes ne changent plus.', a;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists proteger_enveloppes_annees_figees on public.psp_enveloppes;
create trigger proteger_enveloppes_annees_figees before insert or update or delete
  on public.psp_enveloppes
  for each row execute function public.proteger_enveloppes_annees_figees();

create or replace function public.check_psp_enveloppe_periode()
returns trigger language plpgsql as $$
declare
  debut integer;
  fin integer;
begin
  select p.annee_debut, p.annee_fin into debut, fin
  from public.psp_programmations p where p.id = new.programmation_id;
  if debut is not null and (new.annee < debut or new.annee > fin + 1) then
    raise exception 'Année % hors période %-% de la programmation', new.annee, debut, fin + 1;
  end if;
  return new;
end $$;

-- Retour arrière :
--   drop trigger if exists proteger_lignes_annees_figees on public.psp_lignes;
--   drop trigger if exists proteger_enveloppes_annees_figees on public.psp_enveloppes;
--   alter table public.psp_programmations drop column annees_figees, drop column reference_figee;
