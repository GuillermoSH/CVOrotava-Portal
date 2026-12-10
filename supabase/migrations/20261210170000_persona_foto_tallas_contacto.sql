-- Foto, correo, teléfono y tallas por prenda también salen de la persona.
-- Prerequisite: 20261210160000_person_id_pagos_entregas.sql
--
-- El correo y el teléfono de la persona son los de su contacto «jugador» (nunca los de los
-- padres). Las fotos están en el bucket `player-photos`. Las fichas siguen teniendo copia.
-- Solo se tocan fichas de quien es además entrenador: manda el jugador y el entrenador
-- rellena huecos. Se aplica entera o no se aplica. Se puede repetir.

begin;

alter table public.personas
  add column if not exists photo_path text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists garment_sizes jsonb not null default '{}'::jsonb;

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
  v_row.garment_sizes := coalesce(v_row.garment_sizes, '{}'::jsonb);
  v_row.created_at := timezone('utc'::text, now());
  v_row.updated_at := null;
  insert into public.personas select v_row.*;
  return v_row.id;
end;
$$;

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
  v_new.first_name := coalesce(v_new.first_name, v_old.first_name);
  v_new.last_name := coalesce(v_new.last_name, v_old.last_name);
  v_new.garment_sizes := coalesce(v_new.garment_sizes, '{}'::jsonb);
  if v_new is not distinct from v_old then
    return;
  end if;

  v_new.updated_at := timezone('utc'::text, now());
  update public.personas p set
    (first_name, last_name, birth_date, gender, dni, address, address_street_type,
     address_street, address_number, address_door, address_postal_code, address_municipality,
     address_province, birth_country, nationality, clothing_size, photo_path, email, phone,
     garment_sizes, updated_at)
    =
    (v_new.first_name, v_new.last_name, v_new.birth_date, v_new.gender, v_new.dni, v_new.address,
     v_new.address_street_type, v_new.address_street, v_new.address_number, v_new.address_door,
     v_new.address_postal_code, v_new.address_municipality, v_new.address_province,
     v_new.birth_country, v_new.nationality, v_new.clothing_size, v_new.photo_path, v_new.email,
     v_new.phone, v_new.garment_sizes, v_new.updated_at)
  where p.id = p_id;
end;
$$;

/**
 * Copia el contacto propio y las tallas por prenda a las fichas de jugador de la persona.
 * `p_replace` borra además las tallas que la persona ya no tiene.
 */
create or replace function public.persona_mirror(p_id uuid, p_replace boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.personas;
  j record;
  v_contact uuid;
begin
  select * into v from public.personas where id = p_id;
  if not found then
    return;
  end if;

  for j in select id from public.players where person_id = p_id loop
    select id into v_contact from public.player_contacts
    where player_id = j.id and relationship = 'jugador'
    order by is_primary desc, created_at
    limit 1;

    if v_contact is not null then
      update public.player_contacts set email = v.email, phone = v.phone
      where id = v_contact and (email, phone) is distinct from (v.email, v.phone);
    elsif v.email is not null or v.phone is not null then
      insert into public.player_contacts
        (player_id, full_name, relationship, email, phone, is_primary)
      values (
        j.id, btrim(v.first_name || ' ' || v.last_name), 'jugador', v.email, v.phone,
        not exists (select 1 from public.player_contacts where player_id = j.id and is_primary));
    end if;

    insert into public.player_clothing_sizes (player_id, category, size)
    select j.id, s.key, s.value::public.clothing_size
    from jsonb_each_text(v.garment_sizes) s
    on conflict (player_id, category) do update
      set size = excluded.size, updated_at = timezone('utc'::text, now())
      where player_clothing_sizes.size is distinct from excluded.size;

    if p_replace then
      delete from public.player_clothing_sizes
      where player_id = j.id and not (v.garment_sizes ? category);
    end if;
  end loop;
end;
$$;

revoke execute on function public.persona_mirror(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rellenar la persona con lo que ya hay (antes de cambiar los disparadores)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  -- Temporada más reciente primero: solo se rellenan huecos.
  for r in select id, person_id, photo_path from public.players order by season desc loop
    update public.personas p set
      photo_path = coalesce(p.photo_path, r.photo_path),
      email = coalesce(p.email, c.email),
      phone = coalesce(p.phone, c.phone),
      garment_sizes = case when p.garment_sizes = '{}'::jsonb then coalesce(
        (select jsonb_object_agg(category, size) from public.player_clothing_sizes
          where player_id = r.id), '{}'::jsonb) else p.garment_sizes end
    from (select 1) one
    left join lateral (
      select email, phone from public.player_contacts
      where player_id = r.id and relationship = 'jugador'
      order by is_primary desc, created_at limit 1
    ) c on true
    where p.id = r.person_id;
  end loop;

  update public.personas p set
    photo_path = coalesce(p.photo_path, c.photo_path),
    email = coalesce(p.email, c.email),
    phone = coalesce(p.phone, c.phone),
    garment_sizes = coalesce(c.garment_sizes, '{}'::jsonb) || p.garment_sizes
  from public.coaches c
  where c.person_id = p.id;
end $$;

-- ---------------------------------------------------------------------------
-- Disparadores
-- ---------------------------------------------------------------------------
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
  if tg_table_name = 'coaches' then
    if v_new ->> 'player_id' is not null
       and (tg_op = 'INSERT' or v_new ->> 'player_id' is distinct from v_old ->> 'player_id') then
      select person_id into new.person_id
      from public.players where id = (v_new ->> 'player_id')::uuid;
    elsif tg_op = 'UPDATE' and v_new ->> 'player_id' is null and v_old ->> 'player_id' is not null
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
      -- Lo escrito en el alta manda; la persona rellena lo vacío (también tallas `{}`).
      v_persona := v_persona - array(
        select key from jsonb_each(jsonb_strip_nulls(to_jsonb(new)))
        where value <> '{}'::jsonb
      );
    end if;
    new := jsonb_populate_record(new, coalesce(v_persona, '{}'::jsonb));
  end if;

  return new;
end;
$$;

create or replace function public.ficha_push_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_patch jsonb;
  v_linked boolean := tg_op = 'INSERT' or new.person_id is distinct from old.person_id;
begin
  if v_linked then
    v_patch := jsonb_strip_nulls(v_new);
    if v_patch -> 'garment_sizes' = '{}'::jsonb then
      v_patch := v_patch - 'garment_sizes';
    end if;
  else
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) into v_patch
    from jsonb_each(v_new) n
    where n.value is distinct from to_jsonb(old) -> n.key;
  end if;
  perform public.persona_write(new.person_id, v_patch);

  -- Una ficha de jugador nueva recibe el contacto y las tallas de la persona.
  if v_linked and tg_table_name = 'players' then
    perform public.persona_mirror(new.person_id, false);
  end if;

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

create or replace function public.persona_push_fichas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.players f set
    (first_name, last_name, birth_date, gender, dni, address, address_street_type,
     address_street, address_number, address_door, address_postal_code, address_municipality,
     address_province, birth_country, nationality, clothing_size, photo_path)
    =
    (new.first_name, new.last_name, new.birth_date, new.gender, new.dni, new.address,
     new.address_street_type, new.address_street, new.address_number, new.address_door,
     new.address_postal_code, new.address_municipality, new.address_province,
     new.birth_country, new.nationality, new.clothing_size, new.photo_path)
  where f.person_id = new.id
    and (f.first_name, f.last_name, f.birth_date, f.gender, f.dni, f.address,
         f.address_street_type, f.address_street, f.address_number, f.address_door,
         f.address_postal_code, f.address_municipality, f.address_province,
         f.birth_country, f.nationality, f.clothing_size, f.photo_path)
      is distinct from
        (new.first_name, new.last_name, new.birth_date, new.gender, new.dni, new.address,
         new.address_street_type, new.address_street, new.address_number, new.address_door,
         new.address_postal_code, new.address_municipality, new.address_province,
         new.birth_country, new.nationality, new.clothing_size, new.photo_path);

  update public.coaches f set
    (first_name, last_name, birth_date, dni, address_street_type, address_street,
     address_number, address_door, address_postal_code, address_municipality, address_province,
     clothing_size, photo_path, email, phone, garment_sizes, updated_at)
    =
    (new.first_name, new.last_name, new.birth_date, new.dni, new.address_street_type,
     new.address_street, new.address_number, new.address_door, new.address_postal_code,
     new.address_municipality, new.address_province, new.clothing_size, new.photo_path,
     new.email, new.phone, new.garment_sizes, timezone('utc'::text, now()))
  where f.person_id = new.id
    and (f.first_name, f.last_name, f.birth_date, f.dni, f.address_street_type, f.address_street,
         f.address_number, f.address_door, f.address_postal_code, f.address_municipality,
         f.address_province, f.clothing_size, f.photo_path, f.email, f.phone, f.garment_sizes)
      is distinct from
        (new.first_name, new.last_name, new.birth_date, new.dni, new.address_street_type,
         new.address_street, new.address_number, new.address_door, new.address_postal_code,
         new.address_municipality, new.address_province, new.clothing_size, new.photo_path,
         new.email, new.phone, new.garment_sizes);

  if (old.email, old.phone, old.garment_sizes)
     is distinct from (new.email, new.phone, new.garment_sizes) then
    perform public.persona_mirror(new.id, old.garment_sizes is distinct from new.garment_sizes);
  end if;

  return null;
end;
$$;

-- Cambios hechos directamente en el contacto propio o en las tallas de un jugador.
-- `pg_trigger_depth() > 1` = es la copia que viene de la persona: no se devuelve.
create or replace function public.player_contact_push_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if pg_trigger_depth() = 1 and new.relationship = 'jugador' then
    perform public.persona_write(
      (select person_id from public.players where id = new.player_id),
      jsonb_build_object('email', new.email, 'phone', new.phone));
  end if;
  return null;
end;
$$;

-- No se propaga el borrado: la app borra y vuelve a insertar los contactos al guardar.
drop trigger if exists player_contacts_persona_trg on public.player_contacts;
create trigger player_contacts_persona_trg
  after insert or update on public.player_contacts
  for each row execute function public.player_contact_push_persona();

create or replace function public.player_sizes_push_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player uuid := case when tg_op = 'DELETE' then old.player_id else new.player_id end;
  v_person uuid;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  -- Si se está borrando la ficha entera, la persona conserva sus tallas.
  select person_id into v_person from public.players where id = v_player;
  if v_person is not null then
    perform public.persona_write(v_person, jsonb_build_object('garment_sizes', coalesce(
      (select jsonb_object_agg(category, size) from public.player_clothing_sizes
        where player_id = v_player), '{}'::jsonb)));
  end if;
  return null;
end;
$$;

drop trigger if exists player_clothing_sizes_persona_trg on public.player_clothing_sizes;
create trigger player_clothing_sizes_persona_trg
  after insert or update or delete on public.player_clothing_sizes
  for each row execute function public.player_sizes_push_persona();

-- ---------------------------------------------------------------------------
-- Igualar las fichas de quien es jugador y entrenador
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.* from public.personas p
    where exists (select 1 from public.coaches c where c.person_id = p.id)
  loop
    update public.coaches set
      photo_path = r.photo_path, email = r.email, phone = r.phone,
      garment_sizes = r.garment_sizes, clothing_size = r.clothing_size
    where person_id = r.id;
    update public.players set photo_path = r.photo_path
    where person_id = r.id and photo_path is distinct from r.photo_path;
    perform public.persona_mirror(r.id, false);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

-- Comprobación: las dos cifras deben ser 0.
select
  (select count(*) from public.coaches c join public.personas p on p.id = c.person_id
     where (c.photo_path, c.email, c.phone, c.garment_sizes)
       is distinct from (p.photo_path, p.email, p.phone, p.garment_sizes))
     as entrenadores_distintos,
  (select count(*) from public.players j join public.personas p on p.id = j.person_id
     where j.photo_path is distinct from p.photo_path) as fotos_distintas;
