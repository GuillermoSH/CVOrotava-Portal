"use server";

import { requireStaffActor, type StaffActor } from "@/lib/auth/staff-actor";
import { invalidateSignups } from "@/lib/cache/invalidate";
import { isSignupStatus, SIGNUP_NOTE_MAX_LENGTH } from "@/lib/signup/constants";
import {
  addSignupNote,
  setSignupAssignee,
  setSignupFollowUp,
  setSignupStatus,
} from "@/lib/signup/repository";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isDateKey } from "@/lib/tasks/constants";

export type SignupActionResult = { ok: true } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Comprueba permiso e id, ejecuta y refresca la página. */
async function change(
  id: unknown,
  fallback: string,
  run: (id: string, actor: StaffActor) => Promise<void>,
): Promise<SignupActionResult> {
  try {
    const actor = await requireStaffActor("No tienes permiso para las solicitudes");
    if (typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "Solicitud no válida" };
    await run(id, actor);
    invalidateSignups();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : fallback };
  }
}

export async function setSignupStatusAction(input: { id: unknown; status: unknown }): Promise<SignupActionResult> {
  const { status } = input;
  if (!isSignupStatus(status)) return { ok: false, error: "Estado no válido" };
  return change(input.id, "No se pudo cambiar el estado", (id, actor) =>
    setSignupStatus(createServiceRoleClient(), id, status, actor),
  );
}

export async function addSignupNoteAction(input: { id: unknown; body: unknown }): Promise<SignupActionResult> {
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (!body || body.length > SIGNUP_NOTE_MAX_LENGTH) return { ok: false, error: "Nota no válida" };
  return change(input.id, "No se pudo guardar la nota", (id, actor) =>
    addSignupNote(createServiceRoleClient(), id, body, actor),
  );
}

/** Fecha del próximo contacto; vacía la quita. */
export async function setSignupFollowUpAction(input: { id: unknown; date: unknown }): Promise<SignupActionResult> {
  const date = input.date === "" ? null : input.date;
  if (date !== null && !(typeof date === "string" && isDateKey(date))) {
    return { ok: false, error: "Fecha no válida" };
  }
  return change(input.id, "No se pudo guardar la fecha", (id) =>
    setSignupFollowUp(createServiceRoleClient(), id, date),
  );
}

/** «Me encargo» o soltarla. */
export async function claimSignupAction(input: { id: unknown; mine: unknown }): Promise<SignupActionResult> {
  return change(input.id, "No se pudo guardar", (id, actor) =>
    setSignupAssignee(createServiceRoleClient(), id, input.mine === true ? actor : null),
  );
}
