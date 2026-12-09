/** Imágenes adjuntas a las tareas (capturas pegadas). Seguro en cliente y servidor. */

export const TASK_IMAGES_BUCKET = "task-images";

/** Máximo de imágenes por tarea. */
export const TASK_IMAGES_MAX = 6;

export const TASK_IMAGE_EXTENSIONS = ["webp", "jpg"] as const;
export type TaskImageExtension = (typeof TASK_IMAGE_EXTENSIONS)[number];

export function isTaskImageExtension(value: unknown): value is TaskImageExtension {
  return typeof value === "string" && (TASK_IMAGE_EXTENSIONS as readonly string[]).includes(value);
}

const PATH_RE = /^tasks\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/i;

/** Path de Storage válido: `tasks/<uuid>.webp|jpg`. */
export function isTaskImagePath(value: unknown): value is string {
  return typeof value === "string" && PATH_RE.test(value);
}

/** Lado (px) de la miniatura; se pinta a 36–80 px (nitidez en pantallas 2x). */
export const TASK_IMAGE_THUMB_SIDE = 160;

export function taskImageRoute(path: string, opts?: { thumb?: boolean }): string {
  const base = `/admin/tareas/imagen?path=${encodeURIComponent(path)}`;
  return opts?.thumb ? `${base}&thumb=1` : base;
}
