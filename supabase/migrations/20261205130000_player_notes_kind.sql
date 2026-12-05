-- Tipo de registro en las anotaciones del jugador: anotación (por defecto) o incidencia.
-- ADITIVA: las filas existentes quedan como 'note'.

alter table public.player_notes
  add column if not exists kind text not null default 'note';

alter table public.player_notes
  drop constraint if exists player_notes_kind_chk;
alter table public.player_notes
  add constraint player_notes_kind_chk check (kind in ('note', 'incident'));

comment on column public.player_notes.kind is
  'note = anotación interna; incident = incidencia (se destaca en amarillo/naranja en la ficha).';

notify pgrst, 'reload schema';
