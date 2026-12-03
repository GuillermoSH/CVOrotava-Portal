import { sizeRank } from "@/lib/clothing/orderReceiving";
import type { ClothingLotStage } from "@/lib/types/db";

/** Lo mínimo de un lote para agrupar y repartir cantidades. */
export type PlanLot = {
  id: string;
  product_id: string;
  size: string;
  quantity: number;
  stage: ClothingLotStage;
  serigraphy_batch_id: string | null;
  source_order_id: string | null;
  created_at: string;
};

/** Una talla de una prenda: las unidades juntas de todos sus lotes. */
export type PlanSize<L extends PlanLot = PlanLot> = {
  key: string;
  size: string;
  units: number;
  lots: L[];
};

export type PlanGroup<L extends PlanLot = PlanLot> = {
  productId: string;
  units: number;
  sizes: PlanSize<L>[];
};

export function sizeKey(productId: string, size: string) {
  return `${productId}::${size}`;
}

/** Agrupa lotes por prenda y talla (tallas en orden de tienda; lotes del más antiguo al más nuevo). */
export function groupLotsBySize<L extends PlanLot>(lots: L[]): PlanGroup<L>[] {
  const byProduct = new Map<string, Map<string, L[]>>();
  for (const lot of lots) {
    if (lot.quantity <= 0) continue;
    const sizes = byProduct.get(lot.product_id) ?? new Map<string, L[]>();
    const list = sizes.get(lot.size) ?? [];
    list.push(lot);
    sizes.set(lot.size, list);
    byProduct.set(lot.product_id, sizes);
  }

  const groups: PlanGroup<L>[] = [];
  for (const [productId, sizes] of byProduct) {
    const sizeList: PlanSize<L>[] = [...sizes.entries()]
      .sort(([a], [b]) => sizeRank(a) - sizeRank(b))
      .map(([size, list]) => {
        const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
        return {
          key: sizeKey(productId, size),
          size,
          units: sorted.reduce((total, lot) => total + lot.quantity, 0),
          lots: sorted,
        };
      });
    groups.push({
      productId,
      units: sizeList.reduce((total, row) => total + row.units, 0),
      sizes: sizeList,
    });
  }
  return groups;
}

/**
 * Reparte las cantidades elegidas por talla entre sus lotes, del más antiguo al más nuevo.
 * Lo que supere lo disponible se ignora.
 */
export function allocateBySize(
  groups: PlanGroup[],
  chosen: Record<string, number | undefined>,
): { items: { lot_id: string; quantity: number }[]; units: number } {
  const items: { lot_id: string; quantity: number }[] = [];
  let units = 0;
  for (const group of groups) {
    for (const row of group.sizes) {
      let left = Math.min(Math.max(0, Math.trunc(chosen[row.key] ?? 0)), row.units);
      for (const lot of row.lots) {
        if (left <= 0) break;
        const take = Math.min(left, lot.quantity);
        items.push({ lot_id: lot.id, quantity: take });
        units += take;
        left -= take;
      }
    }
  }
  return { items, units };
}

/** Todo lo disponible de cada talla, para «Enviar todo» / «Ha vuelto todo». */
export function chooseAll(groups: PlanGroup[]): Record<string, number> {
  const chosen: Record<string, number> = {};
  for (const group of groups) {
    for (const row of group.sizes) chosen[row.key] = row.units;
  }
  return chosen;
}

export type BatchContents<L extends PlanLot = PlanLot> = {
  /** Unidades que siguen en serigrafía. */
  out: number;
  /** Unidades que ya han vuelto (en stock aún). */
  back: number;
  outLots: L[];
  orderIds: string[];
};

/** Qué hay de cada envío: lo que sigue fuera, lo que ha vuelto y de qué pedidos viene. */
export function summarizeBatches<L extends PlanLot>(lots: L[]): Map<string, BatchContents<L>> {
  const byBatch = new Map<string, BatchContents<L>>();
  for (const lot of lots) {
    if (!lot.serigraphy_batch_id || lot.quantity <= 0) continue;
    const entry = byBatch.get(lot.serigraphy_batch_id) ?? { out: 0, back: 0, outLots: [], orderIds: [] };
    if (lot.stage === "at_serigraphy") {
      entry.out += lot.quantity;
      entry.outLots.push(lot);
    } else {
      entry.back += lot.quantity;
    }
    if (lot.source_order_id && !entry.orderIds.includes(lot.source_order_id)) {
      entry.orderIds.push(lot.source_order_id);
    }
    byBatch.set(lot.serigraphy_batch_id, entry);
  }
  return byBatch;
}
