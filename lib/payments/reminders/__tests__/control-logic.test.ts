import { describe, expect, it } from "vitest";

import {
  describeDelivery,
  findBounceAlerts,
  groupEmailsByRun,
  groupLogByEmail,
  nextReminder,
  type LogRow,
} from "@/lib/payments/reminders/control-logic";

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

describe("nextReminder", () => {
  it("atrasado sin aviso previo: en el próximo pase", () => {
    expect(nextReminder({ today: d(2026, 11, 12), hasLate: true, lastLateSent: null, avisoSentThisMonth: false })).toEqual({
      kind: "atrasado",
      on: "2026-11-12",
    });
  });

  it("atrasado: 7 días después del último", () => {
    expect(
      nextReminder({ today: d(2026, 11, 12), hasLate: true, lastLateSent: "2026-11-10", avisoSentThisMonth: false }),
    ).toEqual({ kind: "atrasado", on: "2026-11-17" });
  });

  it("atrasado ya vencido el plazo de 7 días: hoy", () => {
    expect(
      nextReminder({ today: d(2026, 11, 20), hasLate: true, lastLateSent: "2026-11-10", avisoSentThisMonth: false }).on,
    ).toBe("2026-11-20");
  });

  it("antes del día 10 el aviso toca el día 10", () => {
    expect(nextReminder({ today: d(2026, 11, 4), hasLate: false, lastLateSent: null, avisoSentThisMonth: false })).toEqual({
      kind: "aviso",
      on: "2026-11-10",
    });
  });

  it("desde el 10 sin aviso este mes: hoy; con aviso hecho: último aviso a fin de mes", () => {
    expect(nextReminder({ today: d(2026, 11, 12), hasLate: false, lastLateSent: null, avisoSentThisMonth: false }).kind).toBe(
      "aviso",
    );
    expect(nextReminder({ today: d(2026, 11, 12), hasLate: false, lastLateSent: null, avisoSentThisMonth: true })).toEqual({
      kind: "ultimo_aviso",
      on: "2026-11-30",
    });
  });
});

describe("groupLogByEmail", () => {
  const base = {
    kind: "aviso" as const,
    sent_on: "2026-11-10",
    recipients: ["a@x.com"],
    total: 30,
    status: "sent" as const,
    error: null,
    delivery_status: null,
    created_at: "2026-11-10T19:00:00Z",
  };
  const rows: LogRow[] = [
    { ...base, id: "1", player_id: "p1", player_name: "Ana", provider_id: "re_1" },
    { ...base, id: "2", player_id: "p2", player_name: "Luis", provider_id: "re_1" },
    { ...base, id: "3", player_id: "p3", player_name: "Eva", provider_id: "re_2", created_at: "2026-11-10T19:01:00Z" },
  ];

  it("junta las filas de un mismo correo y suma el total", () => {
    const out = groupLogByEmail(rows);
    expect(out).toHaveLength(2);
    const combined = out.find((e) => e.key === "re_1");
    expect(combined?.players).toEqual(["Ana", "Luis"]);
    expect(combined?.total).toBe(60);
  });

  it("ordena lo más reciente primero", () => {
    expect(groupLogByEmail(rows)[0].key).toBe("re_2");
  });
});

describe("describeDelivery", () => {
  it("clasifica los estados de Resend", () => {
    expect(describeDelivery("delivered").tone).toBe("ok");
    expect(describeDelivery("bounced").tone).toBe("bad");
    expect(describeDelivery("delivery_delayed").tone).toBe("pending");
    expect(describeDelivery(null).label).toBe("Sin comprobar");
  });
});

describe("groupEmailsByRun / findBounceAlerts", () => {
  const row = (over: Partial<LogRow>): LogRow => ({
    id: "r",
    player_id: "p1",
    player_name: "Jugador Uno",
    kind: "aviso",
    sent_on: "2026-11-10",
    recipients: ["familia@example.com"],
    total: 25,
    status: "sent",
    provider_id: null,
    error: null,
    delivery_status: "delivered",
    created_at: "2026-11-10T08:00:00Z",
    ...over,
  });

  it("agrupa por día y cuenta entregados, rebotados y sin comprobar", () => {
    const log = groupLogByEmail([
      row({ id: "a", provider_id: "x1" }),
      row({ id: "b", player_id: "p2", provider_id: "x2", delivery_status: "bounced", created_at: "2026-11-10T08:01:00Z" }),
      row({ id: "c", player_id: "p3", provider_id: "x3", delivery_status: null, sent_on: "2026-11-17", created_at: "2026-11-17T08:00:00Z" }),
    ]);
    const runs = groupEmailsByRun(log);
    expect(runs.map((r) => r.sentOn)).toEqual(["2026-11-17", "2026-11-10"]);
    expect(runs[1].counts).toEqual({ delivered: 1, bad: 1, pending: 0, failed: 0 });
    expect(runs[1].startedAt).toBe("2026-11-10T08:00:00Z");
  });

  it("solo avisa si el último correo del jugador no llegó", () => {
    const rows = [
      row({ id: "a", delivery_status: "bounced" }),
      row({ id: "b", delivery_status: "delivered", sent_on: "2026-11-17", created_at: "2026-11-17T08:00:00Z" }),
      row({ id: "c", player_id: "p2", player_name: "Jugador Dos", delivery_status: "bounced" }),
    ];
    const alerts = findBounceAlerts(rows, new Map([["p2", ["familia@example.com"]]]));
    expect(alerts.map((a) => a.playerId)).toEqual(["p2"]);
    expect(alerts[0].fixed).toBe(false);
  });

  it("marca como corregido si la familia ya tiene otro correo", () => {
    const alerts = findBounceAlerts(
      [row({ status: "failed", delivery_status: null, error: "Dirección no válida" })],
      new Map([["p1", ["nuevo@example.com"]]]),
    );
    expect(alerts[0]).toMatchObject({ fixed: true, reason: "Dirección no válida" });
  });
});
