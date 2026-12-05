import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { playerNotesTag, rosterSeasonTag } from "@/lib/cache/tags";
import type { PlayerNoteKind } from "@/lib/roster/constants";
import { listPlayerIdsWithNotes } from "@/lib/roster/repository/notes";
import { countInactivePlayers } from "@/lib/roster/repository/players";
import { listTeams } from "@/lib/roster/repository/teams";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Team } from "@/lib/types/db";

/**
 * Datos de plantilla que no dependen del usuario y que casi nunca cambian.
 * Cacheados sin cookies (service role); la autorización va siempre fuera, en la
 * página. Se invalidan con `invalidateRoster(season)` al tocar jugadores o equipos.
 */

/** Equipos de la temporada (filtros, selects y categoría → audiencia de tarifa). */
export async function getCachedTeams(season: string): Promise<Team[]> {
  "use cache";
  cacheTag(rosterSeasonTag(season));
  cacheLife("hours");

  return listTeams(createServiceRoleClient(), season);
}

/** Cuántos jugadores inactivos hay (aviso del listado). */
export async function getCachedInactiveCount(season: string): Promise<number> {
  "use cache";
  cacheTag(rosterSeasonTag(season));
  cacheLife("hours");

  return countInactivePlayers(createServiceRoleClient(), season);
}

/** Jugadores con alguna anotación / incidencia (filtros del listado). Se invalida al escribir una. */
export async function getCachedNotedPlayerIds(): Promise<Record<PlayerNoteKind, string[]>> {
  "use cache";
  cacheTag(playerNotesTag());
  cacheLife("hours");

  return listPlayerIdsWithNotes(createServiceRoleClient());
}

/**
 * Contexto de los filtros «Con anotaciones» / «Con incidencias»: solo se lee si se filtra por
 * alguno de ellos y quien mira puede ver las anotaciones (admin/manager).
 */
export async function getNotesFilterContext(
  checklists: readonly string[] | undefined,
  canSeeNotes: boolean,
): Promise<{ notedPlayerIds?: Set<string>; incidentPlayerIds?: Set<string> }> {
  const wantsNotes = checklists?.includes("has_notes") ?? false;
  const wantsIncidents = checklists?.includes("has_incidents") ?? false;
  if (!canSeeNotes || (!wantsNotes && !wantsIncidents)) return {};
  const ids = await getCachedNotedPlayerIds();
  return {
    notedPlayerIds: wantsNotes ? new Set(ids.note) : undefined,
    incidentPlayerIds: wantsIncidents ? new Set(ids.incident) : undefined,
  };
}
