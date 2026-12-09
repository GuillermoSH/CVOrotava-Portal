"use client";

import Link from "next/link";
import { useState } from "react";

import { RichText } from "@/components/tasks/RichText";
import { TaskAvatar, type TaskPlayerInfo } from "@/components/tasks/TaskAvatar";
import { TaskImageLightbox } from "@/components/tasks/TaskImageLightbox";
import { appRoutes } from "@/lib/constants";
import { playerPhotoRoute } from "@/lib/roster/player-photo";
import { taskImageRoute } from "@/lib/tasks/images";
import type { Task } from "@/lib/tasks/repository";
import { cn } from "@/lib/utils";

const dayFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" });

function formatKey(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayFormat.format(new Date(y, m - 1, d));
}

function formatTimestamp(value: string): string {
  return dayFormat.format(new Date(value));
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-9 items-center gap-3">
      <dt className="w-28 shrink-0 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-left text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** Detalles de una tarea en solo lectura (lo primero que se ve al pinchar una). */
export function TaskDetails({
  task,
  player,
  today,
}: {
  task: Task;
  player: TaskPlayerInfo | null;
  /** YYYY-MM-DD de hoy, calculado en el servidor. */
  today: string;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const done = task.status === "done";
  const overdue = !done && task.dueOn !== null && task.dueOn < today;

  return (
    <div className="flex flex-col gap-5">
      {task.body ? (
        <RichText text={task.body} />
      ) : (
        <p className="text-sm text-muted-foreground">Sin detalles.</p>
      )}

      <dl className="flex flex-col gap-2.5">
        <Row label="Jugador">
          {task.playerId && player ? (
            <Link
              href={appRoutes.players.detail(task.playerId)}
              className="inline-flex items-center gap-2 text-brand hover:underline"
            >
              <TaskAvatar
                name={player.name}
                size="md"
                src={player.hasPhoto ? playerPhotoRoute(task.playerId, { thumb: true }) : null}
              />
              {player.name}
            </Link>
          ) : (
            <span className="text-muted-foreground">Ninguno</span>
          )}
        </Row>
        <Row label="Fecha límite">
          {task.dueOn ? (
            <span className={cn(overdue && "font-medium text-[var(--club-warning)]")}>
              {formatKey(task.dueOn)}
              {overdue ? " (vencida)" : ""}
            </span>
          ) : (
            <span className="text-muted-foreground">Sin fecha</span>
          )}
        </Row>
        <Row label="Creada">
          {formatTimestamp(task.createdAt)}
          {task.createdByName ? ` · ${task.createdByName}` : ""}
        </Row>
        {done && task.doneAt ? <Row label="Hecha">{formatTimestamp(task.doneAt)}</Row> : null}
      </dl>

      {task.imagePaths.length > 0 ? (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Imágenes</span>
          <ul className="flex flex-wrap gap-2">
            {task.imagePaths.map((path, index) => (
              <li key={path}>
                <button
                  type="button"
                  aria-label={`Ver imagen ${index + 1} de ${task.imagePaths.length}`}
                  onClick={() => setPreview(index)}
                  className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida por nuestra ruta privada */}
                  <img
                    src={taskImageRoute(path, { thumb: true })}
                    alt=""
                    className="size-24 rounded-lg border border-[var(--club-border)] object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
          <TaskImageLightbox
            paths={task.imagePaths}
            index={preview}
            onClose={() => setPreview(null)}
            onIndexChange={setPreview}
          />
        </div>
      ) : null}

    </div>
  );
}
