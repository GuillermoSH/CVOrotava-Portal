import "server-only";

import { requirePortalRole } from "@/lib/auth/portal-access";
import { getRosterDb } from "@/lib/roster/repository/client";

/** Quién hace un cambio en las zonas internas de dirección (tareas, solicitudes). */
export type StaffActor = { role: "admin" | "manager"; userId: string | null; name: string | null };

/** Solo admin y manager; cualquier otro rol recibe `deniedMessage`. */
export async function requireStaffActor(deniedMessage: string): Promise<StaffActor> {
  const role = await requirePortalRole();
  if (role !== "admin" && role !== "manager") {
    throw new Error(deniedMessage);
  }
  const { data } = await (await getRosterDb()).auth.getUser();
  const user = data.user;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const fromMeta = [meta.full_name, meta.name].find(
    (v): v is string => typeof v === "string" && v.trim() !== "",
  );
  return { role, userId: user?.id ?? null, name: fromMeta?.trim() ?? user?.email ?? null };
}
