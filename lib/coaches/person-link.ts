import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Las otras fichas de la misma persona. Quien llame debe haber exigido rol de escritura. */

export type LinkedPlayer = { id: string; isActive: boolean };

/** Ficha de jugador más reciente de esa persona, si es jugador. */
export async function findLinkedPlayer(personId: string | null): Promise<LinkedPlayer | null> {
  if (!personId) return null;
  const { data, error } = await createServiceRoleClient()
    .from("players")
    .select("id, is_active")
    .eq("person_id", personId)
    .order("season", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo buscar la ficha de jugador: ${error.message}`);
  return data ? { id: data.id as string, isActive: data.is_active as boolean } : null;
}

/** Ficha de entrenador de la persona de este jugador, si también entrena. */
export async function findLinkedCoachId(playerId: string): Promise<string | null> {
  const db = createServiceRoleClient();
  const player = await db.from("players").select("person_id").eq("id", playerId).maybeSingle();
  if (player.error || !player.data?.person_id) return null;
  const coach = await db
    .from("coaches")
    .select("id")
    .eq("person_id", player.data.person_id)
    .maybeSingle();
  return (coach.data?.id as string | undefined) ?? null;
}

/** Fichas de jugador de quienes ya son entrenadores, con su ficha de entrenador. */
export async function coachIdsByPlayerId(): Promise<Map<string, string>> {
  const db = createServiceRoleClient();
  const coaches = await db.from("coaches").select("id, person_id").not("person_id", "is", null);
  if (coaches.error) throw new Error(`No se pudieron cargar los entrenadores: ${coaches.error.message}`);

  const byPerson = new Map(coaches.data.map((row) => [row.person_id as string, row.id as string]));
  if (byPerson.size === 0) return new Map();

  const players = await db.from("players").select("id, person_id").in("person_id", [...byPerson.keys()]);
  if (players.error) throw new Error(`No se pudieron cargar los jugadores: ${players.error.message}`);
  return new Map(
    players.data.map((row) => [row.id as string, byPerson.get(row.person_id as string) as string]),
  );
}
