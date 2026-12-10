import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isPlayerNoteKind, type PlayerNoteKind } from "@/lib/roster/constants";
import type { PlayerNote } from "@/lib/roster/repository/notes";

/** Anotaciones de entrenadores (`coach_notes`, solo service role). Misma forma que las de jugador. */

const COLUMNS = "id, coach_id, kind, body, created_by, created_by_name, created_at, updated_at";

type Row = {
  id: string;
  coach_id: string;
  kind: string;
  body: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string | null;
};

/** `playerId` lleva el id del entrenador: así se reutilizan el panel y el aviso de la ficha. */
function mapNote(row: Row): PlayerNote {
  return {
    id: row.id,
    playerId: row.coach_id,
    kind: isPlayerNoteKind(row.kind) ? row.kind : "note",
    body: row.body,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function table() {
  return createServiceRoleClient().from("coach_notes");
}

function check(error: { message: string } | null) {
  if (error) throw new Error(`coach_notes: ${error.message}`);
}

export async function listCoachNotes(coachId: string): Promise<PlayerNote[]> {
  const { data, error } = await table()
    .select(COLUMNS)
    .eq("coach_id", coachId)
    .order("created_at", { ascending: false });
  check(error);
  return ((data ?? []) as Row[]).map(mapNote);
}

export async function getCoachNote(id: string): Promise<PlayerNote | null> {
  const { data, error } = await table().select(COLUMNS).eq("id", id).maybeSingle();
  check(error);
  return data ? mapNote(data as Row) : null;
}

export async function insertCoachNote(record: {
  coach_id: string;
  kind: PlayerNoteKind;
  body: string;
  created_by: string | null;
  created_by_name: string | null;
}): Promise<void> {
  check((await table().insert(record)).error);
}

export async function updateCoachNote(
  id: string,
  patch: { body: string; kind: PlayerNoteKind },
): Promise<void> {
  const { error } = await table()
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  check(error);
}

export async function deleteCoachNote(id: string): Promise<void> {
  check((await table().delete().eq("id", id)).error);
}
