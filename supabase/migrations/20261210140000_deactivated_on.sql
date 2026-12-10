-- Fecha de baja de jugadores y entrenadores.
-- Prerequisite: 20261210120000_coaches.sql
--
-- La pone la base de datos al cambiar `is_active`, así que vale igual desde Portal o Team Manager.
-- Las bajas anteriores a esta migración se quedan sin fecha: no hay de dónde sacarla con certeza.
-- COMPATIBLE con la app publicada. Se puede ejecutar más de una vez.

begin;

alter table public.players add column if not exists deactivated_on date;
alter table public.coaches add column if not exists deactivated_on date;

create or replace function public.set_deactivated_on()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_active then
    -- Al reactivar se borra: la ficha ya no está de baja.
    new.deactivated_on := null;
  elsif tg_op = 'UPDATE' and old.is_active then
    -- Se respeta una fecha indicada a mano en el mismo cambio.
    new.deactivated_on := coalesce(new.deactivated_on, (now() at time zone 'Atlantic/Canary')::date);
  end if;
  return new;
end;
$$;

drop trigger if exists players_deactivated_on_trg on public.players;
create trigger players_deactivated_on_trg
  before insert or update of is_active, deactivated_on on public.players
  for each row execute function public.set_deactivated_on();

drop trigger if exists coaches_deactivated_on_trg on public.coaches;
create trigger coaches_deactivated_on_trg
  before insert or update of is_active, deactivated_on on public.coaches
  for each row execute function public.set_deactivated_on();

commit;
