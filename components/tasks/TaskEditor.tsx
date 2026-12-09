"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/club/Button";
import {
  draftFromTask,
  EMPTY_TASK_DRAFT,
  TaskDetailsFields,
  TaskTitleInput,
  type TaskDraft,
  type TaskPlayerOption,
} from "@/components/tasks/TaskFields";
import { TaskImageLightbox } from "@/components/tasks/TaskImageLightbox";
import { imageFilesFrom, TaskImageField, useTaskImageUpload } from "@/components/tasks/TaskImages";
import { createTaskAction, updateTaskAction } from "@/lib/actions/tasks";
import type { Task } from "@/lib/tasks/repository";
import { appToast } from "@/lib/toast";

/**
 * Formulario completo de una tarea (crear con `task` null, o editar). Lo usan el panel lateral de
 * escritorio y el panel inferior del móvil. El padre lo monta con una `key` nueva cada vez que
 * cambia la tarea, así el borrador empieza limpio sin efectos.
 */
export function TaskEditor({
  task,
  initialTitle = "",
  players,
  currentUserId,
  idPrefix,
  formId,
  hideActions = false,
  onDone,
  onCancel,
}: {
  task: Task | null;
  /** Título ya escrito en el alta rápida, para no perderlo al pasar a «Más opciones». */
  initialTitle?: string;
  players: TaskPlayerOption[];
  currentUserId: string | null;
  idPrefix: string;
  /** Id del `<form>`: un botón de fuera (cabecera fija del panel) lo envía con `form={formId}`. */
  formId?: string;
  /** Sin botones Guardar/Cancelar propios: los pone el padre. */
  hideActions?: boolean;
  /** Tras guardar o crear con éxito. */
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<TaskDraft>(() =>
    task ? draftFromTask(task, currentUserId) : { ...EMPTY_TASK_DRAFT, title: initialTitle },
  );
  const [preview, setPreview] = useState<number | null>(null);
  const keepLabel =
    task?.assignedToName && task.assignedTo !== currentUserId ? task.assignedToName : null;
  const { uploading, addFiles } = useTaskImageUpload(draft.imagePaths, (imagePaths) =>
    setDraft((current) => ({ ...current, imagePaths: [...current.imagePaths, ...imagePaths.filter((p) => !current.imagePaths.includes(p))] })),
  );

  /** Pegar una captura (Ctrl+V) en cualquier campo del formulario la adjunta a la tarea. */
  function onPaste(event: React.ClipboardEvent<HTMLFormElement>) {
    const files = imageFilesFrom(event.clipboardData.items);
    if (files.length === 0) return;
    event.preventDefault();
    void addFiles(files);
  }

  function submit() {
    if (pending) return;
    if (draft.title.trim() === "") {
      appToast.error("Falta el título", "Escribe qué hay que hacer.");
      return;
    }
    if (uploading > 0) {
      appToast.error("Subiendo imágenes", "Espera a que terminen de subirse.");
      return;
    }
    startTransition(async () => {
      const result = task
        ? await updateTaskAction({ taskId: task.id, ...draft })
        : await createTaskAction(draft);
      if (!result.ok) {
        appToast.error(task ? "No se pudo guardar" : "No se pudo crear la tarea", result.error);
        return;
      }
      appToast.success(task ? "Tarea guardada" : "Tarea creada");
      onDone();
      router.refresh();
    });
  }

  return (
    <form
      id={formId}
      className="flex flex-col gap-4"
      onPaste={onPaste}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <TaskTitleInput
        id={`${idPrefix}-title`}
        label="Título de la tarea"
        placeholder="Qué hay que hacer"
        value={draft.title}
        disabled={pending}
        autoFocus={task !== null || initialTitle === ""}
        onChange={(title) => setDraft({ ...draft, title })}
      />
      <TaskDetailsFields
        idPrefix={idPrefix}
        draft={draft}
        onChange={setDraft}
        players={players}
        disabled={pending}
        keepLabel={keepLabel}
      />
      <TaskImageField
        paths={draft.imagePaths}
        onPreview={setPreview}
        uploading={uploading}
        disabled={pending}
        onAddFiles={(files) => void addFiles(files)}
        onRemove={(path) =>
          setDraft((current) => ({
            ...current,
            imagePaths: current.imagePaths.filter((p) => p !== path),
          }))
        }
      />
      <TaskImageLightbox
        paths={draft.imagePaths}
        index={preview}
        onClose={() => setPreview(null)}
        onIndexChange={setPreview}
      />
      {hideActions ? null : (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || uploading > 0 || draft.title.trim() === ""}>
            {task ? "Guardar" : "Crear tarea"}
          </Button>
          {onCancel ? (
            <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>
              Cancelar
            </Button>
          ) : null}
        </div>
      )}
    </form>
  );
}
