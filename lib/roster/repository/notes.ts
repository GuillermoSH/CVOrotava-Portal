import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isMissingTableError } from "@/lib/payments/repository/exemptions";
import { isPlayerNoteKind, type PlayerNoteKind } from "@/lib/roster/constants";

/**
 * Anotaciones internas de un jugador (`player_notes`). Tabla cerrada a `authenticated`:
 * solo service role. Sin la migración aplicada se trata como «sin anotaciones» al leer.
 */

const TABLE = "player_notes";
const MISSING = "Falta aplicar la migración de anotaciones de jugadores";
const COLUMNS = "id, player_id, kind, body, created_by, created_by_name, created_at, updated_at";
/** Sin la migración del tipo (`kind`) todo se lee como anotación. */
const LEGACY_COLUMNS = "id, player_id, body, created_by, created_by_name, created_at, updated_at";
const MISSING_KIND = "Falta aplicar la migración del tipo de registro (anotación / incidencia)";

function isMissingColumnError(error: { code?: string } | null): boolean {
  return error?.code === "42703" || error?.code === "PGRST204";
}

export type PlayerNote = {
  id: string;
  playerId: string;
  kind: PlayerNoteKind;
  body: string;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string | null;
};

type NoteRow = {
  id: string;
  player_id: string;
  kind: string | null;
  body: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string | null;
};

function mapNote(row: NoteRow): PlayerNote {
  return {
    id: row.id,
    playerId: row.player_id,
    kind: isPlayerNoteKind(row.kind) ? row.kind : "note",
    body: row.body,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function writeError(error: { code?: string; message?: string }): Error {
  if (isMissingColumnError(error)) return new Error(MISSING_KIND);
  return new Error(isMissingTableError(error) ? MISSING : `${TABLE}: ${error.message}`);
}

/** Anotaciones de un jugador, de la más reciente a la más antigua. */
export async function listPlayerNotes(db: SupabaseClient, playerId: string): Promise<PlayerNote[]> {
  const query = (columns: string) =>
    db.from(TABLE).select(columns).eq("player_id", playerId).order("created_at", { ascending: false });
  let { data, error } = await query(COLUMNS);
  if (isMissingColumnError(error)) ({ data, error } = await query(LEGACY_COLUMNS));

  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`${TABLE} no existe todavía: aplica la migración de anotaciones.`);
      return [];
    }
    throw new Error(`${TABLE}: ${error.message}`);
  }
  return ((data ?? []) as unknown as NoteRow[]).map(mapNote);
}

/** player_id con al menos un registro de cada tipo (filtros «Con anotaciones» / «Con incidencias»). */
export async function listPlayerIdsWithNotes(
  db: SupabaseClient,
): Promise<Record<PlayerNoteKind, string[]>> {
  type IdRow = { player_id: string; kind?: string | null };
  let { data, error } = await db.from(TABLE).select("player_id, kind").returns<IdRow[]>();
  if (isMissingColumnError(error)) {
    ({ data, error } = await db.from(TABLE).select("player_id").returns<IdRow[]>());
  }
  if (error) {
    if (isMissingTableError(error)) return { note: [], incident: [] };
    throw new Error(`${TABLE}: ${error.message}`);
  }
  const byKind: Record<PlayerNoteKind, Set<string>> = { note: new Set(), incident: new Set() };
  for (const row of data ?? []) {
    byKind[isPlayerNoteKind(row.kind) ? row.kind : "note"].add(row.player_id as string);
  }
  return { note: [...byKind.note], incident: [...byKind.incident] };
}

export async function getPlayerNote(db: SupabaseClient, id: string): Promise<PlayerNote | null> {
  let { data, error } = await db.from(TABLE).select(COLUMNS).eq("id", id).maybeSingle();
  if (isMissingColumnError(error)) {
    ({ data, error } = await db.from(TABLE).select(LEGACY_COLUMNS).eq("id", id).maybeSingle());
  }
  if (error) throw writeError(error);
  return data ? mapNote(data as unknown as NoteRow) : null;
}

export async function insertPlayerNote(
  db: SupabaseClient,
  record: {
    player_id: string;
    kind: PlayerNoteKind;
    body: string;
    created_by: string | null;
    created_by_name: string | null;
  },
): Promise<void> {
  const { error } = await db.from(TABLE).insert(record);
  if (error) throw writeError(error);
}

export async function updatePlayerNote(
  db: SupabaseClient,
  id: string,
  patch: { body: string; kind: PlayerNoteKind },
): Promise<void> {
  const { error } = await db
    .from(TABLE)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw writeError(error);
}

export async function deletePlayerNote(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from(TABLE).delete().eq("id", id);
  if (error) throw writeError(error);
}
