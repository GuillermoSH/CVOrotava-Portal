import "server-only";

import { coachIdsByPlayerId } from "@/lib/coaches/person-link";
import { getRosterDb } from "@/lib/roster/repository/client";
import { getPlayerById, listActivePlayers } from "@/lib/roster/repository/players";
import { getCurrentSeason } from "@/lib/season";

/** Jugadores en activo que todavía no son entrenadores (más el ya vinculado, si lo hay). */
export async function loadCoachFormOptions(linkedPlayerId?: string | null) {
  const db = await getRosterDb();
  const [active, coachByPlayer] = await Promise.all([
    listActivePlayers(db, getCurrentSeason()),
    coachIdsByPlayerId(),
  ]);
  const players = active
    .filter((p) => !coachByPlayer.has(p.id))
    .map((p) => ({ id: p.id, name: p.full_name, hasPhoto: false }));

  // La ficha vinculada puede ser de otra temporada o estar de baja.
  if (linkedPlayerId && !players.some((p) => p.id === linkedPlayerId)) {
    const linked = await getPlayerById(db, linkedPlayerId);
    if (linked) players.push({ id: linked.id, name: linked.full_name, hasPhoto: false });
  }
  return { players };
}
