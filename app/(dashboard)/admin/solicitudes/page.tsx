import { RuntimePage } from "@/components/shared/RuntimePage";
import { SignupsPageClient } from "@/components/signups/SignupsPageClient";
import { requireRosterWriteAccess } from "@/lib/roster/auth";
import { getRosterDb } from "@/lib/roster/repository/client";
import { canaryDateKey } from "@/lib/signup/format";
import { listSignups } from "@/lib/signup/repository";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

async function SignupsContent() {
  await requireRosterWriteAccess();
  const [signups, auth] = await Promise.all([
    listSignups(createServiceRoleClient()),
    getRosterDb().then((db) => db.auth.getUser()),
  ]);
  const now = new Date();

  return (
    <SignupsPageClient
      signups={signups}
      now={now.toISOString()}
      today={canaryDateKey(now)}
      currentUserId={auth.data.user?.id ?? null}
    />
  );
}

export default function SignupsPage() {
  return (
    <RuntimePage kind="accounts">
      <SignupsContent />
    </RuntimePage>
  );
}
