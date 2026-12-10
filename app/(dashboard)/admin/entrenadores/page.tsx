import { CoachList } from "@/components/coaches/CoachList";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { loadCoachFormOptions } from "@/lib/coaches/form-options";
import { listCoaches } from "@/lib/coaches/repository";
import { requireRosterWriteAccess } from "@/lib/roster/auth";

async function CoachesContent() {
  await requireRosterWriteAccess();
  const [coaches, { players }] = await Promise.all([listCoaches(), loadCoachFormOptions()]);
  return <CoachList coaches={coaches} players={players} />;
}

export default function CoachesPage() {
  return (
    <RuntimePage kind="coaches">
      <CoachesContent />
    </RuntimePage>
  );
}
