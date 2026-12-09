/** Compresión de capturas adjuntas a una tarea, en el navegador (WebP, o JPEG si no hay WebP). */

import type { TaskImageExtension } from "@/lib/tasks/images";

const MAX_SIDE = 1600;
const MAX_BYTES = 450 * 1024;
const QUALITIES = [0.82, 0.7, 0.58, 0.45] as const;
const TYPES: ReadonlyArray<{ type: string; ext: TaskImageExtension }> = [
  { type: "image/webp", ext: "webp" },
  { type: "image/jpeg", ext: "jpg" },
];

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

/** Reduce a 1600 px de lado mayor y la codifica por debajo de ~450 KB cuando se puede. */
export async function compressTaskImage(file: Blob): Promise<{ blob: Blob; ext: TaskImageExtension }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("No se pudo leer la imagen");
  });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo preparar la imagen");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const { type, ext } of TYPES) {
      for (const quality of QUALITIES) {
        const blob = await canvasToBlob(canvas, type, quality);
        // Safari no codifica WebP y devuelve PNG: ese tipo no vale, se pasa a JPEG.
        if (!blob || blob.type !== type || blob.size === 0) break;
        if (blob.size <= MAX_BYTES || quality === QUALITIES[QUALITIES.length - 1]) {
          return { blob, ext };
        }
      }
    }
    throw new Error("No se pudo comprimir la imagen");
  } finally {
    bitmap.close();
  }
}
