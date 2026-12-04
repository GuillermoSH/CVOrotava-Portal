import { describe, expect, it } from "vitest";

import type { OwingPlayer } from "@/lib/payments/reminders/plan";
import {
  buildWhatsappReminder,
  normalizeWhatsappPhone,
  pickDailyWhatsappTasks,
  whatsappUrl,
} from "@/lib/payments/reminders/whatsapp-tasks";

function player(name: string, payments: number, opts: { late?: boolean; amount?: number } = {}): OwingPlayer {
  const amount = opts.amount ?? 25;
  const items = Array.from({ length: payments }, (_, i) => ({
    label: "Cuota mensual",
    month: 9 + i,
    remaining: amount,
    late: Boolean(opts.late),
  }));
  return {
    playerId: name,
    playerName: name,
    teamName: "Cadete",
    items,
    total: amount * payments,
    hasLate: Boolean(opts.late),
  };
}

describe("pickDailyWhatsappTasks", () => {
  const owing = [
    player("Ana", 1, { late: true }),
    player("Bea", 2),
    player("Carla", 3, { late: true }),
    player("Dani", 2, { late: true }),
    player("Eva", 4),
    player("Flor", 2, { amount: 40 }),
    player("Gema", 2),
  ];
  const today = new Date(2026, 11, 10, 9);
  const names = (list: OwingPlayer[]) => list.map((p) => p.playerName);

  it("sin avisos previos: los 3 más urgentes con 2 pagos o más", () => {
    const result = pickDailyWhatsappTasks(owing, today);
    expect(names(result.tasks)).toEqual(["Carla", "Dani", "Eva"]);
    expect(result.eligible).toBe(6);
    expect(result.available).toBe(6);
  });

  it("no repite a quien se avisó hace menos de 7 días; a los 7 vuelve", () => {
    const lastContacted = new Map([
      ["Carla", "2026-12-04"], // hace 6 días: fuera
      ["Dani", "2026-12-03"], // hace 7 días: vuelve
    ]);
    const result = pickDailyWhatsappTasks(owing, today, { lastContacted });
    expect(names(result.tasks)).not.toContain("Carla");
    // Primero quien nunca se avisó; Dani (ya avisado) queda detrás.
    expect(names(result.tasks)).toEqual(["Eva", "Flor", "Bea"]);
    expect(result.available).toBe(5);
  });

  it("los avisados hoy se quedan marcados y ocupan su hueco", () => {
    const lastContacted = new Map([["Carla", "2026-12-10"]]);
    const result = pickDailyWhatsappTasks(owing, today, { lastContacted });
    expect(names(result.tasks)).toEqual(["Carla", "Dani", "Eva"]);
    expect([...result.doneIds]).toEqual(["Carla"]);
  });

  it("si ya se avisó a 3 hoy no aparecen otros", () => {
    const lastContacted = new Map([
      ["Carla", "2026-12-10"],
      ["Dani", "2026-12-10"],
      ["Eva", "2026-12-10"],
    ]);
    const result = pickDailyWhatsappTasks(owing, today, { lastContacted });
    expect(names(result.tasks)).toEqual(["Carla", "Dani", "Eva"]);
    expect(result.doneIds.size).toBe(3);
  });
});

describe("mensaje y enlace", () => {
  it("nombra al jugador, lista los pagos con el total y pide el comprobante", () => {
    const text = buildWhatsappReminder(player("Lucía Pérez", 2));
    expect(text).toContain("a Lucía Pérez le quedan pendientes los siguientes pagos: Cuota mensual (septiembre, octubre)");
    expect(text).toMatch(/total de 50,00\s€/);
    expect(text).toContain("comprobante");
    expect(text).toContain("del C.V. Orotava - Puerto de la Cruz porque");
    expect(text).not.toContain("IBAN");
  });

  it("normaliza teléfonos españoles e internacionales", () => {
    expect(normalizeWhatsappPhone("612 34 56 78")).toBe("34612345678");
    expect(normalizeWhatsappPhone("+34 612-345-678")).toBe("34612345678");
    expect(normalizeWhatsappPhone("0044 7700 900123")).toBe("447700900123");
    expect(normalizeWhatsappPhone("1234")).toBeNull();
    expect(normalizeWhatsappPhone(null)).toBeNull();
  });

  it("codifica el texto en la URL", () => {
    expect(whatsappUrl("34612345678", "Hola y adiós")).toBe("https://wa.me/34612345678?text=Hola%20y%20adi%C3%B3s");
  });
});
