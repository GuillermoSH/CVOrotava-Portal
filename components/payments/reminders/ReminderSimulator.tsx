"use client";

import { useMemo, useState, useTransition } from "react";

import { Badge } from "@/components/club/Badge";
import { Button } from "@/components/club/Button";
import { Input } from "@/components/club/Input";
import {
  previewRemindersAction,
  sendTestReminderAction,
} from "@/lib/actions/payments/reminders";
import {
  REMINDER_KIND_LABELS,
  renderReminderEmail,
  renderReminderGroupEmail,
} from "@/lib/payments/reminders/email";
import { groupByDestination, type ReminderKind } from "@/lib/payments/reminders/plan";
import type { PlannedReminder } from "@/lib/payments/reminders/run";
import { appToast } from "@/lib/toast";
import { FoldHeaderContent, foldCardClass, foldHeaderClass } from "@/components/shared/FoldCard";

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

const KIND_BADGE: Record<ReminderKind, "secondary" | "info" | "warning"> = {
  aviso: "secondary",
  ultimo_aviso: "info",
  atrasado: "warning",
};

type Status = {
  emailConfigured: boolean;
  enabled: boolean;
  testTo: string | null;
  cronConfigured: boolean;
  /** Correos enviados hoy frente al tope diario del proveedor. */
  quota?: { sentToday: number; limit: number };
};

function dateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Atajos relativos al mes de la fecha elegida: día 10, último día y el día 1 del siguiente. */
function shortcuts(current: string) {
  const [y, m] = current.split("-").map(Number);
  return [
    { label: "Día 10", value: dateKey(new Date(y, m - 1, 10)) },
    { label: "Último día", value: dateKey(new Date(y, m, 0)) },
    { label: "Día 1 siguiente", value: dateKey(new Date(y, m, 1)) },
  ];
}

function StatusNotes({ status }: { status: Status }) {
  const notes: { text: string; tone: "ok" | "warn" }[] = [
    status.emailConfigured
      ? { text: "Correo de envío configurado.", tone: "ok" }
      : { text: "Falta configurar el correo de envío: no sale ningún aviso.", tone: "warn" },
    status.enabled
      ? { text: "Envío automático activado.", tone: "ok" }
      : { text: "Envío automático desactivado: no sale nada hasta activarlo.", tone: "warn" },
    status.testTo
      ? { text: `Modo prueba: todo envío se redirige a ${status.testTo}.`, tone: "warn" }
      : { text: "Los envíos van a las familias (sin modo prueba).", tone: "ok" },
    status.cronConfigured
      ? { text: "Envío diario programado.", tone: "ok" }
      : { text: "El envío diario no está programado.", tone: "warn" },
  ];
  if (status.quota) {
    notes.push({
      text: `Hoy ${status.quota.sentToday} de ${status.quota.limit} correos del tope diario.`,
      tone: status.quota.sentToday >= status.quota.limit ? "warn" : "ok",
    });
  }

  return (
    <ul className="flex flex-col gap-1 text-sm">
      {notes.map((n) => (
        <li key={n.text} className={n.tone === "warn" ? "text-foreground" : "text-muted-foreground"}>
          <span aria-hidden>{n.tone === "warn" ? "⚠ " : "✓ "}</span>
          {n.text}
        </li>
      ))}
    </ul>
  );
}

export type ReminderStatus = Status;

/**
 * Configuración de envío y simulación de un día (qué correos saldrían, con vista previa).
 * Plegado por defecto: solo calcula al abrirlo.
 */
export function ReminderSimulator({
  today,
  instructions,
  status,
}: {
  today: string;
  instructions: string;
  status: Status;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [date, setDate] = useState(today);
  const [plans, setPlans] = useState<PlannedReminder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, startLoad] = useTransition();
  const [sending, startSend] = useTransition();

  const selected = plans.find((p) => p.playerId === selectedId) ?? null;
  const noEmail = plans.filter((p) => p.recipients.length === 0).length;
  const counts = useMemo(() => {
    const out: Record<ReminderKind, number> = { aviso: 0, ultimo_aviso: 0, atrasado: 0 };
    for (const p of plans) out[p.kind] += 1;
    return out;
  }, [plans]);

  // Los jugadores con el mismo destino salen juntos en un solo correo, como en el envío real.
  const groups = useMemo(() => groupByDestination(plans), [plans]);
  const groupByPlayer = useMemo(() => {
    const map = new Map<string, (typeof groups)[number]>();
    for (const g of groups) for (const p of g.plans) map.set(p.playerId, g);
    return map;
  }, [groups]);
  const groupOf = (playerId: string) => groupByPlayer.get(playerId) ?? null;

  const email = useMemo(() => {
    if (!selected) return null;
    const options = { instructions, logoUrl: `${typeof window === "undefined" ? "" : window.location.origin}/logo/email-logo-white.png` };
    const group = groupByPlayer.get(selected.playerId);
    if (group) return renderReminderGroupEmail(group, options);
    return renderReminderEmail({
      kind: selected.kind,
      playerName: selected.playerName,
      items: selected.items,
      total: selected.total,
      ...options,
    });
  }, [selected, groupByPlayer, instructions]);

  function load(next: string) {
    setDate(next);
    setSelectedId(null);
    startLoad(async () => {
      const result = await previewRemindersAction(next);
      if (!result.ok) {
        appToast.error("No se pudo calcular", result.error);
        return;
      }
      setPlans(result.plans);
      setLoaded(true);
    });
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !loaded) load(date);
  }

  function sendTest() {
    if (!selected) return;
    startSend(async () => {
      const result = await sendTestReminderAction({ date, playerId: selected.playerId });
      if (result.ok) appToast.success("Prueba enviada", `Revisa ${result.to}`);
      else appToast.error("No se pudo enviar la prueba", result.error);
    });
  }

  const warnings =
    Number(!status.emailConfigured) + Number(!status.enabled) + Number(Boolean(status.testTo)) +
    Number(!status.cronConfigured) + Number(!instructions);

  return (
    <section className={foldCardClass}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="reminders-simulator-panel"
        className={foldHeaderClass}
      >
        <FoldHeaderContent
          open={open}
          title="Configuración y simulación"
          summary={
            warnings > 0
              ? `${warnings} aviso${warnings === 1 ? "" : "s"} de configuración`
              : "Todo configurado · simula qué correos saldrían un día concreto"
          }
        />
      </button>
      {open ? (
        <div id="reminders-simulator-panel" className="flex flex-col gap-5 border-t border-[var(--club-border)] px-3.5 py-4">
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">Estado del envío</h3>
            <StatusNotes status={status} />
            {!instructions ? (
              <p className="text-sm text-foreground">
                <span aria-hidden>⚠ </span>
                Faltan las instrucciones de pago: los correos salen sin el bloque «Cómo pagar».
              </p>
            ) : null}
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground">Simular un día</h3>
            <p className="text-sm text-muted-foreground">
              Elige una fecha y verás qué avisos saldrían ese día con los pagos actuales, sin enviar
              nada. En la simulación no se tiene en cuenta lo ya enviado.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                className="min-h-11 w-auto"
                value={date}
                onChange={(e) => e.target.value && load(e.target.value)}
                aria-label="Fecha simulada"
              />
              {shortcuts(date).map((s) => (
                <Button
                  key={s.label}
                  type="button"
                  variant="secondary"
                  className="min-h-10"
                  onClick={() => load(s.value)}
                >
                  {s.label}
                </Button>
              ))}
              <Button
                type="button"
                variant="secondary"
                className="min-h-10"
                onClick={() => load(today)}
              >
                Hoy
              </Button>
            </div>
          </section>

          <section className="flex flex-col gap-2" aria-busy={loading}>
            <p className="text-sm text-muted-foreground">
              {loading && !loaded
                ? "Calculando…"
                : plans.length === 0
                ? "Ese día no sale ningún aviso."
                : `${plans.length} aviso${plans.length === 1 ? "" : "s"} en ${groups.length} correo${groups.length === 1 ? "" : "s"} · ${counts.aviso} día 10 · ${counts.ultimo_aviso} fin de mes · ${counts.atrasado} atrasados · ${noEmail} sin correo`}
            </p>

            {plans.length > 0 ? (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <ul className="flex max-h-[32rem] flex-col gap-1 overflow-y-auto rounded-lg border border-[var(--club-border)] p-1">
                  {plans.map((p) => (
                    <li key={p.playerId}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(p.playerId)}
                        aria-pressed={p.playerId === selectedId}
                        className={`flex w-full flex-col gap-1 rounded-md px-3 py-2 text-left transition-colors hover:bg-[var(--club-surface-2)] ${
                          p.playerId === selectedId ? "bg-[var(--club-surface-2)]" : ""
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground">{p.playerName}</span>
                          <span className="tabular-nums text-sm">{eur.format(p.total)}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant={KIND_BADGE[p.kind]}>{REMINDER_KIND_LABELS[p.kind]}</Badge>
                          {p.recipients.length === 0 ? (
                            <span className="text-foreground">Sin correo registrado</span>
                          ) : (
                            <span className="truncate">{p.recipients.join(", ")}</span>
                          )}
                          {(groupOf(p.playerId)?.plans.length ?? 1) > 1 ? (
                            <span className="text-foreground">
                              Junto con{" "}
                              {groupOf(p.playerId)
                                ?.plans.filter((o) => o.playerId !== p.playerId)
                                .map((o) => o.playerName)
                                .join(", ")}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="flex min-h-64 flex-col gap-2 rounded-lg border border-[var(--club-border)] p-3">
                  {email && selected ? (
                    <>
                      <p className="text-sm">
                        <span className="text-muted-foreground">Asunto: </span>
                        <span className="font-medium text-foreground">{email.subject}</span>
                      </p>
                      <iframe
                        title="Previsualización del correo"
                        srcDoc={email.html}
                        sandbox=""
                        className="min-h-96 w-full flex-1 rounded-md border border-[var(--club-border)] bg-[var(--club-surface-2)]"
                      />
                      <Button
                        type="button"
                        className="min-h-10 self-start"
                        disabled={sending || !status.emailConfigured}
                        onClick={sendTest}
                      >
                        {sending ? "Enviando…" : "Enviarme esta prueba"}
                      </Button>
                    </>
                  ) : (
                    <p className="m-auto text-sm text-muted-foreground">
                      Elige un jugador para ver el correo.
                    </p>
                  )}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </section>
  );
}
