import { RemindersControl } from "@/components/payments/RemindersControl";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { requirePaymentsWriteAccess } from "@/lib/payments/auth";
import { getReminderConfig } from "@/lib/payments/reminders/config";
import { buildReminderControl } from "@/lib/payments/reminders/control";

// Consultar a Resend por muchos correos puede tardar: se deja el máximo del plan.
export const maxDuration = 60;

async function RemindersContent() {
  await requirePaymentsWriteAccess();

  const config = getReminderConfig();
  const control = await buildReminderControl();

  return (
    <RemindersControl
      control={control}
      instructions={config.instructions}
      status={{
        emailConfigured: config.emailConfigured,
        enabled: config.enabled,
        testTo: config.testTo,
        cronConfigured: Boolean(config.cronSecret),
      }}
    />
  );
}

export default function RemindersPage() {
  return (
    <RuntimePage kind="reminders">
      <RemindersContent />
    </RuntimePage>
  );
}
