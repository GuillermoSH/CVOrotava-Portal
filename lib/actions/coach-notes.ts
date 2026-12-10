"use server";

import { revalidatePath } from "next/cache";

import {
  deleteCoachNote,
  getCoachNote,
  insertCoachNote,
  updateCoachNote,
} from "@/lib/coaches/notes";
import { appRoutes } from "@/lib/constants";
import { isPlayerNoteKind } from "@/lib/roster/constants";
import { cleanNoteBody, requireNotesAccess } from "@/lib/roster/notes-access";

export type CoachNoteResult = { ok: true } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(e: unknown, fallback: string): CoachNoteResult {
  return { ok: false, error: e instanceof Error ? e.message : fallback };
}

function invalidate(coachId: string) {
  revalidatePath(appRoutes.coaches.detail(coachId));
}

export async function addCoachNoteAction(input: {
  coachId: unknown;
  kind: unknown;
  body: unknown;
}): Promise<CoachNoteResult> {
  try {
    const me = await requireNotesAccess();
    const coachId = typeof input.coachId === "string" ? input.coachId : "";
    if (!UUID_RE.test(coachId)) return { ok: false, error: "Entrenador no válido" };
    if (!isPlayerNoteKind(input.kind)) return { ok: false, error: "Tipo de registro no válido" };
    const cleaned = cleanNoteBody(input.body);
    if ("error" in cleaned) return { ok: false, error: cleaned.error };

    await insertCoachNote({
      coach_id: coachId,
      kind: input.kind,
      body: cleaned.body,
      created_by: me.userId,
      created_by_name: me.name,
    });
    invalidate(coachId);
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
  const note = await getCoachNote(id);
  if (!note) throw new Error("La anotación ya no existe");
  const isAuthor = note.createdBy !== null && note.createdBy === me.userId;
  if (!isAuthor && !(allowAdmin && me.role === "admin")) {
    throw new Error("Solo quien la escribió puede cambiarla");
  }
  return note;
}

export async function updateCoachNoteAction(input: {
  noteId: unknown;
  kind: unknown;
  body: unknown;
}): Promise<CoachNoteResult> {
  try {
    if (!isPlayerNoteKind(input.kind)) return { ok: false, error: "Tipo de registro no válido" };
    const kind = input.kind;
    const cleaned = cleanNoteBody(input.body);
    if ("error" in cleaned) return { ok: false, error: cleaned.error };
    const note = await loadOwnedNote(input.noteId, { allowAdmin: false });
    await updateCoachNote(note.id, { body: cleaned.body, kind });
    invalidate(note.playerId);
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo guardar la anotación");
  }
}

export async function deleteCoachNoteAction(input: { noteId: unknown }): Promise<CoachNoteResult> {
  try {
    const note = await loadOwnedNote(input.noteId, { allowAdmin: true });
    await deleteCoachNote(note.id);
    invalidate(note.playerId);
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo borrar la anotación");
  }
}
