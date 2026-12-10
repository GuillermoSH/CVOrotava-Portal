-- Cobros a grupos: un importe puntual (p. ej. calcetines bajo demanda) que deben unos jugadores
-- concretos, fuera de la tarifa de la temporada. Una fila por jugador; `charge_id` agrupa el
-- cobro y los pagos lo cierran con `payments.fee_code` = 'cobro_' || charge_id sin guiones.
-- No toca `payments` (tabla compartida con Team Manager): el pendiente se calcula, como la tarifa.
-- Cerrada a `authenticated`: solo service role, como payment_waivers.

create table if not exists public.payment_charges (
  id uuid primary key default gen_random_uuid(),
  charge_id uuid not null,
  season text not null check (season ~ '^\d{4}-\d{2}$'),
  player_id uuid not null references public.players(id) on delete cascade,
  label text not null check (length(label) between 1 and 80),
  amount numeric(10, 2) not null check (amount > 0),
  due_date date,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint payment_charges_unique unique (charge_id, player_id)
);

comment on table public.payment_charges is
  'Cobros puntuales a un grupo de jugadores. El pendiente = importe − pagos con su fee_code.';

create index if not exists payment_charges_season_idx on public.payment_charges (season);
create index if not exists payment_charges_player_idx on public.payment_charges (player_id);

alter table public.payment_charges enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.payment_charges from anon, authenticated;
grant select, insert, delete on public.payment_charges to service_role;

notify pgrst, 'reload schema';
