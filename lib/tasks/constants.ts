/** Tareas internas de dirección: sin backlog ni estados intermedios, Por hacer → Hecha. */

export const TASK_STATUSES = ["todo", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Por hacer",
  done: "Hecha",
};

/** Quién lleva la tarea al guardar: nadie, quien guarda, o seguir con la persona ya asignada. */
export type TaskAssign = "none" | "me" | "keep";

export function isTaskAssign(value: unknown): value is TaskAssign {
  return value === "none" || value === "me" || value === "keep";
}

export const TASK_TITLE_MAX_LENGTH = 160;
export const TASK_BODY_MAX_LENGTH = 2000;

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (TASK_STATUSES as readonly string[]).includes(value);
}

/** YYYY-MM-DD válido (fecha límite). */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
