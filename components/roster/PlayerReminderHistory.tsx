import { Mail } from "lucide-react";

import { Badge } from "@/components/club/Badge";
import { foldCardClass } from "@/components/shared/FoldCard";
import { WhatsAppGlyph } from "@/components/shared/WhatsAppGlyph";
import { describeDelivery } from "@/lib/payments/reminders/control-logic";
import { REMINDER_KIND_LABELS } from "@/lib/payments/reminders/email";
import type { ReminderKind } from "@/lib/payments/reminders/plan";
import { listPlayerReminderHistory } from "@/lib/payments/repository/whatsapp-contacts";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { cn } from "@/lib/utils";

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const dayFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });

function day(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayFormat.format(new Date(y, m - 1, d));
}

/** Avisos de pago que ha recibido el jugador: correos automáticos y WhatsApp marcados en el inicio. */
export async function PlayerReminderHistory({ playerId }: { playerId: string }) {
  const entries = await listPlayerReminderHistory(createServiceRoleClient(), playerId);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="player-reminders-title">
      <div>
        <h2 id="player-reminders-title" className="section-title">Avisos de pago</h2>
        <p className="text-sm text-muted-foreground">Correos automáticos y avisos por WhatsApp.</p>
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no se le ha avisado de ningún pago.</p>
      ) : (
        <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          {entries.map((e) => {
            const delivery = e.channel === "email" ? describeDelivery(e.deliveryStatus) : null;
            return (
              <li key={`${e.channel}-${e.at}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  {e.channel === "whatsapp" ? (
                    <WhatsAppGlyph className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span className="font-medium text-foreground">{day(e.on)}</span>
                  <span className="text-muted-foreground">
                    {e.channel === "whatsapp"
                      ? "WhatsApp"
                      : `Correo · ${REMINDER_KIND_LABELS[e.kind as ReminderKind] ?? e.kind}`}
                  </span>
                  {e.channel === "email" ? (
                    e.status === "failed" ? (
                      <Badge variant="destructive">No enviado</Badge>
                    ) : delivery && delivery.tone === "bad" ? (
                      <Badge variant="destructive">{delivery.label}</Badge>
                    ) : delivery && delivery.tone === "ok" ? (
                      <Badge variant="success">{delivery.label}</Badge>
                    ) : null
                  ) : null}
                </span>
                {e.total > 0 ? (
                  <span className="shrink-0 tabular-nums text-muted-foreground">{eur.format(e.total)}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
