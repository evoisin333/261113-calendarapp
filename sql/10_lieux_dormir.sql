-- 10_lieux_dormir.sql
-- Onglet Voyages : une étape peut ne servir qu'à dormir (affichée avec 🛏️, sans numéro).
-- Rejouable sans erreur. À lancer dans Supabase → SQL Editor (après 09_randonnees_logements.sql).

alter table public.lieux add column if not exists juste_dormir boolean not null default false;

grant insert (juste_dormir), update (juste_dormir) on public.lieux to authenticated;

-- Vérification (seul résultat affiché dans le SQL Editor)
-- Attendu : true | true | false
select
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'lieux' and column_name = 'juste_dormir') as colonne_ok,
  has_column_privilege('authenticated', 'public.lieux', 'juste_dormir', 'update') as modifiable,
  has_column_privilege('anon', 'public.lieux', 'juste_dormir', 'select') as anon_voit;
