import Link from "next/link";

import { buttonClassName } from "@/components/club/Button";
import { foldCardClass } from "@/components/shared/FoldCard";
import { TaskRow } from "@/components/tasks/TaskRow";
import { appRoutes } from "@/lib/constants";
import type { Task } from "@/lib/tasks/repository";
import { cn } from "@/lib/utils";

const HOME_TASKS_LIMIT = 5;

/** Tareas por hacer en el inicio: filas compactas con la casilla; editar se hace en /admin/tareas. */
export function HomeTasks({
  tasks,
  playerNames,
  today,
  currentUserId,
  isAdmin,
}: {
  /** Solo las que están por hacer. */
  tasks: Task[];
  playerNames: ReadonlyMap<string, string>;
  today: string;
  currentUserId: string | null;
  isAdmin: boolean;
}) {
  if (tasks.length === 0) return null;

  const shown = tasks.slice(0, HOME_TASKS_LIMIT);
  const hidden = tasks.length - shown.length;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="home-tasks-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="home-tasks-title" className="text-base font-semibold text-foreground">
            Tareas
          </h2>
          <p className="text-sm text-muted-foreground">
            {tasks.length === 1 ? "1 tarea por hacer" : `${tasks.length} tareas por hacer`}.
          </p>
        </div>
        <Link href={appRoutes.tasks} className={buttonClassName({ variant: "secondary", size: "sm" })}>
          {hidden > 0 ? `Ver las ${tasks.length}` : "Abrir tareas"}
        </Link>
      </div>
      <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
        {shown.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            player={
              task.playerId && playerNames.has(task.playerId)
                ? { name: playerNames.get(task.playerId) ?? "", hasPhoto: false }
                : null
            }
            today={today}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            compact
          />
        ))}
      </ul>
    </section>
  );
}
