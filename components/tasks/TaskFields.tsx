"use client";

import { Label } from "@/components/club/Label";
import { PlayerCombobox } from "@/components/tasks/PlayerCombobox";
import { RichTextEditor } from "@/components/tasks/RichTextEditor";
import {
  TASK_BODY_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type TaskAssign,
} from "@/lib/tasks/constants";
import type { Task } from "@/lib/tasks/repository";

/** Jugador elegible en una tarea. `hasPhoto`: tiene foto de ficha (para pintar su miniatura). */
export type TaskPlayerOption = { id: string; name: string; hasPhoto: boolean };

/** Valores del formulario de una tarea (crear y editar). */
export type TaskDraft = {
  title: string;
  body: string;
  playerId: string;
  dueOn: string;
  assign: TaskAssign;
  /** Paths de las capturas adjuntas (bucket `task-images`). */
  imagePaths: string[];
};

export const EMPTY_TASK_DRAFT: TaskDraft = {
  title: "",
  body: "",
  playerId: "",
  dueOn: "",
  assign: "none",
  imagePaths: [],
};

export function draftFromTask(task: Task, currentUserId: string | null): TaskDraft {
  return {
    title: task.title,
    body: task.body ?? "",
    playerId: task.playerId ?? "",
    dueOn: task.dueOn ?? "",
    imagePaths: task.imagePaths,
    assign:
      task.assignedTo === null && !task.assignedToName
        ? "none"
        : task.assignedTo !== null && task.assignedTo === currentUserId
          ? "me"
          : "keep",
  };
}

/** Detalles de una tarea: descripción, jugador, fecha límite y quién la lleva. */
export function TaskDetailsFields({
  idPrefix,
  draft,
  onChange,
  players,
  disabled,
  keepLabel,
}: {
  idPrefix: string;
  draft: TaskDraft;
  onChange: (next: TaskDraft) => void;
  players: TaskPlayerOption[];
  disabled?: boolean;
  /** Nombre de otra persona asignada: permite mantenerla al editar. */
  keepLabel?: string | null;
}) {
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) =>
    onChange({ ...draft, [key]: value });

  return (
    <div className="flex flex-col gap-3">
      <RichTextEditor
        id={`${idPrefix}-body`}
        label="Detalles"
        value={draft.body}
        maxLength={TASK_BODY_MAX_LENGTH}
        disabled={disabled}
        onChange={(body) => set("body", body)}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-player`}>Jugador</Label>
        <PlayerCombobox
          id={`${idPrefix}-player`}
          value={draft.playerId}
          onChange={(playerId) => set("playerId", playerId)}
          players={players}
          disabled={disabled}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-due`}>Fecha límite</Label>
          <input
            id={`${idPrefix}-due`}
            type="date"
            className="form-input"
            value={draft.dueOn}
            disabled={disabled}
            onChange={(e) => set("dueOn", e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-assign`}>La lleva</Label>
          <select
            id={`${idPrefix}-assign`}
            className="form-input"
            value={draft.assign}
            disabled={disabled}
            onChange={(e) => set("assign", e.target.value as TaskAssign)}
          >
            <option value="none">Nadie</option>
            <option value="me">Yo</option>
            {keepLabel ? <option value="keep">{keepLabel}</option> : null}
          </select>
        </div>
      </div>
    </div>
  );
}

export function TaskTitleInput({
  id,
  value,
  onChange,
  disabled,
  placeholder,
  label,
  autoFocus,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <input
      id={id}
      aria-label={label}
      className={className ?? "form-input"}
      placeholder={placeholder}
      maxLength={TASK_TITLE_MAX_LENGTH}
      autoComplete="off"
      data-1p-ignore="true"
      autoFocus={autoFocus}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
