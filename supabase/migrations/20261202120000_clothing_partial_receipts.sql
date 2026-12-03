-- Recepción parcial de pedidos de ropa y fase propia de cada prenda en stock.
--
-- Antes: el pedido llevaba todo el flujo (recibido → serigrafía → vuelta → cerrado) y el stock
-- solo se creaba al volver de serigrafía con el pedido completo. Ahora se separan tres cosas:
--   1. El pedido es solo la compra: borrador, enviado, recibiendo (parcial) y recibido.
--   2. Cada llegada es un registro (clothing_supplier_order_receipts) que mete en stock al
--      momento lo que llega, por línea y cantidad.
--   3. Cada lote de stock tiene su fase (stage): sin personalizar, en serigrafía o listo para
--      entregar. Los envíos a serigrafía son un documento aparte que puede mezclar pedidos.
--
-- Datos existentes: las unidades anotadas como recibidas con el sistema anterior NO se pasan a
-- stock aquí; el detalle del pedido ofrece «Pasar al stock» (stock_clothing_order_backfill).
-- Re-ejecutable: cada paso comprueba lo que ya existe.

-- =========================================================
-- 1. Prendas: ¿pasa por serigrafía?
-- =========================================================
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clothing_products' and column_name = 'needs_serigraphy'
  ) then
    alter table public.clothing_products
      add column needs_serigraphy boolean not null default false;

    -- Por defecto: camisetas, sudaderas y chaquetas llevan escudo o dorsal. Editable por prenda.
    update public.clothing_products
    set needs_serigraphy = true
    where category in ('shirt_warmup', 'shirt_competition', 'sweatshirt', 'jacket');
  end if;
end $$;

comment on column public.clothing_products.needs_serigraphy is
  'Si llega sin personalizar y hay que enviarla a serigrafía antes de entregarla.';

-- =========================================================
-- 2. Estados del pedido (solo la compra)
-- =========================================================
alter table public.clothing_supplier_orders
  add column if not exists receiving_closed_at timestamptz;

comment on column public.clothing_supplier_orders.receiving_closed_at is
  'Se dio por recibido aunque falten unidades (el proveedor no enviará más).';

do $$
declare
  v_name text;
begin
  for v_name in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.clothing_supplier_orders'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%status%'
  loop
    execute format('alter table public.clothing_supplier_orders drop constraint %I', v_name);
  end loop;

  for v_name in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.clothing_supplier_order_status_events'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%status%'
  loop
    execute format('alter table public.clothing_supplier_order_status_events drop constraint %I', v_name);
  end loop;
end $$;

-- Los estados de serigrafía y cierre pasan a «recibido» (la serigrafía va ahora por prenda).
update public.clothing_supplier_orders
set status = 'received'
where status in ('at_serigraphy', 'returned_from_serigraphy', 'closed');

-- Enviados con unidades ya anotadas: recibiendo o recibido según lo que falte.
with derived as (
  select
    o.id,
    case
      when bool_and(l.quantity_received >= l.quantity_ordered) then 'received'
      when bool_or(l.quantity_received > 0) then 'partially_received'
      else 'ordered'
    end as next_status
  from public.clothing_supplier_orders o
  join public.clothing_supplier_order_lines l on l.order_id = o.id
  where o.status = 'ordered'
  group by o.id
),
changed as (
  update public.clothing_supplier_orders o
  set status = d.next_status
  from derived d
  where o.id = d.id and o.status <> d.next_status
  returning o.id, o.status
)
insert into public.clothing_supplier_order_status_events (order_id, status, changed_at, changed_by)
select id, status, timezone('utc'::text, now()), null from changed;

alter table public.clothing_supplier_orders
  add constraint clothing_supplier_orders_status_check
  check (status = any (array['draft', 'ordered', 'partially_received', 'received']::text[]));

-- El historial conserva los estados antiguos.
alter table public.clothing_supplier_order_status_events
  add constraint clothing_supplier_order_status_events_status_check
  check (
    status = any (
      array[
        'draft', 'ordered', 'partially_received', 'received',
        'at_serigraphy', 'returned_from_serigraphy', 'closed'
      ]::text[]
    )
  );

-- =========================================================
-- 3. Llegadas (recepciones) del pedido
-- =========================================================
create table if not exists public.clothing_supplier_order_receipts (
  id uuid not null default gen_random_uuid(),
  order_id uuid not null,
  received_at timestamptz not null default timezone('utc'::text, now()),
  received_by uuid,
  notes text,
  -- Pasa a stock unidades anotadas antes de existir las llegadas (no suma a lo recibido).
  is_backfill boolean not null default false,
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint clothing_supplier_order_receipts_pkey primary key (id),
  constraint clothing_supplier_order_receipts_order_id_fkey
    foreign key (order_id) references public.clothing_supplier_orders (id) on delete cascade
);

create index if not exists clothing_supplier_order_receipts_order_idx
  on public.clothing_supplier_order_receipts (order_id, received_at desc);

create table if not exists public.clothing_supplier_order_receipt_lines (
  id uuid not null default gen_random_uuid(),
  receipt_id uuid not null,
  line_id uuid not null,
  quantity integer not null check (quantity > 0),
  constraint clothing_supplier_order_receipt_lines_pkey primary key (id),
  constraint clothing_supplier_order_receipt_lines_receipt_fkey
    foreign key (receipt_id) references public.clothing_supplier_order_receipts (id) on delete cascade,
  constraint clothing_supplier_order_receipt_lines_line_fkey
    foreign key (line_id) references public.clothing_supplier_order_lines (id) on delete cascade,
  constraint clothing_supplier_order_receipt_lines_unique unique (receipt_id, line_id)
);

create index if not exists clothing_supplier_order_receipt_lines_line_idx
  on public.clothing_supplier_order_receipt_lines (line_id);

-- =========================================================
-- 4. Envíos a serigrafía
-- =========================================================
create table if not exists public.clothing_serigraphy_batches (
  id uuid not null default gen_random_uuid(),
  reference text not null,
  status text not null default 'sent' check (status = any (array['sent', 'returned']::text[])),
  sent_at timestamptz not null default timezone('utc'::text, now()),
  returned_at timestamptz,
  notes text,
  created_by uuid,
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint clothing_serigraphy_batches_pkey primary key (id),
  constraint clothing_serigraphy_batches_reference_unique unique (reference)
);

create index if not exists clothing_serigraphy_batches_status_idx
  on public.clothing_serigraphy_batches (status, sent_at desc);

-- =========================================================
-- 5. Fase de cada lote de stock
-- =========================================================
alter table public.clothing_inventory_lots
  add column if not exists stage text not null default 'ready';

alter table public.clothing_inventory_lots
  drop constraint if exists clothing_inventory_lots_stage_check;

alter table public.clothing_inventory_lots
  add constraint clothing_inventory_lots_stage_check
  check (stage = any (array['blank', 'at_serigraphy', 'ready']::text[]));

alter table public.clothing_inventory_lots
  add column if not exists source_receipt_id uuid;

alter table public.clothing_inventory_lots
  drop constraint if exists clothing_inventory_lots_source_receipt_id_fkey;

alter table public.clothing_inventory_lots
  add constraint clothing_inventory_lots_source_receipt_id_fkey
  foreign key (source_receipt_id) references public.clothing_supplier_order_receipts (id) on delete set null;

alter table public.clothing_inventory_lots
  add column if not exists serigraphy_batch_id uuid;

alter table public.clothing_inventory_lots
  drop constraint if exists clothing_inventory_lots_serigraphy_batch_id_fkey;

alter table public.clothing_inventory_lots
  add constraint clothing_inventory_lots_serigraphy_batch_id_fkey
  foreign key (serigraphy_batch_id) references public.clothing_serigraphy_batches (id) on delete set null;

create index if not exists clothing_inventory_lots_stage_idx
  on public.clothing_inventory_lots (stage);
create index if not exists clothing_inventory_lots_source_receipt_idx
  on public.clothing_inventory_lots (source_receipt_id) where source_receipt_id is not null;
create index if not exists clothing_inventory_lots_batch_idx
  on public.clothing_inventory_lots (serigraphy_batch_id) where serigraphy_batch_id is not null;

-- =========================================================
-- 6. Permisos (RLS sola no basta: hace falta GRANT explícito)
-- =========================================================
alter table public.clothing_supplier_order_receipts enable row level security;
alter table public.clothing_supplier_order_receipt_lines enable row level security;
alter table public.clothing_serigraphy_batches enable row level security;

grant select, insert, update, delete on table public.clothing_supplier_order_receipts to authenticated, service_role;
grant select, insert, update, delete on table public.clothing_supplier_order_receipt_lines to authenticated, service_role;
grant select, insert, update, delete on table public.clothing_serigraphy_batches to authenticated, service_role;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'clothing_supplier_order_receipts',
    'clothing_supplier_order_receipt_lines',
    'clothing_serigraphy_batches'
  ] loop
    execute format('drop policy if exists %I on public.%I', v_table || '_select', v_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select public.has_portal_role(array[''admin'', ''manager'', ''coach''])))',
      v_table || '_select', v_table
    );
    execute format('drop policy if exists %I on public.%I', v_table || '_write', v_table);
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select public.has_portal_role(array[''admin'', ''manager'']))) with check ((select public.has_portal_role(array[''admin'', ''manager''])))',
      v_table || '_write', v_table
    );
  end loop;
end $$;

-- =========================================================
-- 7. Funciones
-- =========================================================

-- Estado derivado de lo recibido (no toca borradores). Deja evento si cambia.
create or replace function public.clothing_order_sync_status(p_order_id uuid, p_changed_by uuid default null)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.clothing_supplier_orders%rowtype;
  v_all_complete boolean;
  v_any_received boolean;
  v_next text;
  v_now timestamptz := timezone('utc'::text, now());
begin
  select * into v_order from public.clothing_supplier_orders where id = p_order_id;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  if v_order.status = 'draft' then
    return v_order.status;
  end if;

  select
    coalesce(bool_and(quantity_received >= quantity_ordered), false),
    coalesce(bool_or(quantity_received > 0), false)
  into v_all_complete, v_any_received
  from public.clothing_supplier_order_lines
  where order_id = p_order_id;

  v_next := case
    when v_all_complete or v_order.receiving_closed_at is not null then 'received'
    when v_any_received then 'partially_received'
    else 'ordered'
  end;

  update public.clothing_supplier_orders
  set status = v_next, updated_at = v_now
  where id = p_order_id;

  if v_next <> v_order.status then
    insert into public.clothing_supplier_order_status_events (order_id, status, changed_at, changed_by)
    values (p_order_id, v_next, v_now, coalesce(p_changed_by, auth.uid()));
  end if;

  return v_next;
end;
$$;

-- Registra una llegada: suma a lo recibido y crea el stock al momento.
-- p_lines: [{ "line_id": uuid, "quantity": int }, ...]
create or replace function public.register_clothing_order_receipt(
  p_order_id uuid,
  p_lines jsonb,
  p_notes text default null,
  p_received_at timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.clothing_supplier_orders%rowtype;
  v_receipt_id uuid;
  v_item record;
  v_line public.clothing_supplier_order_lines%rowtype;
  v_needs boolean;
  v_count integer := 0;
begin
  select * into v_order from public.clothing_supplier_orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  if v_order.status = 'draft' then
    raise exception 'Marca el pedido como enviado antes de registrar llegadas';
  end if;
  if v_order.receiving_closed_at is not null then
    raise exception 'El pedido está dado por recibido; reabre la recepción para registrar otra llegada';
  end if;

  insert into public.clothing_supplier_order_receipts (order_id, received_at, received_by, notes)
  values (
    p_order_id,
    coalesce(p_received_at, timezone('utc'::text, now())),
    auth.uid(),
    nullif(btrim(coalesce(p_notes, '')), '')
  )
  returning id into v_receipt_id;

  for v_item in
    select (elem ->> 'line_id')::uuid as line_id, sum((elem ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) as elem
    group by 1
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      continue;
    end if;
    if v_item.quantity > 9999 then
      raise exception 'Cantidad demasiado alta';
    end if;

    select * into v_line
    from public.clothing_supplier_order_lines
    where id = v_item.line_id and order_id = p_order_id
    for update;
    if not found then
      raise exception 'Una de las líneas no es de este pedido';
    end if;

    select needs_serigraphy into v_needs from public.clothing_products where id = v_line.product_id;

    insert into public.clothing_supplier_order_receipt_lines (receipt_id, line_id, quantity)
    values (v_receipt_id, v_line.id, v_item.quantity);

    update public.clothing_supplier_order_lines
    set quantity_received = quantity_received + v_item.quantity
    where id = v_line.id;

    insert into public.clothing_inventory_lots (
      product_id, size, quantity, status, storage_location_id,
      source_order_id, source_line_id, source_type, source_receipt_id, stage
    )
    values (
      v_line.product_id, v_line.size, v_item.quantity, 'pending_storage', null,
      p_order_id, v_line.id, 'order', v_receipt_id,
      case when coalesce(v_needs, false) then 'blank' else 'ready' end
    );

    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Indica al menos una prenda que haya llegado';
  end if;

  perform public.clothing_order_sync_status(p_order_id);
  return v_receipt_id;
end;
$$;

-- Pasa a stock lo anotado como recibido antes de existir las llegadas (sin sumar a lo recibido).
create or replace function public.stock_clothing_order_backfill(p_order_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_receipt_id uuid;
  v_gap record;
  v_count integer := 0;
begin
  perform 1 from public.clothing_supplier_orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;

  for v_gap in
    select
      l.id, l.product_id, l.size, p.needs_serigraphy,
      l.quantity_received - coalesce((
        select sum(rl.quantity)
        from public.clothing_supplier_order_receipt_lines rl
        where rl.line_id = l.id
      ), 0) as gap
    from public.clothing_supplier_order_lines l
    join public.clothing_products p on p.id = l.product_id
    where l.order_id = p_order_id
  loop
    if v_gap.gap <= 0 then
      continue;
    end if;

    if v_receipt_id is null then
      insert into public.clothing_supplier_order_receipts (order_id, received_by, notes, is_backfill)
      values (p_order_id, auth.uid(), 'Anotado antes de registrar llegadas', true)
      returning id into v_receipt_id;
    end if;

    insert into public.clothing_supplier_order_receipt_lines (receipt_id, line_id, quantity)
    values (v_receipt_id, v_gap.id, v_gap.gap);

    insert into public.clothing_inventory_lots (
      product_id, size, quantity, status, storage_location_id,
      source_order_id, source_line_id, source_type, source_receipt_id, stage
    )
    values (
      v_gap.product_id, v_gap.size, v_gap.gap, 'pending_storage', null,
      p_order_id, v_gap.id, 'order', v_receipt_id,
      case when v_gap.needs_serigraphy then 'blank' else 'ready' end
    );
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'No hay unidades anotadas pendientes de pasar al stock';
  end if;

  update public.clothing_supplier_orders
  set updated_at = timezone('utc'::text, now())
  where id = p_order_id;

  return v_receipt_id;
end;
$$;

-- Deshace una llegada si su stock sigue intacto (sin ubicar, sin dorsal, sin serigrafía ni salidas).
create or replace function public.undo_clothing_order_receipt(p_receipt_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_receipt public.clothing_supplier_order_receipts%rowtype;
  v_rl record;
  v_lot_qty integer;
  v_touched integer;
begin
  select * into v_receipt from public.clothing_supplier_order_receipts where id = p_receipt_id;
  if not found then
    raise exception 'Llegada no encontrada';
  end if;

  perform 1 from public.clothing_supplier_orders where id = v_receipt.order_id for update;

  for v_rl in
    select * from public.clothing_supplier_order_receipt_lines where receipt_id = p_receipt_id
  loop
    select
      coalesce(sum(quantity), 0),
      count(*) filter (
        where status <> 'pending_storage'
          or jersey_number is not null
          or serigraphy_batch_id is not null
          or stage = 'at_serigraphy'
      )
    into v_lot_qty, v_touched
    from public.clothing_inventory_lots
    where source_receipt_id = p_receipt_id and source_line_id = v_rl.line_id;

    if v_touched > 0 then
      raise exception 'Ya se ha trabajado con prendas de esta llegada (ubicadas, numeradas o en serigrafía)';
    end if;
    if v_lot_qty <> v_rl.quantity then
      raise exception 'Ya se han entregado o dado de baja prendas de esta llegada';
    end if;

    if not v_receipt.is_backfill then
      update public.clothing_supplier_order_lines
      set quantity_received = greatest(quantity_received - v_rl.quantity, 0)
      where id = v_rl.line_id;
    end if;
  end loop;

  delete from public.clothing_inventory_lots where source_receipt_id = p_receipt_id;
  delete from public.clothing_supplier_order_receipts where id = p_receipt_id;

  perform public.clothing_order_sync_status(v_receipt.order_id);
end;
$$;

-- Dar por recibido aunque falte algo (p_closed = true) o reabrir la recepción (false).
create or replace function public.set_clothing_order_receiving_closed(p_order_id uuid, p_closed boolean)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.clothing_supplier_orders%rowtype;
begin
  select * into v_order from public.clothing_supplier_orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  if v_order.status = 'draft' then
    raise exception 'El pedido aún es un borrador';
  end if;

  update public.clothing_supplier_orders
  set receiving_closed_at = case when p_closed then timezone('utc'::text, now()) else null end
  where id = p_order_id;

  return public.clothing_order_sync_status(p_order_id);
end;
$$;

-- Envía prendas sin personalizar a serigrafía. Crea el envío (SER-AAAA-NN) y separa los lotes.
-- p_items: [{ "lot_id": uuid, "quantity": int }, ...]
create or replace function public.send_clothing_lots_to_serigraphy(p_items jsonb, p_notes text default null)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_prefix text := 'SER-' || to_char(timezone('utc'::text, now()), 'YYYY') || '-';
  v_next integer;
  v_item record;
  v_lot public.clothing_inventory_lots%rowtype;
  v_count integer := 0;
begin
  select coalesce(max(nullif(regexp_replace(substr(reference, length(v_prefix) + 1), '\D', '', 'g'), '')::integer), 0) + 1
  into v_next
  from public.clothing_serigraphy_batches
  where reference like v_prefix || '%';

  insert into public.clothing_serigraphy_batches (reference, notes, created_by)
  values (v_prefix || lpad(v_next::text, 2, '0'), nullif(btrim(coalesce(p_notes, '')), ''), auth.uid())
  returning id into v_batch_id;

  for v_item in
    select (elem ->> 'lot_id')::uuid as lot_id, sum((elem ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as elem
    group by 1
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      continue;
    end if;

    select * into v_lot from public.clothing_inventory_lots where id = v_item.lot_id for update;
    if not found then
      raise exception 'Lote no encontrado';
    end if;
    if v_lot.stage <> 'blank' then
      raise exception 'Solo se envían a serigrafía prendas sin personalizar';
    end if;
    if v_item.quantity > v_lot.quantity then
      raise exception 'No hay tantas unidades sin personalizar en ese lote';
    end if;

    if v_item.quantity = v_lot.quantity then
      update public.clothing_inventory_lots
      set stage = 'at_serigraphy',
          serigraphy_batch_id = v_batch_id,
          storage_location_id = null,
          status = 'pending_storage',
          updated_at = timezone('utc'::text, now())
      where id = v_lot.id;
    else
      update public.clothing_inventory_lots
      set quantity = v_lot.quantity - v_item.quantity,
          updated_at = timezone('utc'::text, now())
      where id = v_lot.id;

      insert into public.clothing_inventory_lots (
        product_id, size, quantity, status, storage_location_id,
        source_order_id, source_line_id, source_type, source_receipt_id, notes,
        jersey_number, stage, serigraphy_batch_id
      )
      values (
        v_lot.product_id, v_lot.size, v_item.quantity, 'pending_storage', null,
        v_lot.source_order_id, v_lot.source_line_id, v_lot.source_type, v_lot.source_receipt_id, v_lot.notes,
        v_lot.jersey_number, 'at_serigraphy', v_batch_id
      );
    end if;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Elige al menos una prenda para enviar';
  end if;

  return v_batch_id;
end;
$$;

-- Registra la vuelta de serigrafía: todo el envío (p_items null) o parte de él.
-- Lo que vuelve queda listo para entregar y pendiente de ubicar.
create or replace function public.return_clothing_serigraphy_lots(p_batch_id uuid, p_items jsonb default null)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_batch public.clothing_serigraphy_batches%rowtype;
  v_now timestamptz := timezone('utc'::text, now());
  v_item record;
  v_lot public.clothing_inventory_lots%rowtype;
  v_units integer := 0;
begin
  select * into v_batch from public.clothing_serigraphy_batches where id = p_batch_id for update;
  if not found then
    raise exception 'Envío a serigrafía no encontrado';
  end if;
  if v_batch.status = 'returned' then
    raise exception 'Este envío ya ha vuelto entero';
  end if;

  if p_items is null then
    select coalesce(sum(quantity), 0) into v_units
    from public.clothing_inventory_lots
    where serigraphy_batch_id = p_batch_id and stage = 'at_serigraphy';

    update public.clothing_inventory_lots
    set stage = 'ready', status = 'pending_storage', returned_from_serigraphy_at = v_now, updated_at = v_now
    where serigraphy_batch_id = p_batch_id and stage = 'at_serigraphy';
  else
    for v_item in
      select (elem ->> 'lot_id')::uuid as lot_id, sum((elem ->> 'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) as elem
      group by 1
    loop
      if v_item.quantity is null or v_item.quantity <= 0 then
        continue;
      end if;

      select * into v_lot
      from public.clothing_inventory_lots
      where id = v_item.lot_id and serigraphy_batch_id = p_batch_id
      for update;
      if not found or v_lot.stage <> 'at_serigraphy' then
        raise exception 'Esa prenda no está en este envío';
      end if;
      if v_item.quantity > v_lot.quantity then
        raise exception 'No hay tantas unidades en serigrafía en ese lote';
      end if;

      if v_item.quantity = v_lot.quantity then
        update public.clothing_inventory_lots
        set stage = 'ready', status = 'pending_storage', returned_from_serigraphy_at = v_now, updated_at = v_now
        where id = v_lot.id;
      else
        update public.clothing_inventory_lots
        set quantity = v_lot.quantity - v_item.quantity, updated_at = v_now
        where id = v_lot.id;

        insert into public.clothing_inventory_lots (
          product_id, size, quantity, status, storage_location_id,
          source_order_id, source_line_id, source_type, source_receipt_id, notes,
          jersey_number, stage, serigraphy_batch_id, returned_from_serigraphy_at
        )
        values (
          v_lot.product_id, v_lot.size, v_item.quantity, 'pending_storage', null,
          v_lot.source_order_id, v_lot.source_line_id, v_lot.source_type, v_lot.source_receipt_id, v_lot.notes,
          v_lot.jersey_number, 'ready', p_batch_id, v_now
        );
      end if;
      v_units := v_units + v_item.quantity;
    end loop;
  end if;

  if v_units = 0 then
    raise exception 'Indica lo que ha vuelto de serigrafía';
  end if;

  if not exists (
    select 1 from public.clothing_inventory_lots
    where serigraphy_batch_id = p_batch_id and stage = 'at_serigraphy'
  ) then
    update public.clothing_serigraphy_batches
    set status = 'returned', returned_at = v_now
    where id = p_batch_id;
  end if;

  return v_units;
end;
$$;

-- Salida de stock: no sale nada en serigrafía, y solo se entrega lo que está listo.
create or replace function public.apply_clothing_stock_out(
  p_lot_id uuid,
  p_kind text,
  p_quantity integer,
  p_recipient_name text default null,
  p_notes text default null,
  p_created_by uuid default null,
  p_player_id uuid default null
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

  if p_kind = 'delivery' then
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
  elsif p_player_id is not null then
    raise exception 'La baja de stock no se asocia a un jugador';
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
    kind, lot_id, product_id, size, quantity, recipient_name, notes, created_by, jersey_number, player_id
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
    case when p_kind = 'delivery' then p_player_id else null end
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

-- Numerar dorsales: las unidades separadas conservan su fase, llegada y envío a serigrafía.
create or replace function public.assign_clothing_jersey_numbers(
  p_lot_id uuid,
  p_jersey_numbers smallint[]
)
returns uuid[]
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_lot public.clothing_inventory_lots%rowtype;
  v_number smallint;
  v_new_id uuid;
  v_ids uuid[] := '{}';
  v_remaining integer;
begin
  if p_jersey_numbers is null or cardinality(p_jersey_numbers) < 1 then
    raise exception 'Indica al menos un dorsal';
  end if;

  if exists (
    select 1
    from unnest(p_jersey_numbers) as jersey
    where jersey is null or jersey < 0 or jersey > 99
  ) then
    raise exception 'Los dorsales deben estar entre 0 y 99';
  end if;

  if (
    select count(*) from unnest(p_jersey_numbers) as jersey
  ) <> (
    select count(distinct jersey) from unnest(p_jersey_numbers) as jersey
  ) then
    raise exception 'Hay dorsales repetidos';
  end if;

  select * into v_lot
  from public.clothing_inventory_lots
  where id = p_lot_id
  for update;

  if not found then
    raise exception 'Lote no encontrado';
  end if;

  if v_lot.jersey_number is not null then
    raise exception 'Este lote ya tiene dorsal';
  end if;

  if cardinality(p_jersey_numbers) > v_lot.quantity then
    raise exception 'Hay más dorsales que unidades en el lote';
  end if;

  foreach v_number in array p_jersey_numbers loop
    insert into public.clothing_inventory_lots (
      product_id, size, quantity, status, storage_location_id,
      source_order_id, source_line_id, source_type, notes, returned_from_serigraphy_at,
      jersey_number, stage, source_receipt_id, serigraphy_batch_id
    )
    values (
      v_lot.product_id, v_lot.size, 1, v_lot.status, v_lot.storage_location_id,
      v_lot.source_order_id, v_lot.source_line_id, v_lot.source_type, v_lot.notes, v_lot.returned_from_serigraphy_at,
      v_number, v_lot.stage, v_lot.source_receipt_id, v_lot.serigraphy_batch_id
    )
    returning id into v_new_id;

    v_ids := array_append(v_ids, v_new_id);
  end loop;

  v_remaining := v_lot.quantity - cardinality(p_jersey_numbers);

  if v_remaining = 0 then
    delete from public.clothing_inventory_lots where id = v_lot.id;
  else
    update public.clothing_inventory_lots
    set
      quantity = v_remaining,
      updated_at = timezone('utc'::text, now())
    where id = v_lot.id;
  end if;

  return v_ids;
end;
$$;

-- Ejecución: solo personal con sesión (las políticas RLS deciden quién escribe).
revoke all on function public.clothing_order_sync_status(uuid, uuid) from public;
revoke all on function public.register_clothing_order_receipt(uuid, jsonb, text, timestamptz) from public;
revoke all on function public.stock_clothing_order_backfill(uuid) from public;
revoke all on function public.undo_clothing_order_receipt(uuid) from public;
revoke all on function public.set_clothing_order_receiving_closed(uuid, boolean) from public;
revoke all on function public.send_clothing_lots_to_serigraphy(jsonb, text) from public;
revoke all on function public.return_clothing_serigraphy_lots(uuid, jsonb) from public;

grant execute on function public.clothing_order_sync_status(uuid, uuid) to authenticated, service_role;
grant execute on function public.register_clothing_order_receipt(uuid, jsonb, text, timestamptz) to authenticated, service_role;
grant execute on function public.stock_clothing_order_backfill(uuid) to authenticated, service_role;
grant execute on function public.undo_clothing_order_receipt(uuid) to authenticated, service_role;
grant execute on function public.set_clothing_order_receiving_closed(uuid, boolean) to authenticated, service_role;
grant execute on function public.send_clothing_lots_to_serigraphy(jsonb, text) to authenticated, service_role;
grant execute on function public.return_clothing_serigraphy_lots(uuid, jsonb) to authenticated, service_role;

revoke all on function public.apply_clothing_stock_out(uuid, text, integer, text, text, uuid, uuid) from public;
grant execute on function public.apply_clothing_stock_out(uuid, text, integer, text, text, uuid, uuid) to authenticated, service_role;
revoke all on function public.assign_clothing_jersey_numbers(uuid, smallint[]) from public;
grant execute on function public.assign_clothing_jersey_numbers(uuid, smallint[]) to authenticated, service_role;

notify pgrst, 'reload schema';
