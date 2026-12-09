-- Tareas internas de dirección en el Portal, con flujo Por hacer → Haciendo → Hecha.
-- ADITIVA: tabla nueva, no toca players ni payments (compartidas con Team Manager).
-- Cerrada a `authenticated`: solo service role (servidor), como player_notes.
-- NOTA: esta es la versión ya aplicada. Los cambios posteriores (dos estados, imágenes) van en
-- 20261209130000_tasks_two_states_images.sql.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  status text not null default 'todo',
  -- Jugador al que se refiere la tarea (opcional). Si se borra el jugador, la tarea se queda.
  player_id uuid references public.players (id) on delete set null,
  due_on date,
  -- Persona asignada (auth.users.id) y su nombre guardado al asignar (no hay tabla de perfiles).
  assigned_to uuid,
  assigned_to_name text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz,
  started_at timestamptz,
  done_at timestamptz,
  constraint tasks_status_chk check (status in ('todo', 'doing', 'done')),
  constraint tasks_title_len check (char_length(btrim(title)) between 1 and 160),
  constraint tasks_body_len check (body is null or char_length(body) <= 2000)
);

comment on table public.tasks is
  'Tareas internas (admin/manager) del Portal. Estados: todo (Por hacer), doing (Haciendo), done (Hecha).';

create index if not exists tasks_status_idx on public.tasks (status, due_on nulls last, created_at desc);
create index if not exists tasks_player_idx on public.tasks (player_id) where player_id is not null;

alter table public.tasks enable row level security;

-- Sin policies y sin privilegios para los roles de cliente: solo service role (servidor).
revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to service_role;

notify pgrst, 'reload schema';
