import "server-only";

import type { Coach } from "@/lib/coaches/constants";
import type { CoachData } from "@/lib/coaches/schema";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * La tabla `coaches` está cerrada a los roles de cliente: se usa el service role,
 * así que quien llame debe haber pasado antes `requireRosterWriteAccess`.
 */
const COLUMNS =
  "id, first_name, last_name, birth_date, dni, email, phone, address_street_type, address_street, address_number, address_door, address_postal_code, address_municipality, address_province, level, photo_path, is_active, clothing_size, garment_sizes, photo_taken, license_completed, spanish_license_completed, player_id, user_id, person_id";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function table() {
  return createServiceRoleClient().from("coaches");
}

export async function listCoaches(): Promise<Coach[]> {
  const { data, error } = await table().select(COLUMNS).order("first_name").order("last_name");
  if (error) throw new Error(`No se pudieron cargar los entrenadores: ${error.message}`);
  return (data ?? []) as Coach[];
}

export async function getCoach(id: string): Promise<Coach | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error } = await table().select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar la ficha: ${error.message}`);
  return (data as Coach | null) ?? null;
}

function writeError(error: { code?: string; message: string }): Error {
  if (error.code !== "23505") return new Error(error.message);
  return new Error(
    error.message.includes("coaches_user_id")
      ? "Esa cuenta ya está vinculada a otro entrenador"
      : "Ya hay un entrenador con ese documento",
  );
}

export async function insertCoach(values: CoachData): Promise<string> {
  const { data, error } = await table().insert(values).select("id").single();
  if (error) throw writeError(error);
  return data.id as string;
}

export async function updateCoach(
  id: string,
  patch: Partial<CoachData> & { is_active?: boolean; photo_path?: string | null },
): Promise<void> {
  const { error } = await table()
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw writeError(error);
}
