"use server";

import { requirePortalRole } from "@/lib/auth/portal-access";
import { invalidateTasks } from "@/lib/cache/invalidate";
import { getRosterDb } from "@/lib/roster/repository/client";
import {
  isDateKey,
  isTaskAssign,
  isTaskStatus,
  TASK_BODY_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type TaskAssign,
} from "@/lib/tasks/constants";
import {
  isTaskImageExtension,
  isTaskImagePath,
  TASK_IMAGES_BUCKET,
  TASK_IMAGES_MAX,
} from "@/lib/tasks/images";
import {
  deleteTask,
  getTask,
  insertTask,
  setTaskStatus,
  updateTask,
} from "@/lib/tasks/repository";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type TaskActionResult = { ok: true } | { ok: false; error: string };

export type TaskImageUploadResult =
  | { ok: true; signedUrl: string; token: string; path: string }
  | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Solo admin y manager: las tareas son internas de dirección. */
async function requireTasksAccess(): Promise<{
  role: "admin" | "manager";
  userId: string | null;
  name: string | null;
}> {
  const role = await requirePortalRole();
  if (role !== "admin" && role !== "manager") {
    throw new Error("No tienes permiso para las tareas");
  }
  const { data } = await (await getRosterDb()).auth.getUser();
  const user = data.user;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const fromMeta = [meta.full_name, meta.name].find(
    (v): v is string => typeof v === "string" && v.trim() !== "",
  );
  return { role, userId: user?.id ?? null, name: fromMeta?.trim() ?? user?.email ?? null };
}

function failure(e: unknown, fallback: string): TaskActionResult {
  return { ok: false, error: e instanceof Error ? e.message : fallback };
}

/** Borra objetos de Storage; un fallo aquí no debe romper la acción (quedaría un archivo suelto). */
async function removeStoredImages(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await createServiceRoleClient().storage.from(TASK_IMAGES_BUCKET).remove(paths);
  } catch (e) {
    console.warn("No se pudieron borrar imágenes de tareas:", e);
  }
}

type TaskFormInput = {
  title: unknown;
  body: unknown;
  playerId: unknown;
  dueOn: unknown;
  assign: unknown;
  imagePaths: unknown;
};

type CleanTask = {
  title: string;
  body: string | null;
  player_id: string | null;
  due_on: string | null;
  image_paths: string[];
  assign: TaskAssign;
};

/** Valida y limpia los campos de una tarea; el error es el texto para el usuario. */
function cleanTaskInput(input: TaskFormInput): CleanTask | { error: string } {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) return { error: "Escribe qué hay que hacer" };
  if (title.length > TASK_TITLE_MAX_LENGTH) {
    return { error: `El título admite ${TASK_TITLE_MAX_LENGTH} caracteres como máximo` };
  }

  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (body.length > TASK_BODY_MAX_LENGTH) {
    return { error: `Los detalles admiten ${TASK_BODY_MAX_LENGTH} caracteres como máximo` };
  }

  const playerId = typeof input.playerId === "string" && input.playerId !== "" ? input.playerId : null;
  if (playerId && !UUID_RE.test(playerId)) return { error: "Jugador no válido" };

  const dueOn = typeof input.dueOn === "string" && input.dueOn !== "" ? input.dueOn : null;
  if (dueOn && !isDateKey(dueOn)) return { error: "Fecha límite no válida" };

  const rawImages = Array.isArray(input.imagePaths) ? input.imagePaths : [];
  if (!rawImages.every(isTaskImagePath)) return { error: "Imagen no válida" };
  const imagePaths = [...new Set(rawImages as string[])];
  if (imagePaths.length > TASK_IMAGES_MAX) {
    return { error: `Una tarea admite ${TASK_IMAGES_MAX} imágenes como máximo` };
  }

  return {
    title,
    body: body || null,
    player_id: playerId,
    due_on: dueOn,
    image_paths: imagePaths,
    assign: isTaskAssign(input.assign) ? input.assign : "none",
  };
}

/** URL firmada para que el navegador suba una captura ya comprimida (`tasks/<uuid>.webp|jpg`). */
export async function createTaskImageUploadUrlAction(input: {
  ext: unknown;
}): Promise<TaskImageUploadResult> {
  try {
    await requireTasksAccess();
    if (!isTaskImageExtension(input.ext)) return { ok: false, error: "Formato de imagen no válido" };

    const path = `tasks/${crypto.randomUUID()}.${input.ext}`;
    const { data, error } = await createServiceRoleClient()
      .storage.from(TASK_IMAGES_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !data) {
      return { ok: false, error: error?.message ?? "No se pudo preparar la subida" };
    }
    return { ok: true, signedUrl: data.signedUrl, token: data.token, path: data.path };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function createTaskAction(input: TaskFormInput): Promise<TaskActionResult> {
  try {
    const me = await requireTasksAccess();
    const cleaned = cleanTaskInput(input);
    if ("error" in cleaned) return { ok: false, error: cleaned.error };

    const assign = cleaned.assign === "me";
    await insertTask(createServiceRoleClient(), {
      title: cleaned.title,
      body: cleaned.body,
      player_id: cleaned.player_id,
      due_on: cleaned.due_on,
      image_paths: cleaned.image_paths,
      assigned_to: assign ? me.userId : null,
      assigned_to_name: assign ? me.name : null,
      created_by: me.userId,
      created_by_name: me.name,
    });
    invalidateTasks();
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo crear la tarea");
  }
}

/** Editar: cualquiera de dirección (admin o manager), las tareas son compartidas. */
export async function updateTaskAction(
  input: TaskFormInput & { taskId: unknown },
): Promise<TaskActionResult> {
  try {
    const me = await requireTasksAccess();
    const id = typeof input.taskId === "string" ? input.taskId : "";
    if (!UUID_RE.test(id)) return { ok: false, error: "Tarea no válida" };
    const cleaned = cleanTaskInput(input);
    if ("error" in cleaned) return { ok: false, error: cleaned.error };

    const db = createServiceRoleClient();
    const task = await getTask(db, id);
    if (!task) return { ok: false, error: "La tarea ya no existe" };

    await updateTask(db, id, {
      title: cleaned.title,
      body: cleaned.body,
      player_id: cleaned.player_id,
      due_on: cleaned.due_on,
      image_paths: cleaned.image_paths,
      // `keep` deja a la persona asignada como estaba.
      ...(cleaned.assign === "me"
        ? { assigned_to: me.userId, assigned_to_name: me.name }
        : cleaned.assign === "none"
          ? { assigned_to: null, assigned_to_name: null }
          : {}),
    });
    // Las capturas que ya no están en la tarea se borran de Storage.
    await removeStoredImages(task.imagePaths.filter((p) => !cleaned.image_paths.includes(p)));
    invalidateTasks();
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo guardar la tarea");
  }
}

/** Marca como hecha o reabre. */
export async function setTaskStatusAction(input: {
  taskId: unknown;
  status: unknown;
}): Promise<TaskActionResult> {
  try {
    await requireTasksAccess();
    const id = typeof input.taskId === "string" ? input.taskId : "";
    if (!UUID_RE.test(id)) return { ok: false, error: "Tarea no válida" };
    if (!isTaskStatus(input.status)) return { ok: false, error: "Estado no válido" };

    const db = createServiceRoleClient();
    const task = await getTask(db, id);
    if (!task) return { ok: false, error: "La tarea ya no existe" };
    if (task.status !== input.status) await setTaskStatus(db, task, input.status);
    invalidateTasks();
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo cambiar el estado");
  }
}

/** Borrar: quien creó la tarea o un admin. También borra sus capturas. */
export async function deleteTaskAction(input: { taskId: unknown }): Promise<TaskActionResult> {
  try {
    const me = await requireTasksAccess();
    const id = typeof input.taskId === "string" ? input.taskId : "";
    if (!UUID_RE.test(id)) return { ok: false, error: "Tarea no válida" };

    const db = createServiceRoleClient();
    const task = await getTask(db, id);
    if (!task) return { ok: true };
    const isAuthor = task.createdBy !== null && task.createdBy === me.userId;
    if (!isAuthor && me.role !== "admin") {
      return { ok: false, error: "Solo quien la creó o un admin puede borrarla" };
    }
    await deleteTask(db, id);
    await removeStoredImages(task.imagePaths);
    invalidateTasks();
    return { ok: true };
  } catch (e) {
    return failure(e, "No se pudo borrar la tarea");
  }
}
