-- Justificación de un cobro de más (p. ej. ese mes aún tenía la cuota ampliada): el importe
-- justificado cuenta como parte de la cuota de ese concepto y deja de figurar como sobrante.
-- Aditiva y reversible: no toca `payments`. Cerrada a `authenticated`, como payment_waivers.
-- billing_month: mes natural (1–12) para mensualidades; 0 para conceptos únicos.

create table if not exists public.payment_justifications (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  season text not null check (season ~ '^\d{4}-\d{2}$'),
  fee_code text not null,
  billing_month smallint not null default 0 check (billing_month between 0 and 12),
  amount numeric(10, 2) not null check (amount > 0),
  reason text not null check (length(reason) between 1 and 200),
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint payment_justifications_unique unique (player_id, season, fee_code, billing_month)
);

comment on table public.payment_justifications is
  'Cobro de más explicado por jugador, temporada y concepto/mes. No toca payments; reversible borrando la fila.';

create index if not exists payment_justifications_season_idx
  on public.payment_justifications (season);

alter table public.payment_justifications enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.payment_justifications from anon, authenticated;
grant select, insert, update, delete on public.payment_justifications to service_role;

notify pgrst, 'reload schema';
