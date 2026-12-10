"use server";

import { refresh } from "next/cache";

import { invalidatePayments, invalidateRoster } from "@/lib/cache/invalidate";
import { contactsForPlayerAge } from "@/lib/roster/age";
import { getCurrentSeason } from "@/lib/season";
import { requireRosterAdminAccess, requireRosterWriteAccess } from "@/lib/roster/auth";
import { getRosterDb } from "@/lib/roster/repository/client";
import {
  bulkSetPlayersActive,
  bulkSetPlayersFeeMode,
  bulkSetPlayersTeam,
  bulkUpdatePlayerChecklist,
  createPlayer,
  deletePlayers,
  getPlayerById,
  setPlayerActive,
  updatePlayer,
  updatePlayerChecklistField,
} from "@/lib/roster/repository/players";
import { findJerseyConflict } from "@/lib/roster/repository/garment-sizes";
import { createTeam, getTeamById } from "@/lib/roster/repository/teams";
import {
  bulkSetPlayersActiveSchema,
  bulkSetPlayersFeeModeSchema,
  bulkSetPlayersTeamSchema,
  bulkUpdatePlayerChecklistSchema,
  createPlayerSchema,
  createTeamSchema,
  deletePlayersSchema,
  quickCreatePlayerSchema,
  setPlayerActiveSchema,
  updatePlayerChecklistFieldSchema,
  updatePlayerSchema,
} from "@/lib/roster/schemas";
import { PLAYER_PHOTOS_BUCKET } from "@/lib/roster/player-photo";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type ActionResult =
  | { ok: true; id?: string; updated?: number }
  | { ok: false; error: string; /** Campo de la ficha al que se refiere el error. */ field?: string };

/** Un dorsal por jugador activo y equipo: si ya lo lleva otro, el mensaje dice quién. */
async function jerseyConflictMessage(
  db: Awaited<ReturnType<typeof getRosterDb>>,
  {
    teamId,
    jerseyNumber,
    excludePlayerId,
  }: { teamId: string | null; jerseyNumber: number | null; excludePlayerId?: string },
): Promise<string | null> {
  if (!teamId || jerseyNumber == null) return null;
  const holder = await findJerseyConflict(db, { teamId, jerseyNumber, excludePlayerId });
  return holder ? `El dorsal ${jerseyNumber} ya lo lleva ${holder} en este equipo` : null;
}

function friendlyDbError(message: string): string {
  if (/players_address_street_type_chk/i.test(message)) {
    return "El tipo de vía no es válido";
  }
  if (/players_dni_season_unique/i.test(message)) {
    return "Ya hay un jugador con ese DNI en esta temporada";
  }
  if (/player_contacts_primary/i.test(message)) {
    return "Solo puede haber un contacto principal";
  }
  if (/player_contacts_relationship_chk/i.test(message)) {
    return "El parentesco no es válido. Si es mayor de edad, aplica en Supabase la migración 20260907150000_player_self_contact.sql.";
  }
  if (/clothing_size/i.test(message) && /does not exist|schema cache/i.test(message)) {
    return "Falta aplicar la migración de ficha de jugador en Supabase.";
  }
  if (
    /(first_name|spanish_license|player_contacts|docs_delivered|photo_taken|photo_consent|photo_path|in_whatsapp_group|address_street|birth_country|nationality|players\.gender|column .*gender)/i.test(
      message,
    ) &&
    /does not exist|schema cache/i.test(message)
  ) {
    return "Falta aplicar la migración de ficha / checklist de jugador en Supabase.";
  }
  return message;
}

export async function createPlayerAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = createPlayerSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    let teamCategory: string | null = null;
    let resolvedGender = parsed.data.gender ?? null;
    if (parsed.data.team_id) {
      const team = await getTeamById(db, parsed.data.team_id);
      if (!team) return { ok: false, error: "Equipo no encontrado" };
      if (team.season !== parsed.data.season) {
        return { ok: false, error: "El equipo no es de esta temporada" };
      }
      teamCategory = team.category;
      if (team.gender === "mixed") {
        if (resolvedGender !== "male" && resolvedGender !== "female") {
          return { ok: false, error: "Indica el sexo del jugador (equipo mixto)" };
        }
      } else if (!resolvedGender) {
        resolvedGender = team.gender;
      }
    }

    const contacts = contactsForPlayerAge({
      birthDate: parsed.data.birth_date,
      firstName: parsed.data.first_name,
      lastName: parsed.data.last_name,
      teamCategory,
      contacts: parsed.data.contacts,
    });

    const jerseyError = await jerseyConflictMessage(db, {
      teamId: parsed.data.team_id ?? null,
      jerseyNumber: parsed.data.jersey_number ?? null,
    });
    if (jerseyError) return { ok: false, error: jerseyError, field: "jersey_number" };

    const player = await createPlayer(db, {
      ...parsed.data,
      gender: resolvedGender,
      contacts,
    });
    invalidateRoster(parsed.data.season);
    refresh();
    return { ok: true, id: player.id };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

/** Alta rápida: solo nombre/apellidos (+ equipo opcional). Ver quickCreatePlayerSchema. */
export async function quickCreatePlayerAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = quickCreatePlayerSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    let resolvedGender: "male" | "female" | null = null;
    if (parsed.data.team_id) {
      const team = await getTeamById(db, parsed.data.team_id);
      if (!team) return { ok: false, error: "Equipo no encontrado" };
      if (team.season !== parsed.data.season) {
        return { ok: false, error: "El equipo no es de esta temporada" };
      }
      // Equipo mixto: se deja sin sexo — se pedirá al completar la ficha.
      if (team.gender !== "mixed") resolvedGender = team.gender;
    }

    const player = await createPlayer(db, {
      first_name: parsed.data.first_name,
      last_name: parsed.data.last_name,
      team_id: parsed.data.team_id,
      gender: resolvedGender,
      season: parsed.data.season,
    });
    invalidateRoster(parsed.data.season);
    refresh();
    return { ok: true, id: player.id };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function updatePlayerAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = updatePlayerSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const existing = await getPlayerById(db, parsed.data.id);
    if (!existing) return { ok: false, error: "Jugador no encontrado" };

    let teamCategory: string | null = null;
    let resolvedGender = parsed.data.gender ?? null;
    if (parsed.data.team_id) {
      const team = await getTeamById(db, parsed.data.team_id);
      if (!team) return { ok: false, error: "Equipo no encontrado" };
      teamCategory = team.category;
      if (team.gender === "mixed") {
        if (resolvedGender !== "male" && resolvedGender !== "female") {
          return { ok: false, error: "Indica el sexo del jugador (equipo mixto)" };
        }
      } else if (!resolvedGender) {
        resolvedGender = team.gender;
      }
    }

    const contacts = contactsForPlayerAge({
      birthDate: parsed.data.birth_date,
      firstName: parsed.data.first_name,
      lastName: parsed.data.last_name,
      teamCategory,
      contacts: parsed.data.contacts,
    });

    const jerseyError = await jerseyConflictMessage(db, {
      teamId: parsed.data.team_id ?? null,
      jerseyNumber: parsed.data.jersey_number ?? null,
      excludePlayerId: parsed.data.id,
    });
    if (jerseyError) return { ok: false, error: jerseyError, field: "jersey_number" };

    await updatePlayer(
      db,
      parsed.data.id,
      {
        ...parsed.data,
        gender: resolvedGender,
        contacts,
      },
      { preserve: parsed.data.preserve_fields },
    );
    invalidateRoster(parsed.data.season);
    refresh();
    return { ok: true, id: parsed.data.id };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function setPlayerActiveAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = setPlayerActiveSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const existing = await getPlayerById(db, parsed.data.id);
    if (!existing) return { ok: false, error: "Jugador no encontrado" };

    await setPlayerActive(db, parsed.data.id, parsed.data.is_active);
    invalidateRoster(existing.season);
    refresh();
    return { ok: true, id: parsed.data.id };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function updatePlayerChecklistFieldAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = updatePlayerChecklistFieldSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const existing = await getPlayerById(db, parsed.data.id);
    if (!existing) return { ok: false, error: "Jugador no encontrado" };

    await updatePlayerChecklistField(db, parsed.data.id, parsed.data.field, parsed.data.value);
    invalidateRoster(existing.season);
    refresh();
    return { ok: true, id: parsed.data.id };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function bulkUpdatePlayerChecklistAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = bulkUpdatePlayerChecklistSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const updated = await bulkUpdatePlayerChecklist(
      db,
      parsed.data.player_ids,
      parsed.data.field,
      parsed.data.value,
    );
    invalidateRoster(getCurrentSeason());
    refresh();
    return { ok: true, updated };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

/** Cuota en lote. Ampliada / sénior solo en categorías base: el resto se omite y se avisa. */
export async function bulkSetPlayersFeeModeAction(
  input: unknown,
): Promise<{ ok: true; updated: number; skipped: number } | { ok: false; error: string }> {
  try {
    await requireRosterWriteAccess();
    const parsed = bulkSetPlayersFeeModeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const result = await bulkSetPlayersFeeMode(db, parsed.data.player_ids, parsed.data.mode);
    invalidateRoster(getCurrentSeason());
    // Lo que debe cada jugador sale de su cuota: la matriz y los avisos de pago cambian.
    invalidatePayments();
    refresh();
    return { ok: true, ...result };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function bulkSetPlayersActiveAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = bulkSetPlayersActiveSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const updated = await bulkSetPlayersActive(
      db,
      parsed.data.player_ids,
      parsed.data.is_active,
    );
    invalidateRoster(getCurrentSeason());
    refresh();
    return { ok: true, updated };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function bulkSetPlayersTeamAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = bulkSetPlayersTeamSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const { player_ids, team_id } = parsed.data;
    let rosterSeason = getCurrentSeason();

    if (team_id) {
      const team = await getTeamById(db, team_id);
      if (!team) return { ok: false, error: "Equipo no encontrado" };
      rosterSeason = team.season;

      const { data: seasonRows, error: seasonError } = await db
        .from("players")
        .select("season")
        .in("id", player_ids);
      if (seasonError) throw new Error(seasonError.message);
      if ((seasonRows ?? []).some((row) => row.season !== team.season)) {
        return { ok: false, error: "El equipo no es de esta temporada" };
      }
    }

    const updated = await bulkSetPlayersTeam(db, player_ids, team_id);
    invalidateRoster(rosterSeason);
    refresh();
    return { ok: true, updated };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function deletePlayersAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterAdminAccess();
    const parsed = deletePlayersSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const { deleted, photoPaths } = await deletePlayers(db, parsed.data.player_ids);

    if (photoPaths.length > 0) {
      try {
        const admin = createServiceRoleClient();
        // La foto es de la persona, que se conserva: solo se borran las que nadie usa.
        const { data: kept, error: keptError } = await admin
          .from("personas")
          .select("photo_path")
          .in("photo_path", photoPaths);
        if (keptError) throw new Error(keptError.message);
        const inUse = new Set((kept ?? []).map((row) => row.photo_path as string));
        const unused = photoPaths.filter((path) => !inUse.has(path));
        if (unused.length > 0) {
          await admin.storage.from(PLAYER_PHOTOS_BUCKET).remove(unused);
        }
      } catch {
        // History rows already deleted; orphan Storage objects are acceptable.
      }
    }

    invalidateRoster(getCurrentSeason());
    refresh();
    return { ok: true, updated: deleted };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}

export async function createTeamAction(input: unknown): Promise<ActionResult> {
  try {
    await requireRosterWriteAccess();
    const parsed = createTeamSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getRosterDb();
    const team = await createTeam(db, parsed.data);
    invalidateRoster(parsed.data.season);
    refresh();
    return { ok: true, id: team.id };
  } catch (e) {
    return {
      ok: false,
      error: friendlyDbError(e instanceof Error ? e.message : "No autorizado"),
    };
  }
}
