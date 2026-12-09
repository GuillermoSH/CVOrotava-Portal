-- Tareas: dos estados (Por hacer / Hecha) y capturas adjuntas.
-- Prerequisite: 20261209120000_tasks.sql
-- Las tareas que estaban en «Haciendo» pasan a «Por hacer». No se borra ninguna tarea.

update public.tasks
set status = 'todo', done_at = null
where status = 'doing';

alter table public.tasks drop constraint if exists tasks_status_chk;
alter table public.tasks
  add constraint tasks_status_chk check (status in ('todo', 'done'));

comment on table public.tasks is
  'Tareas internas (admin/manager) del Portal. Estados: todo (Por hacer), done (Hecha).';

-- Ya no hay estado «Haciendo»: la fecha de inicio deja de tener sentido.
alter table public.tasks drop column if exists started_at;

-- Capturas adjuntas: paths del bucket privado `task-images` (`tasks/<uuid>.webp|jpg`).
alter table public.tasks
  add column if not exists image_paths text[] not null default '{}'::text[];

-- Bucket privado para las capturas pegadas en las tareas (acceso solo con service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-images',
  'task-images',
  false,
  1048576,
  array['image/webp', 'image/jpeg']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
