import { CoachForm } from "@/components/coaches/CoachForm";
import { FreshOnVisit } from "@/components/shared/FreshOnVisit";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { loadCoachFormOptions } from "@/lib/coaches/form-options";
import { requireRosterWriteAccess } from "@/lib/roster/auth";

async function NewCoachContent() {
  await requireRosterWriteAccess();
  const options = await loadCoachFormOptions();
  return (
    <FreshOnVisit>
      <CoachForm {...options} />
    </FreshOnVisit>
  );
}

export default function NewCoachPage() {
  return (
    <RuntimePage kind="coach-form">
      <NewCoachContent />
    </RuntimePage>
  );
}
