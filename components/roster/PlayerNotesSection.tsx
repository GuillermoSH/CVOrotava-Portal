import { cache } from "react";

import { PlayerNotesNotice } from "@/components/roster/PlayerNotesNotice";
import { PlayerNotesPanel } from "@/components/roster/PlayerNotesPanel";
import type { UserRole } from "@/lib/constants";
import { listPlayerNotes } from "@/lib/roster/repository/notes";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Una sola lectura por petición para el aviso de arriba y la sección de abajo. */
const loadPlayerNotes = cache(async (playerId: string) => {
  const [notes, claims] = await Promise.all([
    listPlayerNotes(createServiceRoleClient(), playerId),
    (async () => (await (await createClient()).auth.getClaims()).data?.claims)(),
  ]);
  return { notes, currentUserId: typeof claims?.sub === "string" ? claims.sub : null };
});

/** Aviso arriba de la ficha con las últimas anotaciones (solo admin/manager). */
export async function PlayerNotesHighlight({ playerId }: { playerId: string }) {
  const { notes, currentUserId } = await loadPlayerNotes(playerId);
  return <PlayerNotesNotice notes={notes} currentUserId={currentUserId} />;
}

/** Anotaciones internas del jugador (solo admin/manager). Streamea aparte de la ficha. */
export async function PlayerNotesSection({ playerId, role }: { playerId: string; role: UserRole }) {
  const { notes, currentUserId } = await loadPlayerNotes(playerId);
  return (
    <PlayerNotesPanel
      playerId={playerId}
      notes={notes}
      currentUserId={currentUserId}
      isAdmin={role === "admin"}
    />
  );
}
