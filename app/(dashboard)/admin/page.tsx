import Link from "next/link";

import { buttonClassName } from "@/components/club/Button";
import { HomeKpiStrip } from "@/components/dashboard/HomeKpiStrip";
import { HomePending } from "@/components/dashboard/HomePending";
import { HomeTasks } from "@/components/dashboard/HomeTasks";
import { HomeWhatsappTasks } from "@/components/dashboard/HomeWhatsappTasks";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { requirePortalRole } from "@/lib/auth/portal-access";
import { appRoutes } from "@/lib/constants";
import { getClothingHubKpis } from "@/lib/clothing/snapshots";
import { buildPendingGroups, summarizeRoster } from "@/lib/dashboard/pending";
import { loadDailyWhatsappTasks, loadPaymentsDashboard } from "@/lib/payments/load";
import { localDateKey } from "@/lib/payments/reminders/whatsapp-tasks";
import { getRosterDb } from "@/lib/roster/repository/client";
import { getRosterSnapshot } from "@/lib/roster/snapshots";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { listTasks } from "@/lib/tasks/repository";

/**
 * Inicio: solo lo pendiente en toda la app. El control del dinero (cifras, gráficos, cobros) vive
 * en /admin/pagos/control; aquí los pagos entran únicamente como filas de «Por hacer».
 */
async function AdminDashboardContent() {
  const role = await requirePortalRole();
  const canSeePayments = role === "admin" || role === "manager";

  const today = new Date();
  const [clothingKpis, payments, roster, whatsapp, tasks, auth] = await Promise.all([
    getClothingHubKpis(),
    canSeePayments ? loadPaymentsDashboard(today) : null,
    getRosterSnapshot(),
    canSeePayments ? loadDailyWhatsappTasks(today) : null,
    canSeePayments ? listTasks(createServiceRoleClient(), { doneLimit: 0 }) : [],
    canSeePayments ? getRosterDb().then((db) => db.auth.getUser()) : null,
  ]);
  const playerNames = new Map(roster.players.map((p) => [p.id, p.full_name]));

  const rosterSummary = summarizeRoster(roster.players);
  const groups = buildPendingGroups({
    players: roster.players,
    payments,
    clothing: {
      openOrders: clothingKpis.openOrders,
      pendingStorageLots: clothingKpis.pendingStorageLots,
      pendingStorageUnits: clothingKpis.pendingStorageUnits,
    },
  });

  // La línea bajo el título es lo más importante de hoy, no una descripción de la pantalla.
  const headline = [
    payments && payments.overduePlayers > 0
      ? `${payments.overduePlayers} jugadores con pagos vencidos`
      : null,
    rosterSummary.incomplete > 0 ? `${rosterSummary.incomplete} altas por completar` : null,
    clothingKpis.openOrders > 0
      ? `${clothingKpis.openOrders} ${clothingKpis.openOrders === 1 ? "pedido de ropa abierto" : "pedidos de ropa abiertos"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <DashboardPage
      subtitle={headline || "Todo al día."}
      actions={
        canSeePayments ? (
          <>
            <Link href={appRoutes.payments.control} className={buttonClassName({ variant: "secondary" })}>
              Control económico
            </Link>
            <Link href={appRoutes.payments.list} className={buttonClassName({ variant: "primary" })}>
              Registrar pago
            </Link>
          </>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <HomeKpiStrip
          payments={null}
          roster={rosterSummary}
          clothing={{
            storedUnits: clothingKpis.storedUnits,
            pendingStorageUnits: clothingKpis.pendingStorageUnits,
            openOrders: clothingKpis.openOrders,
          }}
        />
        {canSeePayments ? (
          <HomeTasks
            tasks={tasks}
            playerNames={playerNames}
            today={localDateKey(today)}
            currentUserId={auth?.data.user?.id ?? null}
            isAdmin={role === "admin"}
          />
        ) : null}
        {whatsapp ? (
          <HomeWhatsappTasks
            tasks={whatsapp.tasks}
            eligible={whatsapp.eligible}
            available={whatsapp.available}
          />
        ) : null}
        <HomePending groups={groups} startTurn={4} />
      </div>
    </DashboardPage>
  );
}

export default function AdminDashboardPage() {
  return (
    <RuntimePage kind="admin">
      <AdminDashboardContent />
    </RuntimePage>
  );
}
