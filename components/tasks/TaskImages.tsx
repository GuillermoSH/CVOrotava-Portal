"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/club/Button";
import { createTaskImageUploadUrlAction } from "@/lib/actions/tasks";
import { compressTaskImage } from "@/lib/tasks/compress-image";
import { TASK_IMAGES_BUCKET, TASK_IMAGES_MAX, taskImageRoute } from "@/lib/tasks/images";
import { createClient } from "@/lib/supabase/client";
import { appToast } from "@/lib/toast";

/** Imágenes del portapapeles (capturas) o del selector de archivos. */
export function imageFilesFrom(list: FileList | DataTransferItemList | null | undefined): File[] {
  if (!list) return [];
  const files: File[] = [];
  for (const item of Array.from(list as ArrayLike<File | DataTransferItem>)) {
    const file = item instanceof File ? item : item.kind === "file" ? item.getAsFile() : null;
    if (file && file.type.startsWith("image/")) files.push(file);
  }
  return files;
}

/**
 * Sube imágenes (comprimidas) a Storage con URL firmada y las añade a `paths`.
 * `addFiles` se usa tanto desde el pegado (Ctrl+V) como desde el botón de archivos.
 */
export function useTaskImageUpload(paths: string[], setPaths: (next: string[]) => void) {
  const [uploading, setUploading] = useState(0);

  async function uploadOne(file: File): Promise<string | null> {
    try {
      const { blob, ext } = await compressTaskImage(file);
      const upload = await createTaskImageUploadUrlAction({ ext });
      if (!upload.ok) {
        appToast.error("No se pudo subir la imagen", upload.error);
        return null;
      }
      const { error } = await createClient()
        .storage.from(TASK_IMAGES_BUCKET)
        .uploadToSignedUrl(upload.path, upload.token, blob, { contentType: blob.type });
      if (error) {
        appToast.error("No se pudo subir la imagen", error.message);
        return null;
      }
      return upload.path;
    } catch (e) {
      appToast.error("No se pudo subir la imagen", e instanceof Error ? e.message : undefined);
      return null;
    }
  }

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    const room = TASK_IMAGES_MAX - paths.length;
    if (room <= 0) {
      appToast.warning("Máximo de imágenes", `Una tarea admite ${TASK_IMAGES_MAX} imágenes.`);
      return;
    }
    const batch = files.slice(0, room);
    if (batch.length < files.length) {
      appToast.warning("Máximo de imágenes", `Solo caben ${TASK_IMAGES_MAX} por tarea.`);
    }
    setUploading((n) => n + batch.length);
    const added = (await Promise.all(batch.map(uploadOne))).filter((p): p is string => p !== null);
    setUploading((n) => n - batch.length);
    if (added.length > 0) setPaths([...paths, ...added]);
  }

  return { uploading, addFiles };
}

/** Miniaturas de las imágenes de la tarea, con botón para quitar y para añadir más. */
export function TaskImageField({
  paths,
  onRemove,
  onAddFiles,
  onPreview,
  uploading,
  disabled,
}: {
  paths: string[];
  /** Abre la vista previa de la imagen en esa posición (en la misma pantalla). */
  onPreview: (index: number) => void;
  onRemove: (path: string) => void;
  onAddFiles: (files: File[]) => void;
  uploading: number;
  disabled?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-foreground">Imágenes</span>
      {paths.length > 0 || uploading > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {paths.map((path, index) => (
            <li key={path} className="relative">
              <button
                type="button"
                aria-label={`Ver imagen ${index + 1} de ${paths.length}`}
                onClick={() => onPreview(index)}
                className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida por nuestra ruta privada */}
                <img
                  src={taskImageRoute(path, { thumb: true })}
                  alt=""
                  className="size-20 rounded-lg border border-[var(--club-border)] object-cover"
                />
              </button>
              <button
                type="button"
                aria-label="Quitar imagen"
                disabled={disabled}
                onClick={() => onRemove(path)}
                className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full border border-[var(--club-border)] bg-[var(--club-surface)] text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <li
              key={`up-${i}`}
              className="flex size-20 items-center justify-center rounded-lg border border-dashed border-[var(--club-border)] text-muted-foreground"
              aria-label="Subiendo imagen"
            >
              <Loader2 className="size-5 animate-spin" aria-hidden />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            onAddFiles(imageFilesFrom(e.target.files));
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || paths.length + uploading >= TASK_IMAGES_MAX}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus className="size-3.5" aria-hidden /> Añadir imagen
        </Button>
        <span className="text-xs text-muted-foreground">o pega una captura con Ctrl+V</span>
      </div>
    </div>
  );
}
