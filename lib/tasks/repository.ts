import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isMissingTableError } from "@/lib/payments/repository/exemptions";
import { isTaskStatus, type TaskStatus } from "@/lib/tasks/constants";

/**
 * Tareas internas (`tasks`). Tabla cerrada a `authenticated`: solo service role.
 * Sin la migración aplicada se lee como «sin tareas» y al escribir avisa de qué falta.
 */

const TABLE = "tasks";
const MISSING = "Falta aplicar la migración de tareas (20261209120000_tasks.sql)";
const MISSING_UPDATE =
  "Falta aplicar la migración de tareas con dos estados e imágenes (20261209130000_tasks_two_states_images.sql)";
const COLUMNS =
  "id, title, body, status, player_id, due_on, assigned_to, assigned_to_name, created_by, created_by_name, created_at, updated_at, done_at, image_paths";
/** Sin la migración de imágenes aplicada, las tareas se leen sin capturas en vez de desaparecer. */
const LEGACY_COLUMNS = COLUMNS.replace(", image_paths", "");

/** Una columna que falta (42703) no es una tabla que falta, aunque el mensaje diga «does not exist». */
function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist/i.test(error.message ?? "");
}

export type Task = {
  id: string;
  title: string;
  body: string | null;
  status: TaskStatus;
  playerId: string | null;
  dueOn: string | null;
  assignedTo: string | null;
  assignedToName: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string | null;
  doneAt: string | null;
  /** Paths de las capturas adjuntas en el bucket `task-images`. */
  imagePaths: string[];
};

type TaskRow = {
  id: string;
  title: string;
  body: string | null;
  status: string;
  player_id: string | null;
  due_on: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string | null;
  done_at: string | null;
  image_paths?: string[] | null;
};

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: isTaskStatus(row.status) ? row.status : "todo",
    playerId: row.player_id,
    dueOn: row.due_on,
    assignedTo: row.assigned_to,
    assignedToName: row.assigned_to_name,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    doneAt: row.done_at,
    imagePaths: row.image_paths ?? [],
  };
}

function writeError(error: { code?: string; message?: string }): Error {
  if (isMissingColumnError(error)) return new Error(MISSING_UPDATE);
  return new Error(isMissingTableError(error) ? MISSING : `${TABLE}: ${error.message}`);
}

/**
 * Tareas por hacer y las hechas más recientes. Las abiertas van por fecha
 * límite (sin fecha al final) y luego por antigüedad.
 */
export async function listTasks(
  db: SupabaseClient,
  { doneLimit = 30 }: { doneLimit?: number } = {},
): Promise<Task[]> {
  // «No hechas» (y no «todo»): mientras no se aplique la migración, un «Haciendo» antiguo sigue saliendo.
  const query = (columns: string) =>
    Promise.all([
      db
        .from(TABLE)
        .select(columns)
        .neq("status", "done")
        .order("due_on", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true }),
      db
        .from(TABLE)
        .select(columns)
        .eq("status", "done")
        .order("done_at", { ascending: false, nullsFirst: false })
        .limit(doneLimit),
    ]);

  let [open, done] = await query(COLUMNS);
  if (isMissingColumnError(open.error ?? done.error)) {
    console.warn(`${TABLE}: falta aplicar 20261209130000_tasks_two_states_images.sql (se leen sin imágenes).`);
    [open, done] = await query(LEGACY_COLUMNS);
  }

  const error = open.error ?? done.error;
  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`${TABLE} no existe todavía: aplica la migración de tareas.`);
      return [];
    }
    throw new Error(`${TABLE}: ${error.message}`);
  }
  return [...(open.data ?? []), ...(done.data ?? [])].map((row) => mapTask(row as unknown as TaskRow));
}

export async function getTask(db: SupabaseClient, id: string): Promise<Task | null> {
  let { data, error } = await db.from(TABLE).select(COLUMNS).eq("id", id).maybeSingle();
  if (isMissingColumnError(error)) {
    ({ data, error } = await db.from(TABLE).select(LEGACY_COLUMNS).eq("id", id).maybeSingle());
  }
  if (error) throw writeError(error);
  return data ? mapTask(data as unknown as TaskRow) : null;
}

export type TaskInsert = {
  title: string;
  body: string | null;
  player_id: string | null;
  due_on: string | null;
  image_paths: string[];
  assigned_to: string | null;
  assigned_to_name: string | null;
  created_by: string | null;
  created_by_name: string | null;
};

export async function insertTask(db: SupabaseClient, record: TaskInsert): Promise<void> {
  const { error } = await db.from(TABLE).insert(record);
  if (error) throw writeError(error);
}

export type TaskPatch = Partial<
  Pick<
    TaskInsert,
    "title" | "body" | "player_id" | "due_on" | "image_paths" | "assigned_to" | "assigned_to_name"
  >
>;

export async function updateTask(db: SupabaseClient, id: string, patch: TaskPatch): Promise<void> {
  const { error } = await db
    .from(TABLE)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw writeError(error);
}

/** Cambia de estado y guarda cuándo se cerró. */
export async function setTaskStatus(
  db: SupabaseClient,
  task: Pick<Task, "id">,
  status: TaskStatus,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await db
    .from(TABLE)
    .update({ status, updated_at: now, done_at: status === "done" ? now : null })
    .eq("id", task.id);
  if (error) throw writeError(error);
}

export async function deleteTask(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from(TABLE).delete().eq("id", id);
  if (error) throw writeError(error);
}
