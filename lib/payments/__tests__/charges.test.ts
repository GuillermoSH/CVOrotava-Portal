import { describe, expect, it } from "vitest";

import { chargeCode, chargeIdOf, isChargeCode, sameChargeLabel } from "@/lib/payments/charges";
import { computeObligations } from "@/lib/payments/fees";

const code = chargeCode("3f2b8c1e-9a4d-4e6f-b0a1-2c3d4e5f6a7b");
const socks = { code, label: "Calcetines", amount: 10, due_date: null };

const compute = (extra: Partial<Parameters<typeof computeObligations>[0]> = {}) =>
  computeObligations({
    season: "2026-27",
    audience: null,
    paysExtendedMonthly: false,
    lines: [],
    payments: [],
    today: new Date(2026, 11, 10),
    charges: [socks],
    ...extra,
  });

describe("cobros a grupos", () => {
  it("genera un código que cabe en fee_code y se reconoce", () => {
    expect(code.length).toBeLessThanOrEqual(60);
    expect(isChargeCode(code)).toBe(true);
    expect(isChargeCode("matricula")).toBe(false);
  });

  it("recupera el uuid y reconoce el mismo concepto", () => {
    expect(chargeIdOf(code)).toBe("3f2b8c1e-9a4d-4e6f-b0a1-2c3d4e5f6a7b");
    expect(sameChargeLabel("Calcetines HUMMEL", "  calcetines  hummel ")).toBe(true);
    expect(sameChargeLabel("Calcetines", "Calcetines 2")).toBe(false);
  });

  it("queda pendiente aunque el jugador no tenga tarifa", () => {
    expect(compute()).toMatchObject([{ label: "Calcetines", remaining: 10, overdue: true }]);
  });

  it("se cierra con un pago de su código y se puede anular", () => {
    const payments = [{ amount: 10, status: "paid", fee_code: code, billing_month: null }];
    expect(compute({ payments })[0]?.remaining).toBe(0);

    const waivers = [{ fee_code: code, billing_month: 0, amount: 4 }];
    expect(compute({ waivers })[0]?.remaining).toBe(6);
  });

  it("con fecha límite no vence hasta el día 10 de ese mes", () => {
    expect(compute({ charges: [{ ...socks, due_date: "2027-01-31" }] })[0]?.overdue).toBe(false);
  });
});

describe("cobros de más justificados", () => {
  const paid = (amount: number) => [
    { amount, status: "paid", fee_code: code, billing_month: null },
  ];
  const justifications = [{ fee_code: code, billing_month: 0, amount: 5, reason: "Cambio de cuota" }];

  it("sube la cuota hasta lo cobrado y deja de sobrar", () => {
    const [o] = compute({ payments: paid(15), justifications });
    expect(o).toMatchObject({ due: 15, paid: 15, remaining: 0, justified: 5 });
  });

  it("no crea deuda si se anula el cobro", () => {
    const [o] = compute({ payments: [], justifications });
    expect(o).toMatchObject({ due: 10, remaining: 10 });
    expect(o?.justified).toBeUndefined();
  });
});
