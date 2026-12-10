-- Personas: el perfil del que cuelgan las fichas de jugador (una por temporada), la de entrenador
-- y la cuenta. Pagos y entregas siguen colgando de la ficha de jugador; esta migración no los toca.
-- Prerequisites: 20261210130000_coaches_clothing_notes.sql, 20261210140000_deactivated_on.sql
--
-- COMPATIBLE con la app publicada y con Team Manager: solo añade. Las fichas conservan sus
-- columnas como copia, y los disparadores mantienen iguales persona y fichas.
-- Al rellenar no cambia ningún dato existente. Se aplica entera o no; se puede repetir.

begin;

create table if not exists public.personas (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  birth_date date,
  gender text,
  dni text,
  address text,
  address_street_type text,
  address_street text,
  address_number text,
  address_door text,
  address_postal_code text,
  address_municipality text,
  address_province text,
  birth_country text,
  nationality text,
  clothing_size public.clothing_size,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz
);

comment on table public.personas is
  'Perfil de una persona. Sus fichas (players, coaches) guardan copia de estos datos.';

alter table public.personas enable row level security;
revoke all on public.personas from anon, authenticated;
grant select, insert, update, delete on public.personas to service_role;

alter table public.players add column if not exists person_id uuid references public.personas (id);
alter table public.coaches add column if not exists person_id uuid references public.personas (id);
alter table public.users
  add column if not exists person_id uuid references public.personas (id) on delete set null;

create or replace function public.normalize_dni(value text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(lower(regexp_replace(coalesce(value, ''), '[\s.\-]', '', 'g')), '')
$$;

create index if not exists personas_dni_idx on public.personas (public.normalize_dni(dni));

/**
 * Persona con ese DNI a la que se puede unir una ficha. No une si la fecha de nacimiento no
 * cuadra, ni si ya tiene ficha de ese tipo (jugador de esa temporada, o entrenador si
 * `p_season` es null). Nunca por nombre.
 */
create or replace function public.persona_match(p_dni text, p_birth date, p_season text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from public.personas p
  where public.normalize_dni(p.dni) = public.normalize_dni(p_dni)
    and (p.birth_date is null or p_birth is null or p.birth_date = p_birth)
    and not case
      when p_season is null then
        exists (select 1 from public.coaches c where c.person_id = p.id)
      else
        exists (select 1 from public.players j where j.person_id = p.id and j.season = p_season)
    end
  order by p.created_at
  limit 1
$$;

/** Persona nueva con los datos de una ficha (las claves que no son de persona se ignoran). */
create or replace function public.persona_create(p_data jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.personas;
begin
  v_row := jsonb_populate_record(null::public.personas, p_data);
  v_row.id := gen_random_uuid();
  v_row.created_at := timezone('utc'::text, now());
  v_row.updated_at := null;
  insert into public.personas select v_row.*;
  return v_row.id;
end;
$$;

/** Escribe en la persona las claves de `p_patch` (solo si algo cambia). */
create or replace function public.persona_write(p_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.personas;
  v_new public.personas;
begin
  select * into v_old from public.personas where id = p_id for update;
  if not found then
    return;
  end if;

  v_new := jsonb_populate_record(v_old, p_patch - 'id' - 'created_at' - 'updated_at');
  -- Los nombres son obligatorios.
  v_new.first_name := coalesce(v_new.first_name, v_old.first_name);
  v_new.last_name := coalesce(v_new.last_name, v_old.last_name);
  if v_new is not distinct from v_old then
    return;
  end if;

  update public.personas set
    first_name = v_new.first_name,
    last_name = v_new.last_name,
    birth_date = v_new.birth_date,
    gender = v_new.gender,
    dni = v_new.dni,
    address = v_new.address,
    address_street_type = v_new.address_street_type,
    address_street = v_new.address_street,
    address_number = v_new.address_number,
    address_door = v_new.address_door,
    address_postal_code = v_new.address_postal_code,
    address_municipality = v_new.address_municipality,
    address_province = v_new.address_province,
    birth_country = v_new.birth_country,
    nationality = v_new.nationality,
    clothing_size = v_new.clothing_size,
    updated_at = timezone('utc'::text, now())
  where id = p_id;
end;
$$;

revoke execute on function public.persona_match(text, date, text) from public, anon, authenticated;
revoke execute on function public.persona_create(jsonb) from public, anon, authenticated;
revoke execute on function public.persona_write(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rellenar las fichas actuales (sin tocar sus datos)
-- ---------------------------------------------------------------------------

-- El disparador de nombre completo reescribiría `full_name` y `updated_at` al poner person_id.
alter table public.players disable trigger players_sync_full_name_trg;

do $$
declare
  r record;
  v_person uuid;
  v_data jsonb;
begin
  -- Jugadores, de la temporada más reciente a la más antigua: manda el dato más nuevo.
  for r in
    select * from public.players where person_id is null order by season desc, created_at desc
  loop
    v_data := to_jsonb(r) - 'person_id';
    v_person := public.persona_match(r.dni, r.birth_date, r.season);
    if v_person is null then
      v_person := public.persona_create(v_data);
    else
      -- Solo rellena huecos.
      perform public.persona_write(
        v_person,
        jsonb_strip_nulls(v_data)
          || jsonb_strip_nulls((select to_jsonb(p) from public.personas p where p.id = v_person))
      );
    end if;
    update public.players set person_id = v_person where id = r.id;
  end loop;

  -- Entrenadores: primero por la ficha de jugador que ya tenían unida, después por DNI.
  for r in select * from public.coaches where person_id is null order by created_at
  loop
    v_data := to_jsonb(r) - 'person_id';
    v_person := null;
    if r.player_id is not null then
      select person_id into v_person from public.players where id = r.player_id;
    end if;
    if v_person is null then
      v_person := public.persona_match(r.dni, r.birth_date, null);
    end if;
    if v_person is null then
      v_person := public.persona_create(v_data);
    else
      perform public.persona_write(
        v_person,
        jsonb_strip_nulls(v_data)
          || jsonb_strip_nulls((select to_jsonb(p) from public.personas p where p.id = v_person))
      );
    end if;
    update public.coaches set person_id = v_person where id = r.id;
  end loop;
end $$;

alter table public.players enable trigger players_sync_full_name_trg;

update public.users u
set person_id = f.person_id
from (
  select user_id, person_id from public.players where user_id is not null
  union
  select user_id, person_id from public.coaches where user_id is not null
) f
where u.id = f.user_id and u.person_id is null;

-- Una persona: como mucho una ficha de jugador por temporada y una de entrenador.
create unique index if not exists players_person_season_unique_idx
  on public.players (person_id, season);
create unique index if not exists coaches_person_unique_idx
  on public.coaches (person_id);
create index if not exists users_person_id_idx on public.users (person_id);

-- ---------------------------------------------------------------------------
-- Mantener persona y fichas iguales a partir de ahora
-- ---------------------------------------------------------------------------

/** Antes de guardar una ficha: decide su persona y adopta los datos que ya tenga. */
create or replace function public.ficha_assign_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  v_unlinked boolean := false;
  v_persona jsonb;
begin
  -- Entrenador: unir o separar de una ficha de jugador es unir o separar la persona.
  if tg_table_name = 'coaches' then
    if v_new ->> 'player_id' is not null
       and (tg_op = 'INSERT' or v_new ->> 'player_id' is distinct from v_old ->> 'player_id') then
      select person_id into new.person_id
      from public.players where id = (v_new ->> 'player_id')::uuid;
    elsif tg_op = 'UPDATE' and v_new ->> 'player_id' is null and v_old ->> 'player_id' is not null
       -- Si la ficha de jugador se ha borrado, la persona se conserva.
       and exists (select 1 from public.players where id = (v_old ->> 'player_id')::uuid) then
      new.person_id := null;
      v_unlinked := true;
    end if;
  end if;

  if new.person_id is null then
    if not v_unlinked then
      new.person_id := public.persona_match(
        new.dni, new.birth_date,
        case when tg_table_name = 'players' then v_new ->> 'season' end
      );
    end if;
    if new.person_id is null then
      new.person_id := public.persona_create(to_jsonb(new));
    end if;
  end if;

  if tg_op = 'INSERT' or new.person_id is distinct from old.person_id then
    select jsonb_strip_nulls(to_jsonb(p)) - 'id' - 'created_at' - 'updated_at'
      into v_persona
    from public.personas p where p.id = new.person_id;

    if tg_op = 'INSERT' then
      -- Alta: lo escrito en el formulario manda; la persona rellena lo vacío.
      v_persona := v_persona - array(
        select key from jsonb_each(jsonb_strip_nulls(to_jsonb(new)))
      );
    end if;
    new := jsonb_populate_record(new, coalesce(v_persona, '{}'::jsonb));
  end if;

  return new;
end;
$$;

/** Después de guardar una ficha: lleva sus cambios a la persona y a la cuenta. */
create or replace function public.ficha_push_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_patch jsonb;
begin
  if tg_op = 'INSERT' or new.person_id is distinct from old.person_id then
    v_patch := jsonb_strip_nulls(v_new);
  else
    -- Solo lo que ha cambiado, también si se ha vaciado.
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) into v_patch
    from jsonb_each(v_new) n
    where n.value is distinct from to_jsonb(old) -> n.key;
  end if;
  perform public.persona_write(new.person_id, v_patch);

  if new.user_id is not null then
    update public.users set person_id = new.person_id
    where id = new.user_id and person_id is distinct from new.person_id;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not null and old.user_id is distinct from new.user_id then
    update public.users u set person_id = null
    where u.id = old.user_id
      and not exists (select 1 from public.players where user_id = u.id)
      and not exists (select 1 from public.coaches where user_id = u.id);
  end if;

  return null;
end;
$$;

/** Un cambio en la persona llega a todas sus fichas. */
create or replace function public.persona_push_fichas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.players f set
    first_name = new.first_name,
    last_name = new.last_name,
    birth_date = new.birth_date,
    gender = new.gender,
    dni = new.dni,
    address = new.address,
    address_street_type = new.address_street_type,
    address_street = new.address_street,
    address_number = new.address_number,
    address_door = new.address_door,
    address_postal_code = new.address_postal_code,
    address_municipality = new.address_municipality,
    address_province = new.address_province,
    birth_country = new.birth_country,
    nationality = new.nationality,
    clothing_size = new.clothing_size
  where f.person_id = new.id
    and (f.first_name, f.last_name, f.birth_date, f.gender, f.dni, f.address,
         f.address_street_type, f.address_street, f.address_number, f.address_door,
         f.address_postal_code, f.address_municipality, f.address_province,
         f.birth_country, f.nationality, f.clothing_size)
      is distinct from
        (new.first_name, new.last_name, new.birth_date, new.gender, new.dni, new.address,
         new.address_street_type, new.address_street, new.address_number, new.address_door,
         new.address_postal_code, new.address_municipality, new.address_province,
         new.birth_country, new.nationality, new.clothing_size);

  update public.coaches f set
    first_name = new.first_name,
    last_name = new.last_name,
    birth_date = new.birth_date,
    dni = new.dni,
    address_street_type = new.address_street_type,
    address_street = new.address_street,
    address_number = new.address_number,
    address_door = new.address_door,
    address_postal_code = new.address_postal_code,
    address_municipality = new.address_municipality,
    address_province = new.address_province,
    clothing_size = new.clothing_size,
    updated_at = timezone('utc'::text, now())
  where f.person_id = new.id
    and (f.first_name, f.last_name, f.birth_date, f.dni,
         f.address_street_type, f.address_street, f.address_number, f.address_door,
         f.address_postal_code, f.address_municipality, f.address_province, f.clothing_size)
      is distinct from
        (new.first_name, new.last_name, new.birth_date, new.dni,
         new.address_street_type, new.address_street, new.address_number, new.address_door,
         new.address_postal_code, new.address_municipality, new.address_province,
         new.clothing_size);

  return null;
end;
$$;

-- «zz»: se ejecutan después de los demás disparadores «before» (orden alfabético).
drop trigger if exists players_zz_persona_assign_trg on public.players;
create trigger players_zz_persona_assign_trg
  before insert or update on public.players
  for each row execute function public.ficha_assign_persona();

drop trigger if exists players_persona_push_trg on public.players;
create trigger players_persona_push_trg
  after insert or update on public.players
  for each row execute function public.ficha_push_persona();

drop trigger if exists coaches_zz_persona_assign_trg on public.coaches;
create trigger coaches_zz_persona_assign_trg
  before insert or update on public.coaches
  for each row execute function public.ficha_assign_persona();

drop trigger if exists coaches_persona_push_trg on public.coaches;
create trigger coaches_persona_push_trg
  after insert or update on public.coaches
  for each row execute function public.ficha_push_persona();

drop trigger if exists personas_push_trg on public.personas;
create trigger personas_push_trg
  after update on public.personas
  for each row execute function public.persona_push_fichas();

commit;

notify pgrst, 'reload schema';

-- Comprobación: las tres primeras cifras deben ser 0.
select
  (select count(*) from public.players where person_id is null) as jugadores_sin_persona,
  (select count(*) from public.coaches where person_id is null) as entrenadores_sin_persona,
  (select count(*) from public.users u
     join public.players j on j.user_id = u.id where u.person_id is null) as cuentas_sin_persona,
  (select count(*) from public.personas) as personas;
