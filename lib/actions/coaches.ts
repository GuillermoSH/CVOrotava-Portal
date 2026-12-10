"use server";

import { revalidatePath } from "next/cache";

import { coachValuesFromPlayer, type PlayerImport } from "@/lib/coaches/player-import";
import { coachPhotoObjectPath } from "@/lib/coaches/constants";
import { PLAYER_PHOTOS_BUCKET } from "@/lib/roster/player-photo";
import { getCoach, insertCoach, updateCoach } from "@/lib/coaches/repository";
import { findLinkedCoachId } from "@/lib/coaches/person-link";
import { coachSchema, type CoachFormValues } from "@/lib/coaches/schema";
import { appRoutes } from "@/lib/constants";
import { requireRosterWriteAccess } from "@/lib/roster/auth";
import { getRosterDb } from "@/lib/roster/repository/client";
import { getPlayerById } from "@/lib/roster/repository/players";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type Failure = { ok: false; error: string };

function failure(e: unknown, fallback: string): Failure {
  return { ok: false, error: e instanceof Error ? e.message : fallback };
}

function invalidateCoaches() {
  revalidatePath(appRoutes.coaches.list, "layout");
}

async function requireCoach(id: string) {
  const coach = await getCoach(id);
  if (!coach) throw new Error("Entrenador no encontrado");
  return coach;
}

/** Datos de la ficha de un jugador para rellenar la de entrenador. */
export async function getPlayerImportAction(
  playerId: string,
): Promise<{ ok: true; data: PlayerImport; hasPhoto: boolean } | Failure> {
  await requireRosterWriteAccess();
  try {
    const player = await getPlayerById(await getRosterDb(), playerId);
    if (!player) return { ok: false, error: "Jugador no encontrado" };
    return { ok: true, data: coachValuesFromPlayer(player), hasPhoto: Boolean(player.photo_path) };
  } catch (e) {
    return failure(e, "No se pudieron traer los datos");
  }
}

/** Alta (sin `id`) o edición de la ficha. */
export async function saveCoachAction(
  values: CoachFormValues,
  id?: string,
): Promise<{ ok: true; id: string } | Failure> {
  await requireRosterWriteAccess();
  const parsed = coachSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos" };
  }
  try {
    const current = id ? await requireCoach(id) : null;
    let coachId = id;
    if (coachId) {
      await requireCoach(coachId);
      await updateCoach(coachId, parsed.data);
    } else {
      coachId = await insertCoach(parsed.data);
    }
    invalidateCoaches();
    return { ok: true, id: coachId };
  } catch (e) {
    return failure(e, "No se pudo guardar la ficha");
  }
}

export async function setCoachActiveAction(
  id: string,
  isActive: boolean,
): Promise<{ ok: true } | Failure> {
  await requireRosterWriteAccess();
  try {
    await requireCoach(id);
    await updateCoach(id, { is_active: isActive === true });
    invalidateCoaches();
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo cambiar el estado");
  }
}

/** La foto es de la persona: se usa la que ya tenga, esté bajo la ficha que esté. */
const photoPathOf = (coach: { id: string; photo_path: string | null }) =>
  coach.photo_path ?? coachPhotoObjectPath(coach.id);

export async function createCoachPhotoUploadUrl(
  coachId: string,
): Promise<{ ok: true; token: string; path: string } | Failure> {
  await requireRosterWriteAccess();
  try {
    const coach = await requireCoach(coachId);
    const { data, error } = await createServiceRoleClient()
      .storage.from(PLAYER_PHOTOS_BUCKET)
      .createSignedUploadUrl(photoPathOf(coach), { upsert: true });
    if (error || !data) return { ok: false, error: error?.message ?? "No se pudo preparar la subida" };
    return { ok: true, token: data.token, path: data.path };
  } catch (e) {
    return failure(e, "No se pudo preparar la subida");
  }
}

export async function confirmCoachPhoto(
  coachId: string,
): Promise<{ ok: true; photo_taken: boolean } | Failure> {
  await requireRosterWriteAccess();
  try {
    const coach = await requireCoach(coachId);
    const path = photoPathOf(coach);
    const { data, error } = await createServiceRoleClient()
      .storage.from(PLAYER_PHOTOS_BUCKET)
      .download(path);
    if (error || !data) return { ok: false, error: "No se encontró la foto subida" };
    // Subir la foto marca el paso «Foto hecha».
    await updateCoach(coach.id, { photo_path: path, photo_taken: true });
    invalidateCoaches();
    return { ok: true, photo_taken: true };
  } catch (e) {
    return failure(e, "No se pudo guardar la foto");
  }
}

export async function removeCoachPhoto(coachId: string): Promise<{ ok: true } | Failure> {
  await requireRosterWriteAccess();
  try {
    const coach = await requireCoach(coachId);
    const { error } = await createServiceRoleClient()
      .storage.from(PLAYER_PHOTOS_BUCKET)
      .remove([photoPathOf(coach)]);
    if (error && !/not found/i.test(error.message)) return { ok: false, error: error.message };
    await updateCoach(coach.id, { photo_path: null });
    invalidateCoaches();
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo quitar la foto");
  }
}

/**
 * Alta de un jugador como entrenador: los datos salen de su ficha (la foto, el contacto y las
 * tallas los pone la base de datos desde su persona) y solo se piden nivel y pasos del alta.
 */
export async function createCoachFromPlayerAction(input: {
  player_id: string;
  level: string;
  photo_taken: boolean;
  license_completed: boolean;
  spanish_license_completed: boolean;
}): Promise<{ ok: true; id: string; name: string } | Failure> {
  await requireRosterWriteAccess();
  try {
    const player = await getPlayerById(await getRosterDb(), input.player_id);
    if (!player) return { ok: false, error: "Jugador no encontrado" };
    if (await findLinkedCoachId(player.id)) {
      return { ok: false, error: `${player.full_name} ya es entrenador` };
    }

    const parsed = coachSchema.safeParse({
      ...coachValuesFromPlayer(player),
      level: input.level,
      photo_taken: input.photo_taken === true,
      license_completed: input.license_completed === true,
      spanish_license_completed: input.spanish_license_completed === true,
      player_id: player.id,
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: `Corrige antes su ficha de jugador: ${parsed.error.issues[0]?.message ?? "datos no válidos"}`,
      };
    }

    const id = await insertCoach(parsed.data);
    invalidateCoaches();
    return { ok: true, id, name: player.full_name };
  } catch (e) {
    return failure(e, "No se pudo dar de alta");
  }
}
