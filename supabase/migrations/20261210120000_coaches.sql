-- Fichas de entrenadores del Portal: una por persona (no por temporada).
-- ADITIVA: tabla y bucket nuevos; no toca nada compartido con Team Manager.
-- Cerrada a `authenticated`: solo service role (servidor), como tasks y player_notes.
-- `user_id` queda preparado para vincular la cuenta cuando se definan los accesos del rol
-- `coach` (ya existe en user_app_roles). Esta migración no asigna roles a nadie.

create table if not exists public.coaches (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  birth_date date,
  dni text,
  email text,
  phone text,
  address_street_type text,
  address_street text,
  address_number text,
  address_door text,
  address_postal_code text,
  address_municipality text,
  address_province text,
  level text,
  photo_path text,
  user_id uuid references public.users (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz,
  constraint coaches_level_chk check (
    level is null
    or level in ('sin_titulacion', 'en_formacion', 'nivel_1', 'nivel_2', 'nivel_3')
  )
);

comment on table public.coaches is
  'Fichas de entrenadores (admin/manager). Una por persona, sin temporada.';

create unique index if not exists coaches_dni_unique_idx
  on public.coaches (lower(dni))
  where dni is not null;
create unique index if not exists coaches_user_id_unique_idx
  on public.coaches (user_id)
  where user_id is not null;

alter table public.coaches enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.coaches from anon, authenticated;
grant select, insert, update, delete on public.coaches to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coach-photos', 'coach-photos', false, 204800, array['image/webp', 'image/jpeg']::text[])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
