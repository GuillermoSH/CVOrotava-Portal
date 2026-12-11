-- Solicitudes de inscripción que llegan de la web pública, y su seguimiento en el Portal.
-- ADITIVA: dos tablas nuevas; no toca ninguna existente (base compartida con Team Manager).
-- Cerradas a anon y authenticated: solo service role (servidor), como tasks. Se puede repetir.

begin;

create table if not exists public.signup_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  birth_date date not null,
  contact_email text,
  contact_phone text,
  interest text,
  message text,
  status text not null default 'new',
  assigned_to uuid,
  assigned_to_name text,
  follow_up_on date,
  -- Ficha creada a partir de la solicitud. Si se borra el jugador, la solicitud se queda.
  player_id uuid references public.players (id) on delete set null,
  -- Huella de la IP (HMAC) para limitar envíos; no es la IP.
  ip_hash text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz,
  constraint signup_requests_status_chk
    check (status in ('new', 'contacted', 'trial', 'joined', 'discarded')),
  constraint signup_requests_contact_chk
    check (contact_email is not null or contact_phone is not null),
  constraint signup_requests_name_len check (char_length(btrim(full_name)) between 1 and 100),
  constraint signup_requests_message_len check (message is null or char_length(message) <= 1000)
);

comment on table public.signup_requests is
  'Solicitudes de inscripción de la web. Estados: new, contacted, trial, joined, discarded.';

create index if not exists signup_requests_status_idx on public.signup_requests (status, created_at desc);
create index if not exists signup_requests_recent_idx on public.signup_requests (created_at desc, ip_hash);

create table if not exists public.signup_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.signup_requests (id) on delete cascade,
  kind text not null default 'note',
  body text not null,
  author_id uuid,
  author_name text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint signup_request_events_kind_chk check (kind in ('note', 'status')),
  constraint signup_request_events_body_len check (char_length(btrim(body)) between 1 and 2000)
);

create index if not exists signup_request_events_request_idx
  on public.signup_request_events (request_id, created_at);

alter table public.signup_requests enable row level security;
alter table public.signup_request_events enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.signup_requests from anon, authenticated;
revoke all on public.signup_request_events from anon, authenticated;
grant select, insert, update, delete on public.signup_requests to service_role;
grant select, insert, update, delete on public.signup_request_events to service_role;

commit;

notify pgrst, 'reload schema';
