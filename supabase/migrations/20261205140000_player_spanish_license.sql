-- Licencia de la Federación Española (RFEVB) además de la canaria (`license_completed`).
-- ADITIVA en players (compartida con Team Manager): columna nueva con default, nada más.

alter table public.players
  add column if not exists spanish_license_completed boolean not null default false;

comment on column public.players.spanish_license_completed is
  'Licencia de la Federación Española (RFEVB) hecha esta temporada. La canaria es license_completed.';

notify pgrst, 'reload schema';
