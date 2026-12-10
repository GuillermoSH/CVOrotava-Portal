"use server";

import { invalidatePlayerNotes } from "@/lib/cache/invalidate";
import { isPlayerNoteKind } from "@/lib/roster/constants";
import { cleanNoteBody as cleanBody, requireNotesAccess } from "@/lib/roster/notes-access";
import {
  deletePlayerNote,
  getPlayerNote,
  insertPlayerNote,
  updatePlayerNote,
} from "@/lib/roster/repository/notes";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type PlayerNoteResult = { ok: true } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(e: unknown, fallback: string): PlayerNoteResult {
  return { ok: false, error: e instanceof Error ? e.message : fallback };
}

export async function addPlayerNoteAction(input: {
  playerId: unknown;
  kind: unknown;
  body: unknown;
}): Promise<PlayerNoteResult> {
  try {
    const me = await requireNotesAccess();
    const playerId = typeof input.playerId === "string" ? input.playerId : "";
    if (!UUID_RE.test(playerId)) return { ok: false, error: "Jugador no válido" };
    if (!isPlayerNoteKind(input.kind)) return { ok: false, error: "Tipo de registro no válido" };
    const cleaned = cleanBody(input.body);
    if ("error" in cleaned) return { ok: false, error: cleaned.error };

    await insertPlayerNote(createServiceRoleClient(), {
      player_id: playerId,
      kind: input.kind,
      body: cleaned.body,
      created_by: me.userId,
      created_by_name: me.name,
    });
    invalidatePlayerNotes(playerId);
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo guardar la anotación");
  }
}

/** Editar: solo quien la escribió. Borrar: quien la escribió o un admin. */
async function loadOwnedNote(noteId: unknown, { allowAdmin }: { allowAdmin: boolean }) {
  const me = await requireNotesAccess();
  const id = typeof noteId === "string" ? noteId : "";
  if (!UUID_RE.test(id)) throw new Error("Anotación no válida");
  const db = createServiceRoleClient();
  const note = await getPlayerNote(db, id);
  if (!note) throw new Error("La anotación ya no existe");
  const isAuthor = note.createdBy !== null && note.createdBy === me.userId;
  if (!isAuthor && !(allowAdmin && me.role === "admin")) {
    throw new Error("Solo quien la escribió puede cambiarla");
  }
  return { db, note };
}

export async function updatePlayerNoteAction(input: {
  noteId: unknown;
  kind: unknown;
  body: unknown;
}): Promise<PlayerNoteResult> {
  try {
    if (!isPlayerNoteKind(input.kind)) return { ok: false, error: "Tipo de registro no válido" };
    const kind = input.kind;
    const cleaned = cleanBody(input.body);
    if ("error" in cleaned) return { ok: false, error: cleaned.error };
    const { db, note } = await loadOwnedNote(input.noteId, { allowAdmin: false });
    await updatePlayerNote(db, note.id, { body: cleaned.body, kind });
    invalidatePlayerNotes(note.playerId);
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo guardar la anotación");
  }
}

export async function deletePlayerNoteAction(input: { noteId: unknown }): Promise<PlayerNoteResult> {
  try {
    const { db, note } = await loadOwnedNote(input.noteId, { allowAdmin: true });
    await deletePlayerNote(db, note.id);
    invalidatePlayerNotes(note.playerId);
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo borrar la anotación");
  }
}
