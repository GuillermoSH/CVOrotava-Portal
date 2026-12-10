-- `person_id` en pagos y movimientos de ropa: quién es, aunque se borre la ficha.
-- `player_id` y `coach_id` se mantienen: dicen la temporada, el equipo y en calidad de qué.
-- Prerequisite: 20261210150000_personas.sql
--
-- COMPATIBLE con la app publicada y con Team Manager: solo añade, lo rellena la base de datos.
-- Se aplica entera o no se aplica. Se puede repetir.

begin;

alter table public.payments
  add column if not exists person_id uuid references public.personas (id);
alter table public.clothing_stock_movements
  add column if not exists person_id uuid references public.personas (id);

create index if not exists payments_person_id_idx on public.payments (person_id);
create index if not exists clothing_stock_movements_person_id_idx
  on public.clothing_stock_movements (person_id);

-- ---------------------------------------------------------------------------
-- Cada usuario puede editar su fila de `users`: que no pueda cambiar su persona.
-- (`security invoker`: los disparadores `security definer` no pasan por aquí como cliente.)
-- ---------------------------------------------------------------------------
create or replace function public.protect_users_person_id()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.person_id := case when tg_op = 'UPDATE' then old.person_id end;
  end if;
  return new;
end;
$$;

drop trigger if exists users_protect_person_id_trg on public.users;
create trigger users_protect_person_id_trg
  before insert or update on public.users
  for each row execute function public.protect_users_person_id();

-- ---------------------------------------------------------------------------
-- Al unir por DNI se prefiere la persona que tiene fichas.
-- ---------------------------------------------------------------------------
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
  order by
    (exists (select 1 from public.players j where j.person_id = p.id)
      or exists (select 1 from public.coaches c where c.person_id = p.id)) desc,
    p.created_at
  limit 1
$$;

-- ---------------------------------------------------------------------------
-- Persona de cada pago y movimiento
-- ---------------------------------------------------------------------------
create or replace function public.movement_assign_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := to_jsonb(new);
begin
  if new.player_id is not null then
    -- Si la ficha ya no existe, se conserva la persona que hubiera.
    new.person_id := coalesce(
      (select person_id from public.players where id = new.player_id), new.person_id);
  elsif v_row ->> 'coach_id' is not null then
    new.person_id := coalesce(
      (select person_id from public.coaches where id = (v_row ->> 'coach_id')::uuid),
      new.person_id);
  elsif new.person_id is null and v_row ->> 'user_id' is not null then
    -- Pagos antiguos sin ficha: por la cuenta.
    select person_id into new.person_id
    from public.users where id = (v_row ->> 'user_id')::uuid;
  end if;
  return new;
end;
$$;

drop trigger if exists payments_persona_trg on public.payments;
create trigger payments_persona_trg
  before insert or update on public.payments
  for each row execute function public.movement_assign_persona();

drop trigger if exists clothing_stock_movements_persona_trg on public.clothing_stock_movements;
create trigger clothing_stock_movements_persona_trg
  before insert or update on public.clothing_stock_movements
  for each row execute function public.movement_assign_persona();

-- Rellenar lo que ya hay: el disparador pone la persona.
update public.payments set person_id = person_id where person_id is null;
update public.clothing_stock_movements set person_id = person_id where person_id is null;

-- ---------------------------------------------------------------------------
-- Si una ficha o cuenta cambia de persona, sus pagos y entregas van con ella.
-- ---------------------------------------------------------------------------
create or replace function public.ficha_relink_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'players' then
    update public.payments set person_id = new.person_id where player_id = new.id;
    update public.clothing_stock_movements set person_id = new.person_id where player_id = new.id;
  else
    update public.clothing_stock_movements set person_id = new.person_id where coach_id = new.id;
  end if;

  -- La persona anterior se borra si ya no la usa nada.
  delete from public.personas p
  where p.id = old.person_id
    and not exists (select 1 from public.players where person_id = p.id)
    and not exists (select 1 from public.coaches where person_id = p.id)
    and not exists (select 1 from public.users where person_id = p.id)
    and not exists (select 1 from public.payments where person_id = p.id)
    and not exists (select 1 from public.clothing_stock_movements where person_id = p.id);
  return null;
end;
$$;

-- Después de `*_persona_push_trg` (orden alfabético).
drop trigger if exists players_persona_relink_trg on public.players;
create trigger players_persona_relink_trg
  after update on public.players
  for each row when (old.person_id is distinct from new.person_id)
  execute function public.ficha_relink_persona();

drop trigger if exists coaches_persona_relink_trg on public.coaches;
create trigger coaches_persona_relink_trg
  after update on public.coaches
  for each row when (old.person_id is distinct from new.person_id)
  execute function public.ficha_relink_persona();

create or replace function public.account_relink_persona()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.payments set person_id = new.person_id
  where user_id = new.id and player_id is null and person_id is null;
  return null;
end;
$$;

drop trigger if exists users_persona_relink_trg on public.users;
create trigger users_persona_relink_trg
  after update on public.users
  for each row when (old.person_id is distinct from new.person_id and new.person_id is not null)
  execute function public.account_relink_persona();

commit;

notify pgrst, 'reload schema';

-- Comprobación: las dos primeras cifras deben ser 0.
select
  (select count(*) from public.payments
     where player_id is not null and person_id is null) as pagos_con_ficha_sin_persona,
  (select count(*) from public.clothing_stock_movements
     where (player_id is not null or coach_id is not null) and person_id is null)
     as entregas_con_ficha_sin_persona,
  (select count(*) from public.payments where person_id is null) as pagos_sin_persona,
  (select count(*) from public.clothing_stock_movements where person_id is null)
     as movimientos_sin_persona;
