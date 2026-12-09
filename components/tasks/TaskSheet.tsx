"use client";

import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { TaskAvatar, type TaskPlayerInfo } from "@/components/tasks/TaskAvatar";
import { TaskDetails } from "@/components/tasks/TaskDetails";
import { TaskEditor } from "@/components/tasks/TaskEditor";
import type { TaskPlayerOption } from "@/components/tasks/TaskFields";
import { deleteTaskAction, setTaskStatusAction } from "@/lib/actions/tasks";
import type { Task } from "@/lib/tasks/repository";
import { appToast } from "@/lib/toast";

const FORM_ID = "task-sheet-form";

/**
 * Panel lateral de una tarea. Con `task` abre los detalles en solo lectura; con `startEditing` abre
 * directo el formulario; sin `task` es el alta. Las acciones (marcar como hecha, editar, borrar, o
 * guardar y cancelar) van fijadas arriba para no tener que hacer scroll. El padre lo monta con una
 * `key` nueva en cada apertura para que el estado empiece limpio.
 */
export function TaskSheet({
  open,
  onClose,
  task,
  startEditing = false,
  player,
  assigneeAvatar,
  today,
  players,
  currentUserId,
  isAdmin,
}: {
  open: boolean;
  onClose: () => void;
  task: Task | null;
  startEditing?: boolean;
  player: TaskPlayerInfo | null;
  assigneeAvatar: string | null;
  /** YYYY-MM-DD de hoy, calculado en el servidor. */
  today: string;
  players: TaskPlayerOption[];
  currentUserId: string | null;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(task === null || startEditing);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canDelete =
    task !== null && (isAdmin || (task.createdBy !== null && task.createdBy === currentUserId));

  function toggleDone() {
    if (!task) return;
    const next = task.status === "done" ? "todo" : "done";
    startTransition(async () => {
      const result = await setTaskStatusAction({ taskId: task.id, status: next });
      if (!result.ok) {
        appToast.error("No se pudo cambiar el estado", result.error);
        return;
      }
      appToast.success(next === "done" ? "Tarea hecha" : "Tarea reabierta", task.title);
      onClose();
      router.refresh();
    });
  }

  function remove() {
    if (!task) return;
    startTransition(async () => {
      const result = await deleteTaskAction({ taskId: task.id });
      if (!result.ok) {
        appToast.error("No se pudo borrar", result.error);
        return;
      }
      setConfirmDelete(false);
      appToast.success("Tarea borrada");
      onClose();
      router.refresh();
    });
  }

  const viewing = task !== null && !editing;
  const title = task === null ? "Nueva tarea" : editing ? "Editar tarea" : task.title;
  const done = task?.status === "done";

  // En la vista de detalles la cabecera lleva el título de la tarea y quién la lleva.
  const headerMeta =
    task && viewing ? (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {task.assignedToName ? (
          <span className="inline-flex items-center gap-2 text-foreground">
            <TaskAvatar name={task.assignedToName} size="sm" src={assigneeAvatar} />
            {task.assignedToName}
          </span>
        ) : (
          <span className="text-muted-foreground">Sin asignar</span>
        )}
        {done ? <Badge variant="success">Hecha</Badge> : null}
      </div>
    ) : null;

  const headerActions =
    task && !editing ? (
      <>
        <Button onClick={toggleDone} disabled={pending}>
          {done ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {done ? "Reabrir" : "Marcar como hecha"}
        </Button>
        <Button
          variant="secondary"
          size="icon"
          className="ml-auto"
          aria-label="Editar tarea"
          title="Editar"
          onClick={() => setEditing(true)}
          disabled={pending}
        >
          <Pencil className="size-4" aria-hidden />
        </Button>
        {canDelete ? (
          <Button
            variant="destructive"
            size="icon"
            aria-label="Borrar tarea"
            title="Borrar"
            onClick={() => setConfirmDelete(true)}
            disabled={pending}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        ) : null}
      </>
    ) : (
      <>
        <Button type="submit" form={FORM_ID}>
          {task ? "Guardar" : "Crear tarea"}
        </Button>
        <Button variant="ghost" onClick={task ? () => setEditing(false) : onClose}>
          Cancelar
        </Button>
      </>
    );

  return (
    <>
      <ClothingBottomSheet
        open={open}
        onClose={onClose}
        title={title}
        headerMeta={headerMeta}
        headerActions={headerActions}
      >
        {task && !editing ? (
          <TaskDetails task={task} player={player} today={today} />
        ) : (
          <TaskEditor
            task={task}
            players={players}
            currentUserId={currentUserId}
            idPrefix="task-sheet"
            formId={FORM_ID}
            hideActions
            onDone={onClose}
          />
        )}
      </ClothingBottomSheet>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="¿Borrar esta tarea?"
        description={task?.title}
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onConfirm={remove}
      />
    </>
  );
}
