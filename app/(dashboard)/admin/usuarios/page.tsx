import { AccountList } from "@/components/accounts/AccountList";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { listAccounts } from "@/lib/accounts/repository";
import { coachIdsByPlayerId } from "@/lib/coaches/person-link";
import { listCoaches } from "@/lib/coaches/repository";
import { requireRosterAdminAccess } from "@/lib/roster/auth";
import { createClient } from "@/lib/supabase/server";
import { getRosterDb } from "@/lib/roster/repository/client";
import { listActivePlayers } from "@/lib/roster/repository/players";

async function AccountsContent() {
  await requireRosterAdminAccess();
  const [db, supabase] = await Promise.all([getRosterDb(), createClient()]);
  const [{ data: claims }, accounts, players, coaches, coachByPlayer] = await Promise.all([
    supabase.auth.getClaims(),
    listAccounts(),
    listActivePlayers(db),
    listCoaches(),
    coachIdsByPlayerId(),
  ]);
  const playerByCoach = new Map([...coachByPlayer].map(([player, coach]) => [coach, player]));

  return (
    <AccountList
      accounts={accounts}
      currentUserId={claims?.claims?.sub ?? null}
      players={players.map((p) => ({
        id: p.id,
        name: p.full_name,
        otherId: coachByPlayer.get(p.id) ?? null,
      }))}
      coaches={coaches.map((c) => ({
        id: c.id,
        name: `${c.first_name} ${c.last_name}`,
        otherId: playerByCoach.get(c.id) ?? null,
      }))}
    />
  );
}

export default function AccountsPage() {
  return (
    <RuntimePage kind="accounts">
      <AccountsContent />
    </RuntimePage>
  );
}
