-- Avisos de pago hechos a mano por WhatsApp desde las tareas del inicio.
-- Sirve para no volver a proponer a la misma familia durante 7 días y para dejar constancia
-- de cuándo se le avisó y de qué. ADITIVA: no toca payments (compartida con Team Manager).
-- Cerrada a `authenticated`: solo service role (servidor), como payment_waivers.

create table if not exists public.payment_whatsapp_contacts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  contacted_on date not null,
  -- [{ label, month, remaining }] de lo que se le avisó
  items jsonb not null default '[]'::jsonb,
  total numeric not null default 0,
  created_by uuid,
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint payment_whatsapp_contacts_unique unique (player_id, contacted_on)
);

comment on table public.payment_whatsapp_contacts is
  'Avisos de pago por WhatsApp marcados como hechos en el inicio del Portal. Uno por jugador y día.';

create index if not exists payment_whatsapp_contacts_day_idx
  on public.payment_whatsapp_contacts (contacted_on desc);

alter table public.payment_whatsapp_contacts enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.payment_whatsapp_contacts from anon, authenticated;
grant select, insert, delete on public.payment_whatsapp_contacts to service_role;

notify pgrst, 'reload schema';
