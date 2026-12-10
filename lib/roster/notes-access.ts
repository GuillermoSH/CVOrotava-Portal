import "server-only";

import { requirePortalRole } from "@/lib/auth/portal-access";
import { PLAYER_NOTE_MAX_LENGTH } from "@/lib/roster/constants";
import { getRosterDb } from "@/lib/roster/repository/client";

/** Solo admin y manager: las anotaciones no las ven entrenadores ni familias. */
export async function requireNotesAccess(): Promise<{
  role: "admin" | "manager";
  userId: string | null;
  name: string | null;
}> {
  const role = await requirePortalRole();
  if (role !== "admin" && role !== "manager") {
    throw new Error("No tienes permiso para las anotaciones");
  }
  const { data } = await (await getRosterDb()).auth.getUser();
  const user = data.user;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const fromMeta = [meta.full_name, meta.name].find(
    (v): v is string => typeof v === "string" && v.trim() !== "",
  );
  return { role, userId: user?.id ?? null, name: fromMeta?.trim() ?? user?.email ?? null };
}

export function cleanNoteBody(raw: unknown): { body: string } | { error: string } {
  const body = typeof raw === "string" ? raw.trim() : "";
  if (!body) return { error: "Escribe la anotación" };
  if (body.length > PLAYER_NOTE_MAX_LENGTH) {
    return { error: `Máximo ${PLAYER_NOTE_MAX_LENGTH} caracteres` };
  }
  return { body };
}
