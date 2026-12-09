import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Foto de cuenta (Google) de quien lleva cada tarea, por id de usuario. No se guarda en la tabla
 * de tareas: se lee de `auth.users` (`user_metadata.avatar_url` o `picture`) con service role, así
 * está siempre al día. Quien no tenga foto, o si falla la consulta, simplemente no aparece.
 */
export async function loadAssigneeAvatars(
  db: SupabaseClient,
  ids: ReadonlyArray<string | null>,
): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const entries = await Promise.all(
    unique.map(async (id): Promise<[string, string] | null> => {
      try {
        const { data } = await db.auth.admin.getUserById(id);
        const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
        const url = [meta.avatar_url, meta.picture].find(
          (value): value is string => typeof value === "string" && value.startsWith("https://"),
        );
        return url ? [id, url] : null;
      } catch {
        return null;
      }
    }),
  );
  return Object.fromEntries(entries.filter((entry): entry is [string, string] => entry !== null));
}
