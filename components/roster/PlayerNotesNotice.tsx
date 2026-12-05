"use client";

import { AlertTriangle, NotebookPen, Pencil, Plus } from "lucide-react";

import { Button } from "@/components/club/Button";
import {
  INCIDENT_SURFACE_CLASS,
  NoteKindBadge,
  PLAYER_NOTES_SECTION_ID,
  focusPlayerNotes,
} from "@/components/roster/PlayerNotesPanel";
import type { PlayerNote } from "@/lib/roster/repository/notes";
import { cn } from "@/lib/utils";

const VISIBLE = 2;

const dateFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });

/**
 * Aviso arriba de la ficha con las últimas anotaciones, para que se lean antes que nada.
 * Los botones llevan a la sección de anotaciones (campo nuevo o la anotación a editar).
 */
export function PlayerNotesNotice({
  notes,
  currentUserId,
}: {
  notes: PlayerNote[];
  currentUserId: string | null;
}) {
  if (notes.length === 0) {
    return (
      <div className="-mb-2 flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => focusPlayerNotes()}>
          <Plus className="size-4" aria-hidden />
          Añadir anotación
        </Button>
      </div>
    );
  }

  // Las incidencias primero (más recientes antes); luego las anotaciones.
  const incidentNotes = notes.filter((n) => n.kind === "incident");
  const plainNotes = notes.filter((n) => n.kind !== "incident");
  const ordered = [...incidentNotes, ...plainNotes];
  const visible = ordered.slice(0, VISIBLE);
  const hidden = ordered.length - visible.length;
  const hasIncidents = incidentNotes.length > 0;
  const summary = [
    hasIncidents
      ? `${incidentNotes.length} ${incidentNotes.length === 1 ? "incidencia" : "incidencias"}`
      : null,
    plainNotes.length > 0
      ? `${plainNotes.length} ${plainNotes.length === 1 ? "anotación" : "anotaciones"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <aside
      aria-label="Anotaciones e incidencias del jugador"
      className={cn(
        "rounded-xl border px-3.5 py-3",
        hasIncidents
          ? "border-[color-mix(in_srgb,var(--club-warning)_55%,var(--club-border))] bg-[var(--club-warning-muted)]"
          : "border-[color-mix(in_srgb,var(--club-info)_40%,var(--club-border))] bg-[var(--club-info-muted)]",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm font-semibold text-foreground">
          {hasIncidents ? (
            <AlertTriangle className="size-4 text-[var(--club-warning-strong)]" aria-hidden />
          ) : (
            <NotebookPen className="size-4 text-[var(--club-info-strong)]" aria-hidden />
          )}
          {hasIncidents ? "Incidencias y anotaciones" : "Anotaciones"}
          <span className="font-normal text-muted-foreground">{summary}</span>
        </p>
        <Button variant="secondary" size="sm" onClick={() => focusPlayerNotes()}>
          <Plus className="size-4" aria-hidden />
          Añadir
        </Button>
      </div>

      <ul className="mt-2 flex flex-col gap-2">
        {visible.map((note) => {
          const canEdit = note.createdBy !== null && note.createdBy === currentUserId;
          return (
            <li
              key={note.id}
              className={cn(
                "flex items-start gap-2 rounded-lg text-sm",
                note.kind === "incident" && cn(INCIDENT_SURFACE_CLASS, "bg-background/60 px-2.5 py-2"),
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="line-clamp-3 whitespace-pre-wrap break-words text-foreground">{note.body}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                  <NoteKindBadge kind={note.kind} />
                  {note.createdByName ?? "Sin autor"} ·{" "}
                  <time dateTime={note.createdAt}>{dateFormat.format(new Date(note.createdAt))}</time>
                </p>
              </div>
              {canEdit ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={note.kind === "incident" ? "Editar incidencia" : "Editar anotación"}
                  title="Editar"
                  onClick={() => focusPlayerNotes(note.id)}
                >
                  <Pencil className="size-3.5" aria-hidden />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {hidden > 0 ? (
        <button
          type="button"
          className="mt-2 text-xs font-medium text-foreground underline underline-offset-2"
          onClick={() =>
            document
              .getElementById(PLAYER_NOTES_SECTION_ID)
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        >
          {hidden === 1 ? "Ver 1 registro más" : `Ver los ${hidden} registros restantes`}
        </button>
      ) : null}
    </aside>
  );
}
