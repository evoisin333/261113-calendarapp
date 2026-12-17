-- 13_voyages_plus.sql
-- Onglet Voyages : valise (modèles + liste par voyage), carnet de bord, catégories des « À voir »,
-- « Pour » (qui profite d'une dépense) et remboursements entre vous, pays des lieux.
-- Rejouable sans erreur. À lancer dans Supabase → SQL Editor (après 12_photos_randonnees.sql).


-- 1) Valise : modèles partagés (Plage, Rando…) et leurs objets
create table if not exists public.valise_modeles (
  id       bigint generated always as identity primary key,
  nom      text not null unique check (char_length(nom) between 1 and 40),
  cree_le  timestamptz not null default now()
);
create table if not exists public.valise_modeles_objets (
  id         bigint generated always as identity primary key,
  modele_id  bigint not null references public.valise_modeles (id) on delete cascade,
  nom        text not null check (char_length(nom) between 1 and 80),
  rubrique   text not null default 'divers' check (rubrique in ('vetements', 'toilette', 'papiers', 'electronique', 'divers')),
  unique (modele_id, nom)
);
create index if not exists valise_modeles_objets_modele_idx on public.valise_modeles_objets (modele_id);

-- La liste d'un voyage : chaque objet se coche, et appartient à Emma, Mattia ou vous deux (vide)
create table if not exists public.valise_objets (
  id         bigint generated always as identity primary key,
  voyage_id  bigint not null references public.voyages (id) on delete cascade,
  nom        text not null check (char_length(nom) between 1 and 80),
  rubrique   text not null default 'divers' check (rubrique in ('vetements', 'toilette', 'papiers', 'electronique', 'divers')),
  a_qui      uuid references public.membres (user_id),
  coche      boolean not null default false,
  cree_le    timestamptz not null default now()
);
create index if not exists valise_objets_voyage_idx on public.valise_objets (voyage_id);


-- 2) Carnet de bord : un texte par jour du voyage, avec une photo du jour
create table if not exists public.carnet_jours (
  voyage_id   bigint not null references public.voyages (id) on delete cascade,
  jour        date not null,
  texte       text check (char_length(texte) <= 10000),
  photo_id    bigint references public.photos_lieux (id) on delete set null,
  modifie_le  timestamptz not null default now(),
  primary key (voyage_id, jour)
);
drop trigger if exists carnet_jours_modifie_le on public.carnet_jours;
create trigger carnet_jours_modifie_le before update on public.carnet_jours
  for each row execute function prive.maj_modifie_le();


-- 3) Catégorie d'un « À voir » (les points existants passent en « autre »)
alter table public.points_a_voir add column if not exists categorie text not null default 'autre';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'points_a_voir_categorie_check') then
    alter table public.points_a_voir add constraint points_a_voir_categorie_check
      check (categorie in ('monument', 'musee', 'resto', 'cafe', 'plage', 'nature', 'shopping', 'autre'));
  end if;
end $$;
grant insert (categorie), update (categorie) on public.points_a_voir to authenticated;


-- 4) « Pour » : à qui profite une réservation ou une dépense (vide = vous deux)
alter table public.reservations add column if not exists pour_qui uuid references public.membres (user_id);
alter table public.depenses_voyage add column if not exists pour_qui uuid references public.membres (user_id);
grant insert (pour_qui), update (pour_qui) on public.reservations to authenticated;
grant insert (pour_qui), update (pour_qui) on public.depenses_voyage to authenticated;

-- Remboursement entre vous = une « dépense » de catégorie « reglement » (hors budget)
alter table public.depenses_voyage drop constraint if exists depenses_voyage_categorie_check;
alter table public.depenses_voyage add constraint depenses_voyage_categorie_check
  check (categorie in ('repas', 'transport', 'activite', 'shopping', 'autre', 'reglement'));


-- 5) Pays d'un lieu (code à 2 lettres, ex. « it »), pour les statistiques
alter table public.lieux add column if not exists pays text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lieux_pays_check') then
    alter table public.lieux add constraint lieux_pays_check check (pays ~ '^[a-z]{2}$');
  end if;
end $$;
grant insert (pays), update (pays) on public.lieux to authenticated;


-- 6) Sécurité des nouvelles tables : RLS, tout réservé aux membres
do $$
declare
  nom_table text;
begin
  foreach nom_table in array array['valise_modeles', 'valise_modeles_objets', 'valise_objets', 'carnet_jours'] loop
    execute format('alter table public.%I enable row level security', nom_table);
    execute format('drop policy if exists %I on public.%I', nom_table || ' : tout pour les membres', nom_table);
    execute format('create policy %I on public.%I for all to authenticated
                    using ((select prive.est_membre())) with check ((select prive.est_membre()))',
                   nom_table || ' : tout pour les membres', nom_table);
    execute format('revoke all on public.%I from anon, authenticated', nom_table);
    execute format('grant select, delete on public.%I to authenticated', nom_table);
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = nom_table) then
      execute format('alter publication supabase_realtime add table public.%I', nom_table);
    end if;
  end loop;
end $$;

grant insert (nom), update (nom) on public.valise_modeles to authenticated;
grant insert (modele_id, nom, rubrique), update (nom, rubrique) on public.valise_modeles_objets to authenticated;
grant insert (voyage_id, nom, rubrique, a_qui, coche), update (nom, rubrique, a_qui, coche) on public.valise_objets to authenticated;
grant insert (voyage_id, jour, texte, photo_id), update (texte, photo_id) on public.carnet_jours to authenticated;


-- 7) Modèles de départ (ajoutés une seule fois ; modifiables ensuite dans l'appli)
insert into public.valise_modeles (nom)
select m from unnest(array['Plage', 'Rando', 'Ville', 'Hiver']) as m
where not exists (select 1 from public.valise_modeles);

insert into public.valise_modeles_objets (modele_id, nom, rubrique)
select mo.id, o.nom, o.rubrique
from (values
  ('Plage', 'Maillots de bain', 'vetements'), ('Plage', 'Serviettes de plage', 'divers'), ('Plage', 'Crème solaire', 'toilette'),
  ('Plage', 'Lunettes de soleil', 'divers'), ('Plage', 'Chapeau / casquette', 'vetements'), ('Plage', 'Tongs', 'vetements'),
  ('Plage', 'Après-soleil', 'toilette'), ('Plage', 'Livre', 'divers'),
  ('Rando', 'Chaussures de rando', 'vetements'), ('Rando', 'Chaussettes de rando', 'vetements'), ('Rando', 'Veste de pluie', 'vetements'),
  ('Rando', 'Polaire', 'vetements'), ('Rando', 'Sac à dos', 'divers'), ('Rando', 'Gourde', 'divers'), ('Rando', 'Trousse de secours', 'toilette'),
  ('Rando', 'Crème solaire', 'toilette'), ('Rando', 'Batterie externe', 'electronique'), ('Rando', 'Frontale', 'electronique'),
  ('Ville', 'Chaussures confortables', 'vetements'), ('Ville', 'Tenue pour le soir', 'vetements'), ('Ville', 'Petit sac', 'divers'),
  ('Ville', 'Chargeurs', 'electronique'), ('Ville', 'Batterie externe', 'electronique'), ('Ville', 'Parapluie', 'divers'),
  ('Hiver', 'Doudoune', 'vetements'), ('Hiver', 'Bonnet', 'vetements'), ('Hiver', 'Gants', 'vetements'), ('Hiver', 'Écharpe', 'vetements'),
  ('Hiver', 'Sous-vêtements chauds', 'vetements'), ('Hiver', 'Baume à lèvres', 'toilette'), ('Hiver', 'Crème hydratante', 'toilette'),
  ('Plage', 'Carte d''identité', 'papiers'), ('Rando', 'Carte d''identité', 'papiers'), ('Ville', 'Carte d''identité', 'papiers'),
  ('Hiver', 'Carte d''identité', 'papiers'), ('Ville', 'Carte bancaire', 'papiers'), ('Rando', 'Carte de la mutuelle / DKV', 'papiers')
) as o (modele, nom, rubrique)
join public.valise_modeles mo on mo.nom = o.modele
on conflict (modele_id, nom) do nothing;


-- 8) Vérification (seul résultat affiché dans le SQL Editor)
-- Attendu : true | 4 | false | 4 | true | true
select
  (select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname in ('valise_modeles', 'valise_modeles_objets', 'valise_objets', 'carnet_jours')) as rls_partout,
  (select count(*) from pg_policies where schemaname = 'public'
     and tablename in ('valise_modeles', 'valise_modeles_objets', 'valise_objets', 'carnet_jours')) as nb_regles,
  has_table_privilege('anon', 'public.valise_objets', 'select') as anon_voit,
  (select count(*) from pg_publication_tables where pubname = 'supabase_realtime'
     and tablename in ('valise_modeles', 'valise_modeles_objets', 'valise_objets', 'carnet_jours')) as temps_reel,
  has_column_privilege('authenticated', 'public.depenses_voyage', 'pour_qui', 'update') as pour_qui_ok,
  (select count(*) >= 4 from public.valise_modeles) as modeles_ok;
