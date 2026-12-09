import { RuntimePage } from "@/components/shared/RuntimePage";
import { TasksPageClient } from "@/components/tasks/TasksPageClient";
import { localDateKey } from "@/lib/payments/reminders/whatsapp-tasks";
import { requireRosterWriteAccess } from "@/lib/roster/auth";
import { getRosterDb } from "@/lib/roster/repository/client";
import { getRosterSnapshot } from "@/lib/roster/snapshots";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { loadAssigneeAvatars } from "@/lib/tasks/assignees";
import { listTasks } from "@/lib/tasks/repository";

async function TasksContent() {
  const role = await requireRosterWriteAccess();
  const [tasks, roster, auth] = await Promise.all([
    listTasks(createServiceRoleClient()),
    getRosterSnapshot(),
    getRosterDb().then((db) => db.auth.getUser()),
  ]);

  const players = roster.players
    .filter((p) => p.is_active)
    .map((p) => ({ id: p.id, name: p.full_name, hasPhoto: Boolean(p.photo_path) }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const assigneeAvatars = await loadAssigneeAvatars(
    createServiceRoleClient(),
    tasks.map((t) => t.assignedTo),
  );

  return (
    <TasksPageClient
      tasks={tasks}
      assigneeAvatars={assigneeAvatars}
      players={players}
      today={localDateKey(new Date())}
      currentUserId={auth.data.user?.id ?? null}
      isAdmin={role === "admin"}
    />
  );
}

export default function TasksPage() {
  return (
    <RuntimePage kind="tasks">
      <TasksContent />
    </RuntimePage>
  );
}
