import { describe, expect, it } from "vitest";

import { buildOrderNextStep } from "@/lib/clothing/orderNextStep";
import type {
  ClothingInventoryLotWithDetails,
  ClothingOrderLineWithProduct,
  ClothingProduct,
} from "@/lib/types/db";

const product = (category: ClothingProduct["category"]) => ({ category }) as ClothingProduct;

const line = (id: string, ordered: number, received: number): ClothingOrderLineWithProduct =>
  ({
    id,
    order_id: "o1",
    product_id: `p-${id}`,
    size: "m",
    quantity_ordered: ordered,
    quantity_received: received,
    created_at: "2026-11-01",
    product: product("shirt_warmup"),
  }) as ClothingOrderLineWithProduct;

const lot = (
  id: string,
  patch: Partial<ClothingInventoryLotWithDetails> = {},
): ClothingInventoryLotWithDetails =>
  ({
    id,
    product_id: "p-a",
    size: "m",
    quantity: 2,
    status: "pending_storage",
    storage_location_id: null,
    source_order_id: "o1",
    source_line_id: "a",
    source_type: "order",
    notes: null,
    returned_from_serigraphy_at: null,
    jersey_number: null,
    stage: "blank",
    source_receipt_id: "r1",
    serigraphy_batch_id: null,
    created_at: "x",
    updated_at: "x",
    product: product("shirt_warmup"),
    location_path: null,
    ...patch,
  }) as ClothingInventoryLotWithDetails;

const receipt = (id: string, lines: { line_id: string; quantity: number }[], is_backfill = false) => ({
  id,
  is_backfill,
  lines,
});

const base = { orderId: "o1", plannedPending: 0, receipts: [], lots: [] };

describe("buildOrderNextStep", () => {
  it("en borrador propone enviarlo y cuenta unidades y líneas", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "draft",
      lines: [line("a", 2, 0), line("b", 1, 0)],
    });
    expect(step.finding.text).toBe("3 uds en 2 líneas");
    expect(step.primary).toEqual({ kind: "send", label: "Marcar como enviado" });
  });

  it("enviado sin llegadas: la acción es registrar la llegada", () => {
    const step = buildOrderNextStep({ ...base, status: "ordered", lines: [line("a", 5, 0)] });
    expect(step.primary?.kind).toBe("receive");
    expect(step.title).toBe("Esperando la primera llegada");
    expect(step.steps[0]).toMatchObject({ label: "Faltan 5 uds por llegar", done: false });
  });

  it("recibiendo: dice cuánto ha llegado y lo que hay que hacer con ello", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "partially_received",
      lines: [line("a", 23, 10)],
      receipts: [receipt("r1", [{ line_id: "a", quantity: 10 }])],
      lots: [lot("l1", { quantity: 10 })],
    });
    expect(step.finding.text).toBe("Han llegado 10 de 23 · faltan 13");
    expect(step.primary?.kind).toBe("receive");
    expect(step.steps.map((s) => s.label)).toEqual([
      "Faltan 13 uds por llegar",
      "10 uds sin personalizar",
      "10 uds por ubicar",
    ]);
  });

  it("lo anotado con el sistema anterior es una revisión, no el botón principal", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "partially_received",
      lines: [line("a", 8, 2)],
    });
    expect(step.primary?.kind).toBe("receive");
    expect(step.steps[0]?.label).toContain("revisar si ya están en el almacén");
    expect(step.finding.tone).toBe("warn");
  });

  it("recibido: el botón principal es el primer paso pendiente del stock", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "received",
      lines: [line("a", 4, 4)],
      receipts: [receipt("r1", [{ line_id: "a", quantity: 4 }])],
      lots: [lot("l1", { quantity: 4 })],
    });
    expect(step.primary).toEqual({
      kind: "link",
      label: "Enviar a serigrafía (4)",
      href: "/admin/ropa/serigrafia?order=o1",
    });
  });

  it("dado por recibido con faltantes lo avisa y no ofrece registrar llegadas", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "received",
      receivingClosed: true,
      lines: [line("a", 4, 3)],
      receipts: [receipt("r1", [{ line_id: "a", quantity: 3 }])],
      lots: [lot("l1", { quantity: 3, stage: "ready", status: "stored" })],
    });
    expect(step.primary).toBeNull();
    expect(step.finding).toEqual({ text: "Dado por recibido · 1 ud no llegaron", tone: "warn" });
  });

  it("lo que está en serigrafía no cuenta como pendiente de ubicar", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "received",
      lines: [line("a", 2, 2)],
      receipts: [receipt("r1", [{ line_id: "a", quantity: 2 }])],
      lots: [lot("l1", { stage: "at_serigraphy", serigraphy_batch_id: "b1" })],
    });
    expect(step.flow.toStore).toBe(0);
    expect(step.steps.map((s) => s.label)).toContain("2 uds en serigrafía");
  });

  it("propone las entregas previstas cuando ya hay prendas listas", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "received",
      plannedPending: 3,
      lines: [line("a", 2, 2)],
      receipts: [receipt("r1", [{ line_id: "a", quantity: 2 }])],
      lots: [lot("l1", { stage: "ready", status: "stored" })],
    });
    expect(step.primary).toMatchObject({ kind: "link", label: "Registrar entregas" });
  });

  it("todo preparado: sin acción principal", () => {
    const step = buildOrderNextStep({
      ...base,
      status: "received",
      lines: [line("a", 2, 2)],
      receipts: [receipt("r1", [{ line_id: "a", quantity: 2 }])],
      lots: [lot("l1", { stage: "ready", status: "stored" })],
    });
    expect(step.primary).toBeNull();
    expect(step.title).toBe("Pedido al día");
  });
});
