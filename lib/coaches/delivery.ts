import "server-only";

import { coachIdsByPlayerId } from "@/lib/coaches/person-link";
import { listCoaches } from "@/lib/coaches/repository";
import type { ClothingSize } from "@/lib/types/db";

export type DeliveryCoach = {
  id: string;
  full_name: string;
  clothing_size: ClothingSize | null;
};

/**
 * Entrenadores en activo que se pueden elegir en Ropa → Entregas. Quien además es jugador en
 * activo queda fuera: recibe la ropa como jugador. Quien llame debe haber exigido rol de escritura.
 */
export async function listDeliveryCoaches(activePlayerIds: Set<string>): Promise<DeliveryCoach[]> {
  const [coaches, coachByPlayer] = await Promise.all([listCoaches(), coachIdsByPlayerId()]);
  const alsoPlayer = new Set(
    [...coachByPlayer].flatMap(([playerId, coachId]) =>
      activePlayerIds.has(playerId) ? [coachId] : [],
    ),
  );

  return coaches
    .filter((coach) => coach.is_active && !alsoPlayer.has(coach.id))
    .map((coach) => ({
      id: coach.id,
      full_name: `${coach.first_name} ${coach.last_name}`,
      clothing_size: coach.clothing_size as ClothingSize | null,
    }));
}
