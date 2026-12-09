"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/club/Button";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { foldCardClass } from "@/components/shared/FoldCard";
import type { TaskPlayerInfo } from "@/components/tasks/TaskAvatar";
import type { TaskPlayerOption } from "@/components/tasks/TaskFields";
import { TaskRow } from "@/components/tasks/TaskRow";
import { TaskSheet } from "@/components/tasks/TaskSheet";
import type { Task } from "@/lib/tasks/repository";
import { cn } from "@/lib/utils";

type SheetState = { key: number; task: Task | null; startEditing: boolean };

/**
 * «Por hacer» con ancho fijo. Las hechas están ocultas y, al desplegarlas, ocupan una columna a la
 * derecha (en móvil, debajo). Pinchar una tarea abre el panel con sus detalles; crear y editar se
 * hace solo en ese panel. El botón «Nueva tarea» va en la cabecera de la pantalla.
 */
export function TasksPageClient({
  tasks,
  players,
  today,
  currentUserId,
  isAdmin,
  assigneeAvatars,
}: {
  tasks: Task[];
  players: TaskPlayerOption[];
  today: string;
  currentUserId: string | null;
  isAdmin: boolean;
  /** Foto de cuenta de quien lleva cada tarea, por id de usuario. */
  assigneeAvatars: Record<string, string>;
}) {
  const [showDone, setShowDone] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [sheet, setSheet] = useState<SheetState>({ key: 0, task: null, startEditing: false });
  const [sheetOpen, setSheetOpen] = useState(false);

  const playersById = new Map(players.map((p) => [p.id, p]));
  const playerOf = (task: Task | null): TaskPlayerInfo | null => {
    const found = task?.playerId ? playersById.get(task.playerId) : undefined;
    return found ? { name: found.name, hasPhoto: found.hasPhoto } : null;
  };
  const avatarOf = (task: Task | null): string | null =>
    task?.assignedTo ? (assigneeAvatars[task.assignedTo] ?? null) : null;
  const mineCount = tasks.filter((t) => t.status === "todo" && t.assignedTo === currentUserId).length;
  const visible = onlyMine ? tasks.filter((t) => t.assignedTo === currentUserId) : tasks;
  const open = visible.filter((t) => t.status === "todo");
  const done = visible.filter((t) => t.status === "done");
  const doneShown = showDone && done.length > 0;

  function openSheet(task: Task | null, startEditing = false) {
    setSheet({ key: Date.now(), task, startEditing });
    setSheetOpen(true);
  }

  // Misma referencia entre renders mientras no cambie nada: la cabecera la vuelve a pintar si cambia.
  const headerActions = useMemo(
    () => (
      <Button onClick={() => openSheet(null)}>
        <Plus className="size-4" aria-hidden /> Nueva tarea
      </Button>
    ),
    [],
  );

  function rows(list: Task[]) {
    return (
      <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
        {list.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            player={playerOf(task)}
            assigneeAvatar={avatarOf(task)}
            today={today}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onOpen={(t) => openSheet(t)}
            onEdit={(t) => openSheet(t, true)}
          />
        ))}
      </ul>
    );
  }

  const sheetTask = sheet.task;

  return (
    <DashboardPage actions={headerActions}>
      <div
        className={cn(
          "grid items-start gap-8",
          doneShown ? "lg:grid-cols-[40rem_28rem]" : "lg:grid-cols-[40rem]",
        )}
      >
        <section className="flex min-w-0 flex-col gap-3" aria-label="Por hacer">
          <div className="flex h-8 items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              Por hacer <span className="font-normal text-muted-foreground">({open.length})</span>
            </h2>
            <div className="flex items-center gap-1">
              {currentUserId ? (
                <div role="group" aria-label="Filtrar tareas" className="flex items-center gap-0.5">
                  <Button
                    variant={onlyMine ? "ghost" : "secondary"}
                    size="sm"
                    aria-pressed={!onlyMine}
                    onClick={() => setOnlyMine(false)}
                  >
                    Todas
                  </Button>
                  <Button
                    variant={onlyMine ? "secondary" : "ghost"}
                    size="sm"
                    aria-pressed={onlyMine}
                    onClick={() => setOnlyMine(true)}
                  >
                    Mías ({mineCount})
                  </Button>
                </div>
              ) : null}
              {done.length > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={showDone}
                  onClick={() => setShowDone((v) => !v)}
                >
                  <ChevronDown className={cn("size-4 transition-transform", showDone && "rotate-180")} aria-hidden />
                  {showDone ? "Ocultar hechas" : `Ver hechas (${done.length})`}
                </Button>
              ) : null}
            </div>
          </div>
          {open.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[var(--club-border)] px-3 py-6 text-center text-sm text-muted-foreground">
              {onlyMine ? "No tienes tareas por hacer." : "No hay nada por hacer."}
            </p>
          ) : (
            rows(open)
          )}
        </section>

        {doneShown ? (
          <section className="flex min-w-0 flex-col gap-3" aria-label="Hechas">
            <div className="flex h-8 items-center">
              <h2 className="text-sm font-semibold text-muted-foreground">
                Hechas <span className="font-normal">({done.length})</span>
              </h2>
            </div>
            {rows(done)}
          </section>
        ) : null}
      </div>

      <TaskSheet
        key={sheet.key}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        task={sheetTask}
        startEditing={sheet.startEditing}
        player={playerOf(sheetTask)}
        assigneeAvatar={avatarOf(sheetTask)}
        today={today}
        players={players}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
      />
    </DashboardPage>
  );
}
