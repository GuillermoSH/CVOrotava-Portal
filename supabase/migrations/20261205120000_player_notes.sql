-- Anotaciones internas de dirección sobre un jugador (ficha del Portal).
-- ADITIVA: no toca players (compartida con Team Manager). Varias por jugador, con autor y fecha.
-- Cerrada a `authenticated`: solo service role (servidor), como payment_whatsapp_contacts.

create table if not exists public.player_notes (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  body text not null,
  created_by uuid,
  -- Nombre o correo de quien la escribió, guardado al crearla (no hay tabla de perfiles).
  created_by_name text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz,
  constraint player_notes_body_len check (char_length(btrim(body)) between 1 and 2000)
);

comment on table public.player_notes is
  'Anotaciones internas (admin/manager) sobre un jugador en el Portal. No las ven familias ni entrenadores.';

create index if not exists player_notes_player_idx
  on public.player_notes (player_id, created_at desc);

alter table public.player_notes enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.player_notes from anon, authenticated;
grant select, insert, update, delete on public.player_notes to service_role;

notify pgrst, 'reload schema';
