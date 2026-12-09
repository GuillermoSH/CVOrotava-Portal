"use client";

import {
  CalendarDays,
  Check,
  Circle,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/club/DropdownMenu";
import { TaskAvatar, type TaskPlayerInfo } from "@/components/tasks/TaskAvatar";
import { TaskImageLightbox } from "@/components/tasks/TaskImageLightbox";
import { deleteTaskAction, setTaskStatusAction } from "@/lib/actions/tasks";
import { appRoutes } from "@/lib/constants";
import { playerPhotoRoute } from "@/lib/roster/player-photo";
import type { TaskStatus } from "@/lib/tasks/constants";
import { taskImageRoute } from "@/lib/tasks/images";
import { stripMarkdown } from "@/lib/tasks/markdown";
import type { Task } from "@/lib/tasks/repository";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const MAX_THUMBS = 4;

const dayFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });

function formatDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayFormat.format(new Date(y, m - 1, d));
}

/** Pasa por encima del enlace que cubre toda la fila, para que sus controles sigan siendo pulsables. */
const ABOVE_ROW_LINK = "relative z-10";

/**
 * Una tarea. Toda la fila es pulsable y abre los detalles (`onOpen`); la casilla, el menú «…», el
 * jugador y las miniaturas son controles propios. Debajo del título van la descripción en gris y,
 * aparte, la fecha, quién la lleva y el jugador como etiquetas con icono, para no confundirlos
 * con el texto. `compact` (inicio) deja solo casilla, título y fecha, y la fila lleva a /admin/tareas.
 */
export function TaskRow({
  task,
  player,
  assigneeAvatar = null,
  today,
  currentUserId,
  isAdmin,
  compact = false,
  onOpen,
  onEdit,
}: {
  task: Task;
  player: TaskPlayerInfo | null;
  /** Foto de cuenta de quien la lleva, si tiene. */
  assigneeAvatar?: string | null;
  /** YYYY-MM-DD de hoy, calculado en el servidor. */
  today: string;
  currentUserId: string | null;
  isAdmin: boolean;
  compact?: boolean;
  /** Abre los detalles de la tarea. */
  onOpen?: (task: Task) => void;
  /** Abre directamente el formulario de edición. */
  onEdit?: (task: Task) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatusOptimistic] = useOptimistic<TaskStatus, TaskStatus>(
    task.status,
    (_current, next) => next,
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);

  const done = status === "done";
  const overdue = !done && task.dueOn !== null && task.dueOn < today;
  const canDelete = isAdmin || (task.createdBy !== null && task.createdBy === currentUserId);
  const clickable = compact || Boolean(onOpen);

  function toggle() {
    const next: TaskStatus = done ? "todo" : "done";
    startTransition(async () => {
      setStatusOptimistic(next);
      const result = await setTaskStatusAction({ taskId: task.id, status: next });
      if (!result.ok) {
        appToast.error("No se pudo cambiar el estado", result.error);
        return;
      }
      if (next === "done") {
        appToast.undo("Tarea hecha", task.title, () => {
          void setTaskStatusAction({ taskId: task.id, status: "todo" }).then(() => router.refresh());
        });
      }
      router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteTaskAction({ taskId: task.id });
      if (!result.ok) {
        appToast.error("No se pudo borrar", result.error);
        return;
      }
      setConfirmDelete(false);
      appToast.success("Tarea borrada");
      router.refresh();
    });
  }

  // El enlace/botón del título se estira (::after) sobre toda la fila.
  const stretch = "after:absolute after:inset-0 after:content-['']";
  const titleClass = cn(
    "block truncate text-sm font-medium text-foreground focus-visible:outline-none",
    clickable && "cursor-pointer",
    done && "text-muted-foreground line-through",
  );

  const dueChip = task.dueOn ? (
    <Badge variant={overdue ? "warning" : "secondary"} className="gap-1 font-medium">
      <CalendarDays className="size-3" aria-hidden />
      {overdue ? "Vencida · " : ""}
      {formatDay(task.dueOn)}
    </Badge>
  ) : null;

  return (
    <li
      className={cn(
        "relative flex items-start gap-1 px-1.5 py-0.5 transition-colors",
        clickable &&
          "cursor-pointer hover:bg-[var(--club-surface-hover)] focus-within:bg-[var(--club-surface-hover)]",
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={done ? `Reabrir: ${task.title}` : `Marcar como hecha: ${task.title}`}
        title={done ? "Reabrir" : "Marcar como hecha"}
        className={cn(
          ABOVE_ROW_LINK,
          "flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        {done ? (
          <span className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" aria-hidden />
          </span>
        ) : (
          <Circle className="size-5" aria-hidden />
        )}
      </button>

      <div className="min-w-0 flex-1 py-2.5">
        {compact ? (
          <Link href={appRoutes.tasks} className={cn(titleClass, stretch)}>
            {task.title}
          </Link>
        ) : onOpen ? (
          <button
            type="button"
            onClick={() => onOpen(task)}
            aria-label={`Ver detalles: ${task.title}`}
            className={cn(titleClass, stretch, "w-full text-left")}
          >
            {task.title}
          </button>
        ) : (
          <span className={titleClass}>{task.title}</span>
        )}

        {task.body && !compact ? (
          <p className="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground">
            {stripMarkdown(task.body)}
          </p>
        ) : null}

        {compact ? (
          dueChip ? <div className="mt-1 flex">{dueChip}</div> : null
        ) : dueChip || task.assignedToName || (task.playerId && player) ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {dueChip}
            {task.assignedToName ? (
              <Badge variant="info" className="gap-1.5 py-0.5 pl-1 font-medium" title="Quién la lleva">
                <TaskAvatar name={task.assignedToName} src={assigneeAvatar} />
                {task.assignedToName}
              </Badge>
            ) : null}
            {task.playerId && player ? (
              <Link
                href={appRoutes.players.detail(task.playerId)}
                title="Ficha del jugador"
                className={cn(ABOVE_ROW_LINK, "rounded-full")}
              >
                <Badge variant="outline" className="gap-1.5 py-0.5 pl-1 font-medium hover:underline">
                  <TaskAvatar
                    name={player.name}
                    src={player.hasPhoto ? playerPhotoRoute(task.playerId, { thumb: true }) : null}
                  />
                  {player.name}
                </Badge>
              </Link>
            ) : null}
          </div>
        ) : null}

        {!compact && task.imagePaths.length > 0 ? (
          <ul className="mt-1.5 flex items-center gap-1.5">
            {task.imagePaths.slice(0, MAX_THUMBS).map((path, index) => (
              <li key={path} className={ABOVE_ROW_LINK}>
                <button
                  type="button"
                  aria-label={`Ver imagen ${index + 1} de ${task.imagePaths.length}`}
                  onClick={() => setPreview(index)}
                  className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida por nuestra ruta privada */}
                  <img
                    src={taskImageRoute(path, { thumb: true })}
                    alt=""
                    className="size-9 rounded-md border border-[var(--club-border)] object-cover"
                  />
                </button>
              </li>
            ))}
            {task.imagePaths.length > MAX_THUMBS ? (
              <li className={ABOVE_ROW_LINK}>
                <button
                  type="button"
                  aria-label="Ver más imágenes"
                  onClick={() => setPreview(MAX_THUMBS)}
                  className="px-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  +{task.imagePaths.length - MAX_THUMBS}
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>

      {!compact ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              nativeButton
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(ABOVE_ROW_LINK, "size-11 shrink-0")}
                  aria-label={`Más acciones: ${task.title}`}
                />
              }
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              {onEdit ? (
                <DropdownMenuItem onClick={() => onEdit(task)}>
                  <Pencil aria-hidden /> Editar
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden /> Borrar
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          <ConfirmDialog
            open={confirmDelete}
            onClose={() => setConfirmDelete(false)}
            title="¿Borrar esta tarea?"
            description={task.title}
            confirmLabel="Borrar"
            destructive
            pending={pending}
            onConfirm={remove}
          />
          <TaskImageLightbox
            paths={task.imagePaths}
            index={preview}
            onClose={() => setPreview(null)}
            onIndexChange={setPreview}
          />
        </>
      ) : null}
    </li>
  );
}
