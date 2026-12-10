import Link from "next/link";

import { findLinkedCoachId } from "@/lib/coaches/person-link";
import { appRoutes } from "@/lib/constants";

/** En la ficha de jugador: acceso a su ficha de entrenador, si la tiene. */
export async function AlsoCoachLink({ playerId }: { playerId: string }) {
  const coachId = await findLinkedCoachId(playerId);
  if (!coachId) return null;
  return (
    <Link
      href={appRoutes.coaches.detail(coachId)}
      className="w-fit rounded-full bg-[var(--club-brand-soft)] px-3 py-1.5 text-xs font-semibold text-brand"
    >
      También entrenador
    </Link>
  );
}
