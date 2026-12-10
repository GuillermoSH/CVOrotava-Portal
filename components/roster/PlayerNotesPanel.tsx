"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { SegmentedControl } from "@/components/club/SegmentedControl";
import { foldCardClass } from "@/components/shared/FoldCard";
import {
  addPlayerNoteAction,
  deletePlayerNoteAction,
  updatePlayerNoteAction,
  type PlayerNoteResult,
} from "@/lib/actions/roster/player-notes";
import {
  addCoachNoteAction,
  deleteCoachNoteAction,
  updateCoachNoteAction,
} from "@/lib/actions/coach-notes";
import {
  PLAYER_NOTE_KIND_LABELS,
  PLAYER_NOTE_KINDS,
  PLAYER_NOTE_MAX_LENGTH,
  type PlayerNoteKind,
} from "@/lib/roster/constants";
import type { PlayerNote } from "@/lib/roster/repository/notes";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export const PLAYER_NOTES_SECTION_ID = "player-notes";
const NEW_NOTE_FIELD_ID = "player-note-new";
const EDIT_EVENT = "player-notes:edit";

/**
 * Lleva a la sección de anotaciones desde el aviso de arriba de la ficha: sin `noteId`, al campo
 * de nueva anotación; con `noteId`, abre esa anotación para editarla.
 */
export function focusPlayerNotes(noteId?: string) {
  if (noteId) {
    window.dispatchEvent(new CustomEvent<string>(EDIT_EVENT, { detail: noteId }));
    return;
  }
  const field = document.getElementById(NEW_NOTE_FIELD_ID);
  field?.scrollIntoView({ behavior: "smooth", block: "center" });
  field?.focus({ preventScroll: true });
}

const KIND_OPTIONS = PLAYER_NOTE_KINDS.map((kind) => ({
  value: kind,
  label: PLAYER_NOTE_KIND_LABELS[kind],
}));

/** Fondo y borde amarillo/naranja para las incidencias (tokens de aviso del club). */
export const INCIDENT_SURFACE_CLASS =
  "border-l-4 border-l-[var(--club-warning)] bg-[var(--club-warning-muted)]";

export function NoteKindBadge({ kind }: { kind: PlayerNoteKind }) {
  return kind === "incident" ? (
    <Badge variant="warning">Incidencia</Badge>
  ) : (
    <Badge variant="secondary">Anotación</Badge>
  );
}

const dateFormat = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function NoteTextarea({
  id,
  value,
  onChange,
  onSubmit,
  placeholder,
  disabled,
  autoFocus,
  label,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  label: string;
}) {
  return (
    <textarea
      id={id}
      // Sin `name`: está dentro del <form> de la ficha y no debe viajar con «Guardar».
      aria-label={label}
      rows={3}
      maxLength={PLAYER_NOTE_MAX_LENGTH}
      autoComplete="off"
      data-1p-ignore="true"
      data-lpignore="true"
      className="form-input min-h-[5rem] resize-y"
      placeholder={placeholder}
      value={value}
      disabled={disabled}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onSubmit();
        }
      }}
    />
  );
}

export function PlayerNotesPanel({
  playerId,
  notes,
  currentUserId,
  isAdmin,
  owner = "player",
}: {
  /** Id de la persona: jugador o entrenador según `owner`. */
  playerId: string;
  owner?: "player" | "coach";
  notes: PlayerNote[];
  currentUserId: string | null;
  isAdmin: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [draftKind, setDraftKind] = useState<PlayerNoteKind>("note");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editKind, setEditKind] = useState<PlayerNoteKind>("note");
  const [deleteTarget, setDeleteTarget] = useState<PlayerNote | null>(null);
  const [pending, startTransition] = useTransition();

  // «Editar» desde el aviso de arriba: abre la anotación aquí y la trae a la vista.
  useEffect(() => {
    function onEdit(event: Event) {
      const noteId = (event as CustomEvent<string>).detail;
      const note = notes.find((n) => n.id === noteId);
      if (!note) return;
      startEdit(note);
      requestAnimationFrame(() => {
        document
          .getElementById(`player-note-${note.id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
    window.addEventListener(EDIT_EVENT, onEdit);
    return () => window.removeEventListener(EDIT_EVENT, onEdit);
  }, [notes]);

  function startEdit(note: PlayerNote) {
    setEditingId(note.id);
    setEditDraft(note.body);
    setEditKind(note.kind);
  }

  function run(action: () => Promise<PlayerNoteResult>, onOk: () => void, okMessage: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      onOk();
      appToast.success(okMessage);
    });
  }

  function handleAdd() {
    if (!draft.trim() || pending) return;
    run(
      () => owner === "coach"
          ? addCoachNoteAction({ coachId: playerId, kind: draftKind, body: draft })
          : addPlayerNoteAction({ playerId, kind: draftKind, body: draft }),
      () => {
        setDraft("");
        setDraftKind("note");
      },
      draftKind === "incident" ? "Incidencia guardada" : "Anotación guardada",
    );
  }

  function handleSaveEdit() {
    if (!editingId || !editDraft.trim() || pending) return;
    const noteId = editingId;
    run(
      () => (owner === "coach" ? updateCoachNoteAction : updatePlayerNoteAction)({ noteId, kind: editKind, body: editDraft }),
      () => setEditingId(null),
      "Registro actualizado",
    );
  }

  function handleDelete() {
    if (!deleteTarget) return;
    const noteId = deleteTarget.id;
    run(
      () => (owner === "coach" ? deleteCoachNoteAction : deletePlayerNoteAction)({ noteId }),
      () => setDeleteTarget(null),
      "Registro borrado",
    );
  }

  return (
    <section
      id={PLAYER_NOTES_SECTION_ID}
      className="flex scroll-mt-24 flex-col gap-3"
      aria-labelledby="player-notes-title"
    >
      <div>
        <h2 id="player-notes-title" className="section-title">
          Anotaciones e incidencias
          {notes.length > 0 ? (
            <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
              {notes.length}
            </span>
          ) : null}
        </h2>
        <p className="text-sm text-muted-foreground">
          Notas internas de dirección. No las ven entrenadores ni familias.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <SegmentedControl
          size="sm"
          aria-label="Tipo de registro"
          value={draftKind}
          options={KIND_OPTIONS}
          onChange={setDraftKind}
        />
        <NoteTextarea
          id={NEW_NOTE_FIELD_ID}
          label={draftKind === "incident" ? "Nueva incidencia" : "Nueva anotación"}
          value={draft}
          onChange={setDraft}
          onSubmit={handleAdd}
          disabled={pending}
          placeholder={
            draftKind === "incident"
              ? "Ej.: se lesionó el tobillo en el entreno del martes; discusión con un compañero…"
              : "Ej.: la familia paga en efectivo a final de mes; prefiere que la llamen por la tarde…"
          }
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">Ctrl + Intro para guardar</span>
          <Button size="sm" onClick={handleAdd} disabled={pending || !draft.trim()}>
            {draftKind === "incident" ? "Añadir incidencia" : "Añadir anotación"}
          </Button>
        </div>
      </div>

      {notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Todavía no hay anotaciones ni incidencias de este {owner === "coach" ? "entrenador" : "jugador"}.
        </p>
      ) : (
        <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          {notes.map((note) => {
            const isAuthor = note.createdBy !== null && note.createdBy === currentUserId;
            const canEdit = isAuthor;
            const canDelete = isAuthor || isAdmin;
            const editing = editingId === note.id;

            return (
              <li
                key={note.id}
                id={`player-note-${note.id}`}
                className={cn(
                  "flex scroll-mt-24 flex-col gap-2 px-3.5 py-3 text-sm",
                  note.kind === "incident" && INCIDENT_SURFACE_CLASS,
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground">
                    <NoteKindBadge kind={note.kind} />
                    <span className="ml-1 font-medium text-foreground">
                      {note.createdByName ?? "Sin autor"}
                    </span>
                    {" · "}
                    <time dateTime={note.createdAt}>{dateFormat.format(new Date(note.createdAt))}</time>
                    {note.updatedAt ? " · editada" : null}
                  </p>
                  {!editing && (canEdit || canDelete) ? (
                    <div className="flex shrink-0 items-center gap-1">
                      {canEdit ? (
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Editar anotación"
                          title="Editar"
                          disabled={pending}
                          onClick={() => startEdit(note)}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Borrar anotación"
                          title="Borrar"
                          disabled={pending}
                          onClick={() => setDeleteTarget(note)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {editing ? (
                  <div className="flex flex-col gap-2">
                    <SegmentedControl
                      size="sm"
                      aria-label="Tipo de registro"
                      value={editKind}
                      options={KIND_OPTIONS}
                      onChange={setEditKind}
                    />
                    <NoteTextarea
                      id={`player-note-edit-${note.id}`}
                      label="Editar registro"
                      value={editDraft}
                      onChange={setEditDraft}
                      onSubmit={handleSaveEdit}
                      disabled={pending}
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() => setEditingId(null)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        disabled={pending || !editDraft.trim()}
                        onClick={handleSaveEdit}
                      >
                        Guardar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap break-words text-foreground">{note.body}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.kind === "incident" ? "¿Borrar la incidencia?" : "¿Borrar la anotación?"}
        description="No se puede deshacer."
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onConfirm={handleDelete}
      />
    </section>
  );
}
