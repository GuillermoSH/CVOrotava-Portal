"use client";

import { Camera, Download, ImagePlus, Loader2, Trash2, UserRound, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/club/Button";
import { loadImageElement } from "@/lib/roster/compress-player-photo";
import { createClient } from "@/lib/supabase/client";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const PlayerPhotoCropSheet = dynamic(
  () => import("@/components/roster/PlayerPhotoCropSheet").then((m) => m.PlayerPhotoCropSheet),
  { ssr: false, loading: () => null },
);

type Result = { ok: true; photo_taken?: boolean } | { ok: false; error: string };

/** De dónde salen y dónde se guardan las fotos (jugadores, entrenadores). */
export type PhotoSource = {
  bucket: string;
  route: (id: string, opts?: { inline?: boolean; thumb?: boolean }) => string;
  createUploadUrl: (
    id: string,
  ) => Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }>;
  confirm: (id: string) => Promise<Result>;
  remove: (id: string) => Promise<Result>;
};

/** Sube la foto ya recortada de una ficha que existe. */
export async function uploadPhoto(source: PhotoSource, id: string, blob: Blob): Promise<Result> {
  const upload = await source.createUploadUrl(id);
  if (!upload.ok) return upload;

  const { error } = await createClient()
    .storage.from(source.bucket)
    .uploadToSignedUrl(upload.path, upload.token, blob, {
      contentType: blob.type || "image/webp",
      upsert: true,
    });
  if (error) return { ok: false, error: error.message || "No se pudo subir la foto" };

  return source.confirm(id);
}

export type PhotoSectionProps = {
  /** Sin id (alta) la foto se guarda en pantalla y se entrega en `onStage`. */
  subjectId?: string;
  source: PhotoSource;
  hasPhoto: boolean;
  name?: string;
  /** Tras confirmar subida: el checklist «Foto hecha» puede haberse marcado solo. */
  onPhotoConfirmed?: (photoTaken: boolean) => void;
  onPhotoRemoved?: () => void;
  onStage?: (blob: Blob | null) => void;
  /** Foto ya preparada durante el alta (p. ej. traída de otra ficha). */
  initialBlob?: Blob | null;
};

export function PhotoSection({
  subjectId,
  source,
  hasPhoto: initialHasPhoto,
  name,
  onPhotoConfirmed,
  onPhotoRemoved,
  onStage,
  initialBlob,
}: PhotoSectionProps) {
  const router = useRouter();
  const previewTitleId = useId();
  const [pending, startTransition] = useTransition();
  const [hasPhoto, setHasPhoto] = useState(initialHasPhoto);
  const [uploading, setUploading] = useState(false);
  const [openingCrop, setOpeningCrop] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [cacheKey, setCacheKey] = useState(0);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropImage, setCropImage] = useState<HTMLImageElement | null>(null);
  const cropObjectUrlRef = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [stagedUrl, setStagedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (subjectId || !initialBlob) return;
    setStagedUrl(URL.createObjectURL(initialBlob));
    setHasPhoto(true);
  }, [subjectId, initialBlob]);

  useEffect(() => {
    return () => {
      if (stagedUrl) URL.revokeObjectURL(stagedUrl);
    };
  }, [stagedUrl]);

  useEffect(() => {
    setHasPhoto(initialHasPhoto);
  }, [initialHasPhoto]);

  function revokeCropObjectUrl() {
    if (cropObjectUrlRef.current) {
      URL.revokeObjectURL(cropObjectUrlRef.current);
      cropObjectUrlRef.current = null;
    }
  }

  useEffect(() => {
    return () => revokeCropObjectUrl();
  }, []);

  useEffect(() => {
    if (!viewerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setViewerOpen(false);
        setViewerLoading(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [viewerOpen]);

  const previewSrc = !subjectId
    ? stagedUrl
    : hasPhoto
      ? `${source.route(subjectId, { inline: true })}&v=${cacheKey}`
      : null;

  // Si la imagen ya terminó (cargó o falló) antes de hidratar, su onLoad/onError se perdió:
  // `complete` evita dejar el loader puesto para siempre.
  const previewImgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setPreviewLoading(Boolean(previewSrc) && !previewImgRef.current?.complete);
  }, [previewSrc]);

  // Mientras llega la foto grande se pinta la miniatura del listado (suele estar ya en la caché
  // del navegador): la foto aparece al instante y gana nitidez al cargar. Tras subir una foto
  // nueva (cacheKey > 0) la miniatura cacheada sería la antigua: ahí se queda el loader.
  const [thumbFailed, setThumbFailed] = useState(false);
  const thumbSrc =
    subjectId && hasPhoto && cacheKey === 0 && !thumbFailed
      ? source.route(subjectId, { thumb: true })
      : null;
  const showThumb = Boolean(thumbSrc) && previewLoading;

  const busy = pending || uploading || openingCrop;
  const showLoader = busy || (Boolean(previewSrc) && previewLoading && !thumbSrc);
  const statusLabel = uploading
    ? "Guardando foto…"
    : openingCrop
      ? "Preparando recorte…"
      : pending
        ? "Actualizando…"
        : previewLoading
          ? "Cargando foto…"
          : undefined;

  async function openCropForFile(file: File | undefined) {
    if (!file) return;
    setOpeningCrop(true);
    try {
      const loaded = await loadImageElement(file);
      revokeCropObjectUrl();
      cropObjectUrlRef.current = loaded.objectUrl;
      setCropImage(loaded.image);
      setCropOpen(true);
    } catch (e) {
      appToast.error(e instanceof Error ? e.message : "No se pudo leer la imagen");
    } finally {
      setOpeningCrop(false);
      if (fileRef.current) fileRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  }

  function closeCrop() {
    if (uploading) return;
    setCropOpen(false);
    setCropImage(null);
    revokeCropObjectUrl();
  }

  async function uploadCroppedBlob(blob: Blob) {
    setCropOpen(false);
    setCropImage(null);
    revokeCropObjectUrl();
    if (!subjectId) {
      setStagedUrl(URL.createObjectURL(blob));
      setHasPhoto(true);
      onStage?.(blob);
      return;
    }
    setUploading(true);
    try {
      const saved = await uploadPhoto(source, subjectId, blob);
      if (!saved.ok) {
        appToast.error(saved.error);
        return;
      }

      setHasPhoto(true);
      setCacheKey((k) => k + 1);
      onPhotoConfirmed?.(saved.photo_taken ?? true);
      appToast.success("Foto guardada");
      router.refresh();
    } catch (e) {
      appToast.error(e instanceof Error ? e.message : "No se pudo guardar la foto");
    } finally {
      setUploading(false);
    }
  }

  function openViewer() {
    if (busy || !previewSrc) return;
    setViewerLoading(true);
    setViewerOpen(true);
  }

  function closeViewer() {
    setViewerOpen(false);
    setViewerLoading(false);
  }

  function handleRemove() {
    if (!subjectId) {
      setStagedUrl(null);
      setHasPhoto(false);
      closeViewer();
      onStage?.(null);
      return;
    }
    startTransition(async () => {
      const result = await source.remove(subjectId);
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      setHasPhoto(false);
      setCacheKey((k) => k + 1);
      setPreviewLoading(false);
      closeViewer();
      onPhotoRemoved?.();
      appToast.success("Foto eliminada");
      router.refresh();
    });
  }

  const viewer =
    viewerOpen && previewSrc && typeof document !== "undefined"
      ? createPortal(
          <div className="club-confirm-root z-[80]">
            <button
              type="button"
              className="club-confirm-backdrop"
              aria-label="Cerrar preview"
              onClick={closeViewer}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={previewTitleId}
              className="relative z-10 flex max-h-[min(92dvh,40rem)] w-[min(100%-1.5rem,24rem)] flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2
                  id={previewTitleId}
                  className="min-w-0 truncate text-base font-semibold text-[var(--club-drawer-bg)] drop-shadow"
                >
                  {name?.trim() || "Foto de ficha"}
                </h2>
                <button
                  type="button"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--club-drawer-bg)] text-foreground shadow"
                  onClick={closeViewer}
                  aria-label="Cerrar"
                >
                  <X className="size-5" strokeWidth={2} />
                </button>
              </div>
              <div
                className="relative aspect-square overflow-hidden rounded-2xl border border-[var(--club-border)] bg-[var(--club-drawer-bg)] shadow-[var(--club-shadow-card)]"
                aria-busy={viewerLoading || undefined}
              >
                {viewerLoading ? (
                  <div
                    className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[var(--club-drawer-bg)]"
                    role="status"
                    aria-live="polite"
                  >
                    <Loader2
                      className="size-8 animate-spin text-foreground"
                      strokeWidth={2}
                      aria-hidden
                    />
                    <span className="text-xs font-medium text-muted-foreground">Cargando foto…</span>
                  </div>
                ) : null}
                {/* eslint-disable-next-line @next/next/no-img-element -- auth route */}
                <img
                  src={previewSrc}
                  alt={name ? `Foto de ${name}` : "Foto de ficha"}
                  className={cn(
                    "aspect-square w-full object-cover transition-opacity duration-300",
                    viewerLoading ? "opacity-0" : "opacity-100",
                  )}
                  onLoad={() => setViewerLoading(false)}
                  onError={() => setViewerLoading(false)}
                  ref={(el) => {
                    // Caché del navegador: onLoad puede no dispararse otra vez.
                    if (el?.complete && el.naturalWidth > 0) {
                      queueMicrotask(() => setViewerLoading(false));
                    }
                  }}
                />
              </div>
              <p className="text-center text-xs text-[var(--club-drawer-bg)]/85">
                Toca fuera o cierra para volver
              </p>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <section className="flex flex-col gap-3 border-t border-[var(--club-border)] pt-8 first:border-t-0 first:pt-0 md:gap-2.5">
      <h2 className="section-title">Foto de ficha</h2>

      <div className="flex items-start justify-center gap-3 md:flex-col md:items-stretch md:justify-start">
        {previewSrc ? (
          <button
            type="button"
            disabled={busy && !hasPhoto}
            onClick={openViewer}
            className={cn(
              "relative flex min-w-0 max-w-72 flex-1 items-center justify-center overflow-hidden md:w-64 md:max-w-full md:flex-none rounded-xl border border-[var(--club-border)] bg-[var(--club-surface-2)]",
              "aspect-square touch-manipulation transition-[box-shadow,transform] active:scale-[0.98]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              !busy && "hover:ring-2 hover:ring-[color-mix(in_srgb,var(--club-brand)_35%,transparent)]",
            )}
            aria-busy={showLoader || undefined}
            aria-label="Ver foto a tamaño grande"
          >
            {showThumb && thumbSrc ? (
              // eslint-disable-next-line @next/next/no-img-element -- route auth
              <img
                src={thumbSrc}
                alt=""
                aria-hidden
                className="absolute inset-0 size-full scale-105 object-cover blur-[2px]"
                onError={() => setThumbFailed(true)}
              />
            ) : null}
            {/* eslint-disable-next-line @next/next/no-img-element -- route auth */}
            <img
              ref={previewImgRef}
              src={previewSrc}
              alt=""
              className={cn(
                "relative size-full object-cover transition-opacity duration-300",
                uploading || (previewLoading && !showThumb)
                  ? "opacity-40"
                  : previewLoading
                    ? "opacity-0"
                    : "opacity-100",
              )}
              onLoad={() => setPreviewLoading(false)}
              onError={() => setPreviewLoading(false)}
            />
            {showLoader ? (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[color-mix(in_srgb,var(--club-surface-2)_55%,transparent)]"
                role="status"
                aria-live="polite"
              >
                <Loader2 className="size-6 animate-spin text-foreground" strokeWidth={2} aria-hidden />
                {statusLabel ? (
                  <span className="px-2 text-center text-[11px] font-medium leading-tight text-foreground">
                    {statusLabel}
                  </span>
                ) : null}
              </div>
            ) : (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(transparent,color-mix(in_srgb,var(--club-fg)_55%,transparent))] px-2 py-1.5 text-center text-[10px] font-semibold text-[var(--club-drawer-bg)]">
                Tocar para ver
              </span>
            )}
          </button>
        ) : (
          <div
            className={cn(
              "relative flex min-w-0 max-w-72 flex-1 items-center justify-center overflow-hidden md:w-64 md:max-w-full md:flex-none rounded-xl border border-[var(--club-border)] bg-[var(--club-surface-2)]",
              "aspect-square",
            )}
            aria-busy={showLoader || undefined}
          >
            <UserRound
              className={cn(
                "size-10 text-muted-foreground transition-opacity",
                showLoader ? "opacity-30" : "opacity-100",
              )}
              strokeWidth={1.5}
              aria-hidden
            />
            {showLoader ? (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[color-mix(in_srgb,var(--club-surface-2)_55%,transparent)]"
                role="status"
                aria-live="polite"
              >
                <Loader2 className="size-6 animate-spin text-foreground" strokeWidth={2} aria-hidden />
                {statusLabel ? (
                  <span className="px-2 text-center text-[11px] font-medium leading-tight text-foreground">
                    {statusLabel}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        <div className="flex min-w-0 flex-none flex-col gap-2 md:flex-1">
          <div className="flex flex-col gap-2 md:w-full md:max-w-64 md:flex-row">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="size-11 min-h-11 shrink-0 !px-0 md:size-auto md:h-8 md:min-h-8 md:flex-1"
              aria-label={hasPhoto ? "Cambiar foto" : "Subir foto"}
              title={hasPhoto ? "Cambiar foto" : "Subir foto"}
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {openingCrop ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <ImagePlus className="size-4" aria-hidden />
              )}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="size-11 min-h-11 shrink-0 !px-0 md:size-auto md:h-8 md:min-h-8 md:flex-1"
              aria-label="Hacer foto con la cámara"
              title="Hacer foto con la cámara"
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
            >
              <Camera className="size-4" aria-hidden />
            </Button>
            {hasPhoto && subjectId ? (
                <a
                  href={source.route(subjectId)}
                  className={cn(
                    "btn-secondary btn-sm inline-flex size-11 min-h-11 shrink-0 !px-0 md:size-auto md:h-8 md:min-h-8 md:flex-1 items-center justify-center",
                    busy && "pointer-events-none opacity-60",
                  )}
                  aria-label="Descargar foto"
                  title="Descargar foto"
                  download
                  aria-disabled={busy || undefined}
                  onClick={(e) => {
                    if (busy) e.preventDefault();
                  }}
                >
                  <Download className="size-4" aria-hidden />
                </a>
            ) : null}
            {hasPhoto ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="size-11 min-h-11 shrink-0 !px-0 md:size-auto md:h-8 md:min-h-8 md:flex-1"
                  aria-label="Quitar foto"
                  title="Quitar foto"
                  disabled={busy}
                  onClick={handleRemove}
                >
                  {pending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Trash2 className="size-4" aria-hidden />
                  )}
                </Button>
            ) : null}
          </div>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void openCropForFile(e.target.files?.[0])}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void openCropForFile(e.target.files?.[0])}
      />

      <PlayerPhotoCropSheet
        open={cropOpen}
        image={cropImage}
        onClose={closeCrop}
        onConfirm={uploadCroppedBlob}
        onError={(message) => appToast.error(message)}
      />

      {viewer}
    </section>
  );
}
