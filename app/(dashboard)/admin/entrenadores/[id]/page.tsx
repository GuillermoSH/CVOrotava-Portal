import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PlayerClothingSection } from "@/components/clothing/PlayerClothingSection";
import { CoachDeliveryButton } from "@/components/coaches/CoachDeliverySheet";
import { CoachForm } from "@/components/coaches/CoachForm";
import { PlayerNeighborNav } from "@/components/roster/PlayerNeighborNav";
import { PlayerNotesNotice } from "@/components/roster/PlayerNotesNotice";
import { PlayerNotesPanel } from "@/components/roster/PlayerNotesPanel";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { Bone } from "@/components/shared/skeletons";
import {
  buildStorageTree,
  enrichCoachClothing,
  enrichDeliverableInventory,
} from "@/lib/clothing/snapshots";
import { loadCoachFormOptions } from "@/lib/coaches/form-options";
import { listCoachNotes } from "@/lib/coaches/notes";
import { findLinkedPlayer } from "@/lib/coaches/person-link";
import { getCoach, listCoaches } from "@/lib/coaches/repository";
import { appRoutes } from "@/lib/constants";
import { requireRosterWriteAccess } from "@/lib/roster/auth";
import { createClient } from "@/lib/supabase/server";

/** Ropa del entrenador, stock y árbol de almacén: pesan más que la ficha, así que streamean. */
async function CoachClothing({ coachId, name, canDeliver }: {
  coachId: string;
  name: string;
  canDeliver: boolean;
}) {
  const [clothing, lots, storageTree] = await Promise.all([
    enrichCoachClothing(coachId),
    enrichDeliverableInventory(),
    buildStorageTree(),
  ]);

  return (
    <PlayerClothingSection
      holder="coach"
      possession={clothing.possession}
      history={clothing.history}
      coachHolderIds={clothing.coachHolderIds}
      lots={lots}
      storageTree={storageTree}
      canWrite
      action={
        canDeliver ? (
          <CoachDeliveryButton
            coachId={coachId}
            coachName={name}
            lots={lots}
            storageTree={storageTree}
          />
        ) : null
      }
    />
  );
}

async function CoachDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const role = await requireRosterWriteAccess();
  const { id } = await params;
  const coach = await getCoach(id);
  if (!coach) notFound();

  const [options, linkedPlayer, coaches, notes, claims] = await Promise.all([
    loadCoachFormOptions(coach.player_id),
    findLinkedPlayer(coach.person_id),
    listCoaches(),
    listCoachNotes(coach.id),
    (async () => (await (await createClient()).auth.getClaims()).data?.claims)(),
  ]);
  const currentUserId = typeof claims?.sub === "string" ? claims.sub : null;

  // Mismo orden que el listado: activos primero.
  const ordered = [...coaches.filter((c) => c.is_active), ...coaches.filter((c) => !c.is_active)];
  const index = ordered.findIndex((c) => c.id === coach.id);
  const neighbor = (offset: number) => {
    const other = ordered[index + offset];
    return other
      ? { name: `${other.first_name} ${other.last_name}`, href: appRoutes.coaches.detail(other.id) }
      : null;
  };

  return (
    <CoachForm
      key={coach.id}
      coach={coach}
      {...options}
      linkedPlayer={linkedPlayer}
      navigation={
        index >= 0 && ordered.length > 1 ? (
          <PlayerNeighborNav
            noun="Entrenador"
            position={index + 1}
            total={ordered.length}
            prev={neighbor(-1)}
            next={neighbor(1)}
          />
        ) : undefined
      }
      notice={<PlayerNotesNotice notes={notes} currentUserId={currentUserId} />}
    >
      <PlayerNotesPanel
        owner="coach"
        playerId={coach.id}
        notes={notes}
        currentUserId={currentUserId}
        isAdmin={role === "admin"}
      />
      <Suspense fallback={<Bone className="h-32 w-full rounded-lg" />}>
        <CoachClothing
          coachId={coach.id}
          name={`${coach.first_name} ${coach.last_name}`}
          // Quien también es jugador en activo recibe la ropa desde su ficha de jugador.
          canDeliver={coach.is_active && !linkedPlayer?.isActive}
        />
      </Suspense>
    </CoachForm>
  );
}

export default function CoachDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <RuntimePage kind="coach-form">
      <CoachDetailContent params={params} />
    </RuntimePage>
  );
}
