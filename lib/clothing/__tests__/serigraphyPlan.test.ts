import { describe, expect, it } from "vitest";

import {
  allocateBySize,
  chooseAll,
  groupLotsBySize,
  sizeKey,
  summarizeBatches,
  type PlanLot,
} from "@/lib/clothing/serigraphyPlan";

function lot(partial: Partial<PlanLot> & Pick<PlanLot, "id" | "size" | "quantity">): PlanLot {
  return {
    product_id: "p1",
    stage: "blank",
    serigraphy_batch_id: null,
    source_order_id: "o1",
    created_at: "2026-11-01T10:00:00Z",
    ...partial,
  };
}

describe("groupLotsBySize", () => {
  it("junta los lotes de la misma prenda y talla, con las tallas en orden de tienda", () => {
    const groups = groupLotsBySize([
      lot({ id: "a", size: "l", quantity: 2 }),
      lot({ id: "b", size: "s", quantity: 3 }),
      lot({ id: "c", size: "l", quantity: 4, created_at: "2026-10-01T10:00:00Z" }),
      lot({ id: "d", size: "m", quantity: 0 }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.units).toBe(9);
    expect(groups[0]!.sizes.map((row) => row.size)).toEqual(["s", "l"]);
    // El lote más antiguo va primero.
    expect(groups[0]!.sizes[1]!.lots.map((l) => l.id)).toEqual(["c", "a"]);
  });
});

describe("allocateBySize", () => {
  const groups = groupLotsBySize([
    lot({ id: "old", size: "m", quantity: 2, created_at: "2026-10-01T10:00:00Z" }),
    lot({ id: "new", size: "m", quantity: 5 }),
    lot({ id: "s", size: "s", quantity: 1 }),
  ]);

  it("reparte de lo más antiguo a lo más nuevo", () => {
    const { items, units } = allocateBySize(groups, { [sizeKey("p1", "m")]: 4 });
    expect(items).toEqual([
      { lot_id: "old", quantity: 2 },
      { lot_id: "new", quantity: 2 },
    ]);
    expect(units).toBe(4);
  });

  it("no pasa de lo disponible e ignora cantidades vacías", () => {
    const { items, units } = allocateBySize(groups, {
      [sizeKey("p1", "m")]: 50,
      [sizeKey("p1", "s")]: undefined,
    });
    expect(units).toBe(7);
    expect(items.map((item) => item.lot_id)).toEqual(["old", "new"]);
  });

  it("chooseAll elige todo lo disponible", () => {
    const { units } = allocateBySize(groups, chooseAll(groups));
    expect(units).toBe(8);
  });
});

describe("summarizeBatches", () => {
  it("separa lo que sigue fuera de lo que ha vuelto, con los pedidos de origen", () => {
    const batches = summarizeBatches([
      lot({ id: "a", size: "m", quantity: 3, stage: "at_serigraphy", serigraphy_batch_id: "b1" }),
      lot({ id: "b", size: "l", quantity: 2, stage: "ready", serigraphy_batch_id: "b1", source_order_id: "o2" }),
      lot({ id: "c", size: "l", quantity: 2, stage: "blank" }),
    ]);
    const b1 = batches.get("b1")!;
    expect(b1.out).toBe(3);
    expect(b1.back).toBe(2);
    expect(b1.outLots.map((l) => l.id)).toEqual(["a"]);
    expect(b1.orderIds).toEqual(["o1", "o2"]);
    expect(batches.size).toBe(1);
  });
});
