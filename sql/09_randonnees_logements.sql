-- 09_randonnees_logements.sql
-- Onglet Voyages : randonnées importées depuis un fichier GPX (ex. export Komoot),
-- et position sur la carte des réservations (logements surtout).
-- Rejouable sans erreur. À lancer dans Supabase → SQL Editor (après 08_voyages.sql).


-- 1) Réservations : position sur la carte (facultative ; les deux ou aucune)
alter table public.reservations add column if not exists latitude double precision
  check (latitude between -90 and 90);
alter table public.reservations add column if not exists longitude double precision
  check (longitude between -180 and 180);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reservations_position_complete') then
    alter table public.reservations add constraint reservations_position_complete
      check ((latitude is null) = (longitude is null));
  end if;
end $$;

grant insert (latitude, longitude), update (latitude, longitude) on public.reservations to authenticated;


-- 2) Randonnées : rattachées à un lieu, tracé allégé gardé dans la base
--    trace = [[latitude, longitude], …] (2 à 2000 points), lisible hors connexion
create table if not exists public.randonnees (
  id          bigint generated always as identity primary key,
  lieu_id     bigint not null references public.lieux (id) on delete cascade,
  nom         text not null check (char_length(nom) between 1 and 120),
  jour        date,
  distance_m  integer check (distance_m >= 0),        -- calculée depuis le GPX
  denivele_m  integer check (denivele_m >= 0),        -- dénivelé positif, calculé depuis le GPX
  trace       jsonb not null check (jsonb_typeof(trace) = 'array' and jsonb_array_length(trace) between 2 and 2000),
  lien        text check (lien ~* '^https?://' and char_length(lien) <= 500),   -- ex. la rando sur Komoot
  cree_le     timestamptz not null default now(),
  modifie_le  timestamptz not null default now()
);
create index if not exists randonnees_lieu_idx on public.randonnees (lieu_id);

drop trigger if exists randonnees_modifie_le on public.randonnees;
create trigger randonnees_modifie_le before update on public.randonnees
  for each row execute function prive.maj_modifie_le();


-- 3) Sécurité : RLS, tout réservé aux membres
alter table public.randonnees enable row level security;
drop policy if exists "randonnees : tout pour les membres" on public.randonnees;
create policy "randonnees : tout pour les membres" on public.randonnees for all to authenticated
  using ((select prive.est_membre())) with check ((select prive.est_membre()));

revoke all on public.randonnees from anon, authenticated;
grant select, delete on public.randonnees to authenticated;
grant insert (lieu_id, nom, jour, distance_m, denivele_m, trace, lien),
      update (nom, jour, lien)
  on public.randonnees to authenticated;


-- 4) Temps réel
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'randonnees'
  ) then
    alter publication supabase_realtime add table public.randonnees;
  end if;
end $$;


-- 5) Vérification (seul résultat affiché dans le SQL Editor)
-- Attendu : true | 1 | false | true | false | true
select
  (select relrowsecurity from pg_class where oid = 'public.randonnees'::regclass) as rls_randonnees,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'randonnees') as nb_regles,
  has_table_privilege('anon', 'public.randonnees', 'select') as anon_voit_randonnees,
  has_column_privilege('authenticated', 'public.reservations', 'latitude', 'update') as position_resa_modifiable,
  has_column_privilege('authenticated', 'public.randonnees', 'trace', 'update') as trace_modifiable,
  exists (select 1 from pg_publication_tables
          where pubname = 'supabase_realtime' and tablename = 'randonnees') as temps_reel;
