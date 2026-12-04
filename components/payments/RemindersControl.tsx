import Link from "next/link";

import { Badge } from "@/components/club/Badge";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { RefreshDeliveryButton } from "@/components/payments/RefreshDeliveryButton";
import { ReminderSimulator, type ReminderStatus } from "@/components/payments/reminders/ReminderSimulator";
import { WhatsappList } from "@/components/payments/reminders/WhatsappList";
import { FoldCard, foldCardClass } from "@/components/shared/FoldCard";
import { appRoutes } from "@/lib/constants";
import {
  describeDelivery,
  type BounceAlert,
  type DeliveryTone,
  type SendRun,
} from "@/lib/payments/reminders/control-logic";
import type { DebtorControl, ReminderControl } from "@/lib/payments/reminders/control";
import { REMINDER_KIND_LABELS } from "@/lib/payments/reminders/email";
import type { ReminderKind } from "@/lib/payments/reminders/plan";
import { cn } from "@/lib/utils";

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const dayFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });
const runDayFormat = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Atlantic/Canary",
});
const dateTimeFormat = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Atlantic/Canary",
});

function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function day(key: string): string {
  return dayFormat.format(parseDay(key));
}

const TONE_BADGE: Record<DeliveryTone, "success" | "destructive" | "secondary"> = {
  ok: "success",
  bad: "destructive",
  pending: "secondary",
};

/** El rojo queda solo para lo que no llega; los tipos de aviso van en tonos neutros. */
const KIND_BADGE: Record<ReminderKind, "secondary" | "info" | "warning"> = {
  aviso: "secondary",
  ultimo_aviso: "info",
  atrasado: "warning",
};

function playerHref(id: string) {
  return appRoutes.players.detail(id);
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

const rowClass = "px-3.5 py-2.5 text-sm";
const wrapAnywhere = "[overflow-wrap:anywhere]";

/* ───────────── Correos que no llegan (urgente) ───────────── */

function Deliverability({ bounces, debtors }: { bounces: BounceAlert[]; debtors: DebtorControl[] }) {
  const open = bounces.filter((b) => !b.fixed);
  const fixed = bounces.filter((b) => b.fixed);
  const doubtful = debtors.filter((d) => d.emailProblem);
  const empty = bounces.length === 0 && doubtful.length === 0;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="reminders-bounces">
      <div>
        <h2 id="reminders-bounces" className="section-title flex items-center gap-2">
          Correos que no llegan
          {open.length > 0 ? <Badge variant="destructive">{open.length}</Badge> : null}
        </h2>
        <p className="text-sm text-muted-foreground">
          {empty
            ? "Todos los correos recientes han llegado."
            : "Corrige la dirección en la ficha del jugador; el siguiente aviso irá al correo nuevo."}
        </p>
      </div>

      {empty ? null : (
        <ul className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
          {[...open, ...fixed].map((b) => (
            <li key={b.playerId} className={cn(rowClass, "flex items-center justify-between gap-3")}>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{b.playerName}</span>
                  {b.fixed ? (
                    <Badge variant="secondary">Corregido</Badge>
                  ) : (
                    <Badge variant="destructive">{b.reason}</Badge>
                  )}
                </span>
                <span className={cn("block text-xs text-muted-foreground", wrapAnywhere)}>
                  {b.fixed
                    ? `Ahora ${b.currentRecipients.join(", ")} · le llegará en el próximo aviso`
                    : `${b.recipients.join(", ") || "sin dirección"} · ${day(b.sentOn)}`}
                </span>
              </span>
              {b.fixed ? null : (
                <Link
                  href={playerHref(b.playerId)}
                  className="shrink-0 text-sm font-medium text-brand hover:underline"
                >
                  Corregir
                </Link>
              )}
            </li>
          ))}
          {doubtful.map((d) => (
            <li key={`d-${d.playerId}`} className={cn(rowClass, "flex items-center justify-between gap-3")}>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{d.playerName}</span>
                  <Badge variant="warning">Parece mal escrito</Badge>
                </span>
                <span className={cn("block text-xs text-muted-foreground", wrapAnywhere)}>
                  {d.emailProblem?.email} · {d.emailProblem?.hint}
                </span>
              </span>
              <Link
                href={playerHref(d.playerId)}
                className="shrink-0 text-sm font-medium text-brand hover:underline"
              >
                Revisar
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────────── Envíos por pase ───────────── */

function Runs({ runs, hasDeliveryColumn }: { runs: SendRun[]; hasDeliveryColumn: boolean }) {
  if (runs.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no se ha enviado ningún aviso real.</p>;
  }
  return (
    <div className={cn(foldCardClass, "divide-y divide-[var(--club-border)]")}>
      {runs.map((run, i) => {
        const problems = run.counts.bad + run.counts.failed;
        return (
          <FoldCard
            key={run.sentOn}
            bare
            defaultOpen={i === 0}
            title={
              <span className="first-letter:uppercase">
                {runDayFormat.format(parseDay(run.sentOn))}
                <span className="font-normal text-muted-foreground"> · {timeFormat.format(new Date(run.startedAt))}</span>
              </span>
            }
            summary={
              [
                plural(run.emails.length, "correo", "correos"),
                run.counts.delivered ? `${run.counts.delivered} entregados` : null,
                run.counts.pending ? `${run.counts.pending} sin comprobar` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            }
            aside={problems > 0 ? <Badge variant="destructive">{plural(problems, "no llegó", "no llegaron")}</Badge> : null}
          >
            <ul className="divide-y divide-[var(--club-border)]">
              {run.emails.map((e) => {
                const delivery = describeDelivery(e.deliveryStatus);
                return (
                  <li key={e.key} className={cn(rowClass, "flex flex-col gap-1")}>
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{e.players.join(", ")}</span>
                      <span className="tabular-nums text-foreground">{eur.format(e.total)}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {e.kinds.map((k) => (
                        <Badge key={k} variant={KIND_BADGE[k]}>{REMINDER_KIND_LABELS[k]}</Badge>
                      ))}
                      {e.status === "failed" ? (
                        <Badge variant="destructive">No enviado</Badge>
                      ) : hasDeliveryColumn ? (
                        <Badge variant={TONE_BADGE[delivery.tone]}>{delivery.label}</Badge>
                      ) : null}
                      <span className={wrapAnywhere}>{e.recipients.join(", ")}</span>
                    </span>
                    {e.status === "failed" && e.error ? (
                      <span className="text-xs text-foreground">{e.error}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </FoldCard>
        );
      })}
    </div>
  );
}

/* ───────────── Más detalles ───────────── */

function NoEmail({ debtors }: { debtors: DebtorControl[] }) {
  const list = debtors
    .filter((d) => d.recipients.length === 0)
    .sort((a, b) => a.playerName.localeCompare(b.playerName, "es"));
  if (list.length === 0) return null;
  return (
    <FoldCard
      title={`Sin correo (${list.length})`}
      summary="No reciben avisos. Suelen ser altas sin terminar."
    >
      <ul className="divide-y divide-[var(--club-border)]">
        {list.map((d) => (
          <li key={d.playerId} className={cn(rowClass, "flex items-center justify-between gap-3")}>
            <span className="min-w-0">
              <Link href={playerHref(d.playerId)} className="font-medium text-foreground hover:underline">
                {d.playerName}
              </Link>
              <span className="block text-xs text-muted-foreground">{d.teamName ?? "Sin equipo"}</span>
            </span>
            <span className="tabular-nums text-muted-foreground">{eur.format(d.total)}</span>
          </li>
        ))}
      </ul>
    </FoldCard>
  );
}

function nextLabel(d: DebtorControl, today: string): string {
  if (d.recipients.length === 0) return "Sin correo";
  if (d.dueNow || d.next.on <= today) return "Próximo pase";
  return `${REMINDER_KIND_LABELS[d.next.kind]} · ${day(d.next.on)}`;
}

function Debtors({ control }: { control: ReminderControl }) {
  const sorted = [...control.debtors].sort(
    (a, b) => Number(b.hasLate) - Number(a.hasLate) || b.total - a.total,
  );
  const late = sorted.filter((d) => d.hasLate).length;
  return (
    <FoldCard
      title={`Deudores y siguiente aviso (${sorted.length})`}
      summary={late > 0 ? `${late} atrasados` : "Ninguno atrasado"}
    >
      {sorted.length === 0 ? (
        <p className={cn(rowClass, "text-muted-foreground")}>Nadie tiene pagos vencidos sin cobrar.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-[var(--club-border)]">
              <th className="px-3.5 py-2 font-medium">Jugador</th>
              <th className="px-3.5 py-2 text-right font-medium">Debe</th>
              <th className="hidden px-3.5 py-2 font-medium sm:table-cell">Último aviso</th>
              <th className="px-3.5 py-2 font-medium">Siguiente</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--club-border)]">
            {sorted.map((d) => {
              const delivery = d.lastSent?.deliveryStatus ? describeDelivery(d.lastSent.deliveryStatus) : null;
              return (
                <tr key={d.playerId}>
                  <td className="px-3.5 py-2">
                    <Link href={playerHref(d.playerId)} className="font-medium text-foreground hover:underline">
                      {d.playerName}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{d.teamName ?? "Sin equipo"}</span>
                  </td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    {eur.format(d.total)}
                    {d.hasLate ? (
                      <span className="mt-0.5 block">
                        <Badge variant="warning">Atrasado</Badge>
                      </span>
                    ) : null}
                  </td>
                  <td className="hidden px-3.5 py-2 sm:table-cell">
                    {d.lastSent ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge variant={KIND_BADGE[d.lastSent.kind]}>{REMINDER_KIND_LABELS[d.lastSent.kind]}</Badge>
                        <span className="text-muted-foreground">{day(d.lastSent.on)}</span>
                        {delivery ? <Badge variant={TONE_BADGE[delivery.tone]}>{delivery.label}</Badge> : null}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Ninguno todavía</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2 text-muted-foreground">{nextLabel(d, control.today)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </FoldCard>
  );
}

/* ───────────── Página ───────────── */

export function RemindersControl({
  control,
  instructions,
  status,
}: {
  control: ReminderControl;
  instructions: string;
  status: ReminderStatus;
}) {
  const dueNow = control.debtors.filter((d) => d.dueNow && d.recipients.length > 0).length;

  return (
    <DashboardPage
      className="flex flex-col gap-7"
      actions={control.hasDeliveryColumn ? <RefreshDeliveryButton /> : undefined}
    >
      {!control.hasDeliveryColumn ? (
        <p className="rounded-xl border border-[var(--club-border)] bg-[var(--club-surface)] px-3.5 py-3 text-sm text-foreground">
          Todavía no se puede saber si los correos llegan: falta un cambio en la base de datos{" "}
          <code className="text-xs text-muted-foreground">payment_reminders_delivery</code>.
        </p>
      ) : null}

      <Deliverability bounces={control.bounces} debtors={control.debtors} />

      <section className="flex flex-col gap-3" aria-labelledby="reminders-whatsapp">
        <div>
          <h2 id="reminders-whatsapp" className="section-title">Lista para WhatsApp</h2>
          <p className="text-sm text-muted-foreground">
            Quién debe qué a día de hoy, por equipos, para el grupo de entrenadores.
          </p>
        </div>
        <WhatsappList owing={control.owing} date={control.today} />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="reminders-runs">
        <div>
          <h2 id="reminders-runs" className="section-title">Envíos</h2>
          <p className="text-sm text-muted-foreground">
            Últimos 30 días.
            {control.lastRunAt ? ` Último envío: ${dateTimeFormat.format(new Date(control.lastRunAt))}.` : ""}
            {` Próximo pase: ${plural(dueNow, "familia", "familias")}.`}
          </p>
        </div>
        <Runs runs={control.runs} hasDeliveryColumn={control.hasDeliveryColumn} />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="reminders-more">
        <h2 id="reminders-more" className="section-title">Más detalles</h2>
        <NoEmail debtors={control.debtors} />
        <Debtors control={control} />
        <ReminderSimulator
          today={control.today}
          instructions={instructions}
          status={{ ...status, quota: control.quota }}
        />
      </section>
    </DashboardPage>
  );
}
