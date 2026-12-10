-- Equipación, anotaciones, tallas y pasos del alta de entrenadores.
-- Prerequisite: 20261210120000_coaches.sql
--
-- COMPATIBLE con la app publicada: las funciones de stock ganan parámetros opcionales al final,
-- así que las llamadas actuales (solo jugadores) siguen funcionando igual.
-- Se aplica entera o no se aplica.

begin;

-- Tallas: general y por prenda, como en jugadores.
alter table public.coaches
  add column if not exists clothing_size public.clothing_size,
  add column if not exists garment_sizes jsonb not null default '{}'::jsonb,
  -- Pasos del alta.
  add column if not exists photo_taken boolean not null default false,
  add column if not exists license_completed boolean not null default false,
  add column if not exists spanish_license_completed boolean not null default false;

-- Ficha de jugador de la misma persona (de la que se traen los datos).
alter table public.coaches
  add column if not exists player_id uuid references public.players (id) on delete set null;

-- Anotaciones e incidencias, como player_notes: solo service role.
create table if not exists public.coach_notes (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  kind text not null default 'note',
  body text not null,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz,
  constraint coach_notes_kind_chk check (kind in ('note', 'incident')),
  constraint coach_notes_body_len check (char_length(btrim(body)) between 1 and 2000)
);

create index if not exists coach_notes_coach_idx
  on public.coach_notes (coach_id, created_at desc);

alter table public.coach_notes enable row level security;
revoke all on public.coach_notes from anon, authenticated;
grant select, insert, update, delete on public.coach_notes to service_role;

-- Movimientos de ropa: pueden ser de un jugador o de un entrenador.
alter table public.clothing_stock_movements
  add column if not exists coach_id uuid references public.coaches (id);

create index if not exists clothing_stock_movements_coach_id_idx
  on public.clothing_stock_movements (coach_id)
  where coach_id is not null;

alter table public.clothing_stock_movements
  drop constraint if exists clothing_stock_movements_one_holder_chk;
alter table public.clothing_stock_movements
  add constraint clothing_stock_movements_one_holder_chk
  check (player_id is null or coach_id is null);

alter table public.clothing_stock_movements
  drop constraint if exists clothing_stock_movements_return_player_chk;
alter table public.clothing_stock_movements
  add constraint clothing_stock_movements_return_player_chk
  check (kind <> 'return' or player_id is not null or coach_id is not null);

-- Salida de stock (entrega o baja).
drop function if exists public.apply_clothing_stock_out(uuid, text, integer, text, text, uuid, uuid);
drop function if exists public.apply_clothing_stock_out(uuid, text, integer, text, text, uuid, uuid, uuid);

create or replace function public.apply_clothing_stock_out(
  p_lot_id uuid,
  p_kind text,
  p_quantity integer,
  p_recipient_name text default null,
  p_notes text default null,
  p_created_by uuid default null,
  p_player_id uuid default null,
  p_coach_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_lot public.clothing_inventory_lots%rowtype;
  v_movement_id uuid;
  v_recipient text;
  v_notes text;
  v_player_name text;
begin
  if p_kind not in ('delivery', 'write_off') then
    raise exception 'Tipo de salida no válido';
  end if;

  if p_quantity is null or p_quantity < 1 then
    raise exception 'Cantidad inválida';
  end if;

  v_recipient := nullif(btrim(coalesce(p_recipient_name, '')), '');
  v_notes := nullif(btrim(coalesce(p_notes, '')), '');

  if p_kind = 'delivery' and p_coach_id is not null then
    if p_player_id is not null then
      raise exception 'La entrega es a un jugador o a un entrenador, no a ambos';
    end if;
    -- `coaches` está cerrada a authenticated: el nombre lo pasa el servidor.
    if v_recipient is null then
      raise exception 'Indica a quién se entrega';
    end if;
  elsif p_kind = 'delivery' then
    if p_player_id is null then
      raise exception 'Indica el jugador';
    end if;

    select full_name into v_player_name
    from public.players
    where id = p_player_id;

    if not found then
      raise exception 'Jugador no encontrado';
    end if;

    v_recipient := coalesce(v_recipient, nullif(btrim(v_player_name), ''));
    if v_recipient is null then
      raise exception 'Indica a quién se entrega';
    end if;
  elsif p_player_id is not null or p_coach_id is not null then
    raise exception 'La baja de stock no se asocia a una persona';
  end if;

  select * into v_lot
  from public.clothing_inventory_lots
  where id = p_lot_id
  for update;

  if not found then
    raise exception 'Lote no encontrado';
  end if;

  if v_lot.stage = 'at_serigraphy' then
    raise exception 'Esa prenda está en serigrafía';
  end if;

  if p_kind = 'delivery' and v_lot.stage <> 'ready' then
    raise exception 'Esa prenda aún no ha pasado por serigrafía';
  end if;

  if p_quantity > v_lot.quantity then
    raise exception 'No hay tantas unidades en este lote';
  end if;

  insert into public.clothing_stock_movements (
    kind, lot_id, product_id, size, quantity, recipient_name, notes, created_by, jersey_number, player_id, coach_id
  )
  values (
    p_kind,
    v_lot.id,
    v_lot.product_id,
    v_lot.size::public.clothing_size,
    p_quantity,
    v_recipient,
    v_notes,
    coalesce(p_created_by, auth.uid()),
    v_lot.jersey_number,
    case when p_kind = 'delivery' then p_player_id else null end,
    case when p_kind = 'delivery' then p_coach_id else null end
  )
  returning id into v_movement_id;

  if p_quantity = v_lot.quantity then
    delete from public.clothing_inventory_lots where id = v_lot.id;
  else
    update public.clothing_inventory_lots
    set
      quantity = v_lot.quantity - p_quantity,
      updated_at = timezone('utc'::text, now())
    where id = v_lot.id;
  end if;

  return v_movement_id;
end;
$$;

revoke all on function public.apply_clothing_stock_out(uuid, text, integer, text, text, uuid, uuid, uuid) from public;
grant execute on function public.apply_clothing_stock_out(uuid, text, integer, text, text, uuid, uuid, uuid) to authenticated, service_role;

-- Devolución.
drop function if exists public.apply_clothing_stock_return(uuid, uuid, public.clothing_size, integer, smallint, uuid, uuid, text, uuid);
drop function if exists public.apply_clothing_stock_return(uuid, uuid, public.clothing_size, integer, smallint, uuid, uuid, text, uuid, uuid, text);

create or replace function public.apply_clothing_stock_return(
  p_player_id uuid,
  p_product_id uuid,
  p_size public.clothing_size,
  p_quantity integer,
  p_jersey_number smallint default null,
  p_related_movement_id uuid default null,
  p_storage_location_id uuid default null,
  p_notes text default null,
  p_created_by uuid default null,
  p_coach_id uuid default null,
  p_recipient_name text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_name text;
  v_delivery public.clothing_stock_movements%rowtype;
  v_already_returned integer;
  v_open_qty integer;
  v_notes text;
  v_lot_id uuid;
  v_movement_id uuid;
  v_status text;
  v_jersey smallint;
begin
  if p_player_id is null and p_coach_id is null then
    raise exception 'Indica el jugador';
  end if;

  if p_player_id is not null and p_coach_id is not null then
    raise exception 'La devolución es de un jugador o de un entrenador, no de ambos';
  end if;

  if p_quantity is null or p_quantity < 1 then
    raise exception 'Cantidad inválida';
  end if;

  if p_jersey_number is not null and (p_jersey_number < 0 or p_jersey_number > 99) then
    raise exception 'El dorsal debe estar entre 0 y 99';
  end if;

  if p_jersey_number is not null and p_quantity <> 1 then
    raise exception 'Una prenda con dorsal es una sola unidad';
  end if;

  if p_coach_id is not null then
    v_player_name := p_recipient_name;
  else
    select full_name into v_player_name
    from public.players
    where id = p_player_id;

    if not found then
      raise exception 'Jugador no encontrado';
    end if;
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  v_jersey := p_jersey_number;

  if p_related_movement_id is not null then
    select * into v_delivery
    from public.clothing_stock_movements
    where id = p_related_movement_id
    for update;

    if not found then
      raise exception 'Entrega original no encontrada';
    end if;

    if v_delivery.kind <> 'delivery' then
      raise exception 'Solo se puede devolver una entrega';
    end if;

    if v_delivery.player_id is distinct from p_player_id
      or v_delivery.coach_id is distinct from p_coach_id
    then
      raise exception 'La entrega no pertenece a esta persona';
    end if;

    if v_delivery.product_id <> p_product_id
      or v_delivery.size <> p_size
      or v_delivery.jersey_number is distinct from v_jersey
    then
      raise exception 'La prenda no coincide con la entrega original';
    end if;

    select coalesce(sum(quantity), 0) into v_already_returned
    from public.clothing_stock_movements
    where kind = 'return'
      and related_movement_id = v_delivery.id;

    v_open_qty := v_delivery.quantity - v_already_returned;
    if p_quantity > v_open_qty then
      raise exception 'Solo quedan % uds. por devolver de esa entrega', greatest(v_open_qty, 0);
    end if;
  else
    select coalesce(sum(case when kind = 'delivery' then quantity else 0 end), 0)
         - coalesce(sum(case when kind = 'return' then quantity else 0 end), 0)
      into v_open_qty
    from public.clothing_stock_movements
    where player_id is not distinct from p_player_id
      and coach_id is not distinct from p_coach_id
      and product_id = p_product_id
      and size = p_size
      and jersey_number is not distinct from v_jersey
      and kind in ('delivery', 'return');

    if p_quantity > v_open_qty then
      raise exception 'No tiene tantas unidades en posesión';
    end if;
  end if;

  if p_storage_location_id is not null then
    if not exists (
      select 1
      from public.clothing_storage_locations
      where id = p_storage_location_id
        and location_type = 'box'
    ) then
      raise exception 'La ubicación debe ser una caja';
    end if;
    v_status := 'stored';
  else
    v_status := 'pending_storage';
  end if;

  insert into public.clothing_inventory_lots (
    product_id,
    size,
    quantity,
    status,
    storage_location_id,
    source_order_id,
    source_line_id,
    source_type,
    notes,
    returned_from_serigraphy_at,
    jersey_number
  )
  values (
    p_product_id,
    p_size,
    p_quantity,
    v_status,
    p_storage_location_id,
    null,
    null,
    'manual',
    coalesce(v_notes, 'Devolución'),
    null,
    v_jersey
  )
  returning id into v_lot_id;

  insert into public.clothing_stock_movements (
    kind,
    lot_id,
    product_id,
    size,
    quantity,
    recipient_name,
    notes,
    created_by,
    jersey_number,
    player_id,
    coach_id,
    related_movement_id
  )
  values (
    'return',
    v_lot_id,
    p_product_id,
    p_size,
    p_quantity,
    nullif(btrim(v_player_name), ''),
    v_notes,
    coalesce(p_created_by, auth.uid()),
    v_jersey,
    p_player_id,
    p_coach_id,
    p_related_movement_id
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

revoke all on function public.apply_clothing_stock_return(uuid, uuid, public.clothing_size, integer, smallint, uuid, uuid, text, uuid, uuid, text) from public;
grant execute on function public.apply_clothing_stock_return(uuid, uuid, public.clothing_size, integer, smallint, uuid, uuid, text, uuid, uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
