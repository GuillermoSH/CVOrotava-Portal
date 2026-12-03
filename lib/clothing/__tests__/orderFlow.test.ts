import { describe, expect, it } from "vitest";

import {
  buildReceiptLines,
  receiptUndoBlocker,
  summarizeOrderFlow,
  unstockedByLine,
  type FlowLot,
} from "@/lib/clothing/orderFlow";

const lot = (patch: Partial<FlowLot> = {}): FlowLot => ({
  quantity: 1,
  stage: "blank",
  status: "pending_storage",
  jersey_number: null,
  serigraphy_batch_id: null,
  source_receipt_id: "r1",
  source_line_id: "a",
  ...patch,
});

describe("unstockedByLine", () => {
  it("lo anotado antes de las llegadas queda pendiente hasta pasarlo al stock", () => {
    const lines = [
      { id: "a", quantity_ordered: 23, quantity_received: 10 },
      { id: "b", quantity_ordered: 8, quantity_received: 0 },
    ];
    expect([...unstockedByLine(lines, [])]).toEqual([["a", 10]]);

    const backfilled = [{ id: "r0", is_backfill: true, lines: [{ line_id: "a", quantity: 10 }] }];
    expect(unstockedByLine(lines, backfilled).size).toBe(0);
  });

  it("las llegadas nuevas suman a lo recibido y no dejan hueco", () => {
    const lines = [{ id: "a", quantity_ordered: 23, quantity_received: 12 }];
    const receipts = [
      { id: "r0", is_backfill: true, lines: [{ line_id: "a", quantity: 10 }] },
      { id: "r1", is_backfill: false, lines: [{ line_id: "a", quantity: 2 }] },
    ];
    expect(unstockedByLine(lines, receipts).size).toBe(0);
  });
});

describe("summarizeOrderFlow", () => {
  it("reparte lo recibido por fases y calcula lo que salió", () => {
    const flow = summarizeOrderFlow(
      [
        { id: "a", quantity_ordered: 23, quantity_received: 10 },
        { id: "b", quantity_ordered: 8, quantity_received: 2 },
      ],
      [
        {
          id: "r1",
          is_backfill: false,
          lines: [
            { line_id: "a", quantity: 10 },
            { line_id: "b", quantity: 2 },
          ],
        },
      ],
      [
        lot({ quantity: 4 }),
        lot({ quantity: 3, stage: "at_serigraphy", serigraphy_batch_id: "s1" }),
        lot({ quantity: 2, stage: "ready", status: "stored", source_line_id: "b" }),
      ],
    );
    expect(flow).toMatchObject({
      ordered: 31,
      received: 12,
      missing: 19,
      blank: 4,
      atSerigraphy: 3,
      ready: 2,
      toStore: 4,
      out: 3,
      unstocked: 0,
    });
  });

  it("no da faltantes negativos cuando llega de más", () => {
    const flow = summarizeOrderFlow(
      [
        { id: "a", quantity_ordered: 2, quantity_received: 3 },
        { id: "b", quantity_ordered: 2, quantity_received: 0 },
      ],
      [],
      [],
    );
    expect(flow.missing).toBe(2);
    expect(flow.excess).toBe(1);
  });
});

describe("receiptUndoBlocker", () => {
  const receipt = { id: "r1", is_backfill: false, lines: [{ line_id: "a", quantity: 3 }] };

  it("permite deshacer si el stock de la llegada sigue intacto", () => {
    expect(receiptUndoBlocker(receipt, [lot({ quantity: 3 })])).toBeNull();
  });

  it("bloquea si algo se ubicó, se numeró o fue a serigrafía", () => {
    expect(receiptUndoBlocker(receipt, [lot({ quantity: 3, status: "stored" })])).toMatch(/trabajado/);
    expect(receiptUndoBlocker(receipt, [lot({ quantity: 3, jersey_number: 7 })])).toMatch(/trabajado/);
    expect(
      receiptUndoBlocker(receipt, [lot({ quantity: 3, stage: "at_serigraphy", serigraphy_batch_id: "s" })]),
    ).toMatch(/trabajado/);
  });

  it("bloquea si salieron unidades", () => {
    expect(receiptUndoBlocker(receipt, [lot({ quantity: 2 })])).toMatch(/entregado/);
  });
});

describe("buildReceiptLines", () => {
  const lines = [
    { id: "a", quantity_ordered: 23, quantity_received: 10 },
    { id: "b", quantity_ordered: 8, quantity_received: 0 },
    { id: "c", quantity_ordered: 4, quantity_received: 0 },
  ];

  it("descarta vacíos y ceros y suma las unidades", () => {
    expect(buildReceiptLines(lines, { a: 3, b: 0, c: undefined })).toEqual({
      items: [{ line_id: "a", quantity: 3 }],
      units: 3,
      overLines: 0,
    });
  });

  it("cuenta las líneas que superan lo pedido", () => {
    expect(buildReceiptLines(lines, { a: 14, c: 1 }).overLines).toBe(1);
  });
});
