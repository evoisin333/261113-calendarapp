-- 11_sorties_journee.sql
-- Onglet Voyages : une étape peut être une sortie à la journée (on revient dormir à l'étape d'avant).
-- Rejouable sans erreur. À lancer dans Supabase → SQL Editor (après 10_lieux_dormir.sql).

alter table public.lieux add column if not exists sortie_journee boolean not null default false;

-- Une étape ne peut pas être à la fois « juste pour dormir » et « sortie à la journée »
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lieux_dormir_ou_sortie') then
    alter table public.lieux add constraint lieux_dormir_ou_sortie check (not (juste_dormir and sortie_journee));
  end if;
end $$;

grant insert (sortie_journee), update (sortie_journee) on public.lieux to authenticated;

-- Vérification (seul résultat affiché dans le SQL Editor)
-- Attendu : true | true | true
select
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'lieux' and column_name = 'sortie_journee') as colonne_ok,
  has_column_privilege('authenticated', 'public.lieux', 'sortie_journee', 'update') as modifiable,
  exists (select 1 from pg_constraint where conname = 'lieux_dormir_ou_sortie') as regle_ok;
