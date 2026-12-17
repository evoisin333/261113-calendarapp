-- 08_voyages.sql
-- Onglet Voyages : souvenirs (lieux, trajets, photos) et préparation (à voir,
-- programme du jour, réservations, budget).
-- Rejouable sans erreur. À lancer dans Supabase → SQL Editor (après 02 et 03).
--
-- Rangement des fichiers (photos et pièces jointes) : espace PRIVÉ « voyages »,
-- un dossier par voyage : <id du voyage>/<nom du fichier>.
-- ⚠️ La base n'efface pas les fichiers toute seule : l'appli supprime les fichiers
-- d'abord, puis la ligne (comme pour les remboursements).


-- 1) Voyages
create table if not exists public.voyages (
  id          bigint generated always as identity primary key,
  titre       text not null check (char_length(titre) between 1 and 80),   -- ex. « Sicile »
  couleur     text not null default '#C0503A' check (couleur ~ '^#[0-9A-Fa-f]{6}$'),
  date_debut  date,
  date_fin    date,
  budget      numeric(10,2) check (budget >= 0),                          -- en euros, facultatif
  notes       text check (char_length(notes) <= 2000),
  cree_le     timestamptz not null default now(),
  modifie_le  timestamptz not null default now(),
  check (date_fin >= date_debut)
);

-- Taux de change du voyage : combien d'unités pour 1 € (ex. MAD → 10,9)
create table if not exists public.taux_devises (
  voyage_id     bigint not null references public.voyages (id) on delete cascade,
  devise        text not null check (devise ~ '^[A-Z]{3}$' and devise <> 'EUR'),
  pour_un_euro  numeric(12,4) not null check (pour_un_euro > 0),
  primary key (voyage_id, devise)
);


-- 2) Lieux (étapes du voyage) et leurs photos
create table if not exists public.lieux (
  id                 bigint generated always as identity primary key,
  voyage_id          bigint not null references public.voyages (id) on delete cascade,
  nom                text not null check (char_length(nom) between 1 and 100),
  latitude           double precision not null check (latitude between -90 and 90),
  longitude          double precision not null check (longitude between -180 and 180),
  arrivee            date,
  depart             date,
  transport_arrivee  text check (transport_arrivee in
                       ('voiture', 'avion', 'bateau', 'train', 'bus', 'a_pied', 'velo', 'autre')),
  note               text check (char_length(note) <= 2000),
  cree_le            timestamptz not null default now(),
  modifie_le         timestamptz not null default now(),
  check (depart >= arrivee),
  unique (id, voyage_id)   -- sert à vérifier qu'une réservation pointe un lieu du même voyage
);
create index if not exists lieux_voyage_idx on public.lieux (voyage_id);

-- Une photo = une grande image (2048 px) + une miniature pour les grilles
create table if not exists public.photos_lieux (
  id                bigint generated always as identity primary key,
  lieu_id           bigint not null references public.lieux (id) on delete cascade,
  chemin            text not null unique check (chemin ~ '^[0-9]+/[A-Za-z0-9._-]+$'),
  chemin_miniature  text not null unique check (chemin_miniature ~ '^[0-9]+/[A-Za-z0-9._-]+$'),
  largeur           smallint check (largeur > 0),    -- pour réserver la place avant le chargement
  hauteur           smallint check (hauteur > 0),
  cree_le           timestamptz not null default now()
);
create index if not exists photos_lieux_lieu_idx on public.photos_lieux (lieu_id);


-- 3) Points « à voir » d'un lieu (monuments, musées…)
create table if not exists public.points_a_voir (
  id                  bigint generated always as identity primary key,
  lieu_id             bigint not null references public.lieux (id) on delete cascade,
  nom                 text not null check (char_length(nom) between 1 and 120),
  description         text check (char_length(description) <= 5000),
  source_description  text check (source_description ~* '^https?://' and char_length(source_description) <= 500),  -- lien Wikipédia (crédit)
  lien                text check (lien ~* '^https?://' and char_length(lien) <= 500),
  latitude            double precision check (latitude between -90 and 90),
  longitude           double precision check (longitude between -180 and 180),
  deja_vu             boolean not null default false,
  ordre               smallint not null default 0,
  cree_le             timestamptz not null default now(),
  modifie_le          timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  unique (id, lieu_id)
);
create index if not exists points_a_voir_lieu_idx on public.points_a_voir (lieu_id);


-- 4) Programme du jour : des moments (Matin, Après-midi…) et leurs arrêts dans l'ordre
create table if not exists public.moments (
  id       bigint generated always as identity primary key,
  lieu_id  bigint not null references public.lieux (id) on delete cascade,
  jour     date not null,
  nom      text not null check (char_length(nom) between 1 and 40),
  mode     text not null default 'marche' check (mode in ('marche', 'transports', 'voiture', 'velo')),
  ordre    smallint not null default 0,
  unique (id, lieu_id)
);
create index if not exists moments_lieu_idx on public.moments (lieu_id, jour);

-- lieu_id est répété ici pour que la base refuse un arrêt pris dans un autre lieu
create table if not exists public.arrets_moment (
  moment_id  bigint not null,
  point_id   bigint not null,
  lieu_id    bigint not null,
  ordre      smallint not null default 0,
  primary key (moment_id, point_id),
  foreign key (moment_id, lieu_id) references public.moments (id, lieu_id) on delete cascade,
  foreign key (point_id, lieu_id) references public.points_a_voir (id, lieu_id) on delete cascade
);
create index if not exists arrets_moment_point_idx on public.arrets_moment (point_id, lieu_id);


-- 5) Réservations et leurs pièces jointes
--    debut / fin : heure LOCALE de l'endroit, sans fuseau (type « timestamp »).
--    Ex. check-in 15:00 à Marrakech → affiché 15:00, quel que soit le réglage du téléphone.
create table if not exists public.reservations (
  id          bigint generated always as identity primary key,
  voyage_id   bigint not null references public.voyages (id) on delete cascade,
  lieu_id     bigint,
  type        text not null check (type in ('logement', 'vol', 'train', 'bateau', 'voiture', 'activite', 'autre')),
  titre       text not null check (char_length(titre) between 1 and 120),
  debut       timestamp,
  fin         timestamp,
  code        text check (char_length(code) <= 100),
  adresse     text check (char_length(adresse) <= 300),
  lien        text check (lien ~* '^https?://' and char_length(lien) <= 500),
  montant     numeric(10,2) check (montant >= 0),
  devise      text not null default 'EUR' check (devise ~ '^[A-Z]{3}$'),
  paye        boolean not null default false,
  paye_par    uuid references public.membres (user_id),   -- vide = Commun
  notes       text check (char_length(notes) <= 2000),
  cree_le     timestamptz not null default now(),
  modifie_le  timestamptz not null default now(),
  check (fin >= debut),
  -- le lieu doit être dans le même voyage ; s'il est supprimé, la réservation reste (sans lieu)
  foreign key (lieu_id, voyage_id) references public.lieux (id, voyage_id) on delete set null (lieu_id)
);
create index if not exists reservations_voyage_idx on public.reservations (voyage_id);
create index if not exists reservations_lieu_idx on public.reservations (lieu_id, voyage_id);

create table if not exists public.pieces_jointes (
  id              bigint generated always as identity primary key,
  reservation_id  bigint not null references public.reservations (id) on delete cascade,
  chemin          text not null unique check (chemin ~ '^[0-9]+/[A-Za-z0-9._-]+$'),
  nom_fichier     text not null check (char_length(nom_fichier) between 1 and 200),   -- nom affiché
  cree_le         timestamptz not null default now()
);
create index if not exists pieces_jointes_reservation_idx on public.pieces_jointes (reservation_id);


-- 6) Autres dépenses du voyage (essence, souk, restaurants…)
create table if not exists public.depenses_voyage (
  id          bigint generated always as identity primary key,
  voyage_id   bigint not null references public.voyages (id) on delete cascade,
  libelle     text not null check (char_length(libelle) between 1 and 100),
  categorie   text not null default 'autre' check (categorie in ('repas', 'transport', 'activite', 'shopping', 'autre')),
  jour        date,
  montant     numeric(10,2) not null check (montant >= 0),
  devise      text not null default 'EUR' check (devise ~ '^[A-Z]{3}$'),
  paye_par    uuid references public.membres (user_id),   -- vide = Commun
  cree_le     timestamptz not null default now(),
  modifie_le  timestamptz not null default now()
);
create index if not exists depenses_voyage_voyage_idx on public.depenses_voyage (voyage_id);


-- 7) modifie_le mis à jour automatiquement (fonction créée dans 02_base.sql)
do $$
declare
  nom_table text;
begin
  foreach nom_table in array array['voyages', 'lieux', 'points_a_voir', 'reservations', 'depenses_voyage'] loop
    execute format('drop trigger if exists %I on public.%I', nom_table || '_modifie_le', nom_table);
    execute format('create trigger %I before update on public.%I
                    for each row execute function prive.maj_modifie_le()', nom_table || '_modifie_le', nom_table);
  end loop;
end $$;


-- 8) Sécurité : RLS sur chaque table, tout réservé aux membres
do $$
declare
  nom_table text;
begin
  foreach nom_table in array array['voyages', 'taux_devises', 'lieux', 'photos_lieux', 'points_a_voir',
                                   'moments', 'arrets_moment', 'reservations', 'pieces_jointes', 'depenses_voyage'] loop
    execute format('alter table public.%I enable row level security', nom_table);
    execute format('drop policy if exists %I on public.%I', nom_table || ' : tout pour les membres', nom_table);
    execute format('create policy %I on public.%I for all to authenticated
                    using ((select prive.est_membre())) with check ((select prive.est_membre()))',
                   nom_table || ' : tout pour les membres', nom_table);
    -- Droits par l'API : on repart de zéro, puis lecture + suppression ; écriture colonne par colonne plus bas
    execute format('revoke all on public.%I from anon, authenticated', nom_table);
    execute format('grant select, delete on public.%I to authenticated', nom_table);
  end loop;
end $$;

grant insert (titre, couleur, date_debut, date_fin, budget, notes),
      update (titre, couleur, date_debut, date_fin, budget, notes)
  on public.voyages to authenticated;
grant insert (voyage_id, devise, pour_un_euro), update (pour_un_euro)
  on public.taux_devises to authenticated;
grant insert (voyage_id, nom, latitude, longitude, arrivee, depart, transport_arrivee, note),
      update (nom, latitude, longitude, arrivee, depart, transport_arrivee, note)
  on public.lieux to authenticated;
grant insert (lieu_id, chemin, chemin_miniature, largeur, hauteur)
  on public.photos_lieux to authenticated;
grant insert (lieu_id, nom, description, source_description, lien, latitude, longitude, deja_vu, ordre),
      update (nom, description, source_description, lien, latitude, longitude, deja_vu, ordre)
  on public.points_a_voir to authenticated;
grant insert (lieu_id, jour, nom, mode, ordre), update (jour, nom, mode, ordre)
  on public.moments to authenticated;
grant insert (moment_id, point_id, lieu_id, ordre), update (ordre)
  on public.arrets_moment to authenticated;
grant insert (voyage_id, lieu_id, type, titre, debut, fin, code, adresse, lien, montant, devise, paye, paye_par, notes),
      update (lieu_id, type, titre, debut, fin, code, adresse, lien, montant, devise, paye, paye_par, notes)
  on public.reservations to authenticated;
grant insert (reservation_id, chemin, nom_fichier), update (nom_fichier)
  on public.pieces_jointes to authenticated;
grant insert (voyage_id, libelle, categorie, jour, montant, devise, paye_par),
      update (libelle, categorie, jour, montant, devise, paye_par)
  on public.depenses_voyage to authenticated;


-- 9) Temps réel : une modification sur un téléphone apparaît sur l'autre
do $$
declare
  nom_table text;
begin
  foreach nom_table in array array['voyages', 'taux_devises', 'lieux', 'photos_lieux', 'points_a_voir',
                                   'moments', 'arrets_moment', 'reservations', 'pieces_jointes', 'depenses_voyage'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = nom_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', nom_table);
    end if;
  end loop;
end $$;


-- 10) Fichiers : espace de stockage PRIVÉ « voyages »
--     Photos (JPEG réduits par l'appli) et pièces jointes (PDF, JPEG, PNG), 5 Mo max par fichier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voyages', 'voyages', false, 5242880,
        array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lire / ajouter / supprimer : seulement les membres ; ajout seulement dans le dossier d'un voyage existant
drop policy if exists "voyages : lecture membres" on storage.objects;
create policy "voyages : lecture membres" on storage.objects
  for select to authenticated
  using (bucket_id = 'voyages' and (select prive.est_membre()));

drop policy if exists "voyages : ajout membres" on storage.objects;
create policy "voyages : ajout membres" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'voyages'
    and (select prive.est_membre())
    and name ~ '^[0-9]+/[A-Za-z0-9._-]+$'
    and exists (
      select 1 from public.voyages v
      where v.id = ((storage.foldername(name))[1])::bigint
    )
  );

drop policy if exists "voyages : suppression membres" on storage.objects;
create policy "voyages : suppression membres" on storage.objects
  for delete to authenticated
  using (bucket_id = 'voyages' and (select prive.est_membre()));


-- 11) Vérification (seul résultat affiché dans le SQL Editor)
-- Attendu : true | 10 | false | false | 10 | false | 3
select
  (select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname in ('voyages', 'taux_devises', 'lieux', 'photos_lieux', 'points_a_voir',
       'moments', 'arrets_moment', 'reservations', 'pieces_jointes', 'depenses_voyage')) as rls_partout,
  (select count(*) from pg_policies
     where schemaname = 'public' and tablename in ('voyages', 'taux_devises', 'lieux', 'photos_lieux', 'points_a_voir',
       'moments', 'arrets_moment', 'reservations', 'pieces_jointes', 'depenses_voyage')) as nb_regles,
  has_table_privilege('anon', 'public.reservations', 'select') as anon_voit_reservations,
  has_column_privilege('authenticated', 'public.photos_lieux', 'chemin', 'update') as chemin_photo_modifiable,
  (select count(*) from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public'
       and tablename in ('voyages', 'taux_devises', 'lieux', 'photos_lieux', 'points_a_voir',
         'moments', 'arrets_moment', 'reservations', 'pieces_jointes', 'depenses_voyage')) as temps_reel,
  (select public from storage.buckets where id = 'voyages') as fichiers_publics,
  (select count(*) from pg_policies
     where schemaname = 'storage' and tablename = 'objects' and policyname like 'voyages :%') as regles_fichiers;
