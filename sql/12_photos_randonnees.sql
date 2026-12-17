-- 12_photos_randonnees.sql
-- Onglet Voyages : une photo d'un lieu peut être rattachée à une de ses randonnées.
-- Rejouable sans erreur. À lancer dans Supabase → SQL Editor (après 11_sorties_journee.sql).

alter table public.photos_lieux add column if not exists randonnee_id bigint;

do $$
begin
  -- Sert à vérifier qu'une photo pointe une rando du même lieu
  if not exists (select 1 from pg_constraint where conname = 'randonnees_id_lieu_unique') then
    alter table public.randonnees add constraint randonnees_id_lieu_unique unique (id, lieu_id);
  end if;
  -- Rando supprimée : la photo reste dans le lieu (randonnee_id vidé)
  if not exists (select 1 from pg_constraint where conname = 'photos_lieux_randonnee_fk') then
    alter table public.photos_lieux add constraint photos_lieux_randonnee_fk
      foreign key (randonnee_id, lieu_id) references public.randonnees (id, lieu_id)
      on delete set null (randonnee_id);
  end if;
end $$;

create index if not exists photos_lieux_randonnee_idx on public.photos_lieux (randonnee_id, lieu_id);

grant insert (randonnee_id) on public.photos_lieux to authenticated;

-- Vérification (seul résultat affiché dans le SQL Editor)
-- Attendu : true | true | false
select
  exists (select 1 from pg_constraint where conname = 'photos_lieux_randonnee_fk') as lien_rando_ok,
  has_column_privilege('authenticated', 'public.photos_lieux', 'randonnee_id', 'insert') as ajout_ok,
  has_column_privilege('authenticated', 'public.photos_lieux', 'randonnee_id', 'update') as modifiable;
