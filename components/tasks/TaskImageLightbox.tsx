"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

import { taskImageRoute } from "@/lib/tasks/images";

/**
 * Vista previa de una captura sobre la misma pantalla (no abre otra pestaña). Va por encima del
 * panel lateral; Esc la cierra sin cerrar también el panel, y las flechas cambian de imagen.
 */
export function TaskImageLightbox({
  paths,
  index,
  onClose,
  onIndexChange,
}: {
  paths: string[];
  /** Imagen abierta, o null si está cerrada. */
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}) {
  const open = index !== null && index >= 0 && index < paths.length;

  useEffect(() => {
    if (index === null || !open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
      } else if (event.key === "ArrowLeft" && index !== null && index > 0) {
        onIndexChange(index - 1);
      } else if (event.key === "ArrowRight" && index !== null && index < paths.length - 1) {
        onIndexChange(index + 1);
      }
    }
    // En captura, para ir antes que el listener de Esc del panel lateral.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, index, paths.length, onClose, onIndexChange]);

  if (!open || index === null || typeof document === "undefined") return null;

  const controlClass =
    "absolute flex size-11 items-center justify-center rounded-full border border-[var(--club-border)] bg-[var(--club-surface)] text-foreground shadow-md hover:bg-[var(--club-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Imagen adjunta ${index + 1} de ${paths.length}`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-background/90 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen servida por nuestra ruta privada */}
      <img
        src={taskImageRoute(paths[index])}
        alt="Imagen adjunta"
        className="max-h-[88vh] max-w-[94vw] rounded-lg border border-[var(--club-border)] object-contain shadow-lg"
        onClick={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        aria-label="Cerrar imagen"
        autoFocus
        className={`${controlClass} right-4 top-4`}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <X className="size-5" aria-hidden />
      </button>
      {paths.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Imagen anterior"
            disabled={index === 0}
            className={`${controlClass} left-4 top-1/2 -translate-y-1/2 disabled:opacity-40`}
            onClick={(e) => {
              e.stopPropagation();
              onIndexChange(index - 1);
            }}
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Imagen siguiente"
            disabled={index === paths.length - 1}
            className={`${controlClass} right-4 top-1/2 -translate-y-1/2 disabled:opacity-40`}
            onClick={(e) => {
              e.stopPropagation();
              onIndexChange(index + 1);
            }}
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  );
}
