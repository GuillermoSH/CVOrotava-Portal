/**
 * Flujo de las unidades de un pedido, a partir de sus líneas, sus llegadas y el stock que
 * generaron: cuánto falta por llegar, en qué fase está lo que llegó y qué quedó anotado con el
 * sistema anterior sin pasar al stock. Lógica pura (sin base de datos) para poder probarla.
 */

export type FlowLine = {
  id: string;
  quantity_ordered: number;
  quantity_received: number;
};

export type FlowReceipt = {
  id: string;
  is_backfill: boolean;
  lines: readonly { line_id: string; quantity: number }[];
};

export type FlowLot = {
  quantity: number;
  stage: "blank" | "at_serigraphy" | "ready";
  status: "pending_storage" | "stored";
  jersey_number: number | null;
  serigraphy_batch_id: string | null;
  source_receipt_id: string | null;
  source_line_id: string | null;
};

export type OrderFlow = {
  ordered: number;
  received: number;
  /** Pedido y aún no llegado (nunca negativo por línea). */
  missing: number;
  /** Llegó más de lo pedido. */
  excess: number;
  /** Anotado como recibido antes de existir las llegadas y aún sin pasar al stock. */
  unstocked: number;
  /** Unidades del pedido que siguen en stock, por fase. */
  blank: number;
  atSerigraphy: number;
  ready: number;
  /** En el club y aún sin caja (lo que hay que ubicar). Lo que está en serigrafía no cuenta. */
  toStore: number;
  /** Salieron del stock (entregadas o dadas de baja). */
  out: number;
};

const sum = (values: Iterable<number>) => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

/** Por línea: unidades anotadas antes de las llegadas que aún no están en stock. */
export function unstockedByLine(
  lines: readonly FlowLine[],
  receipts: readonly FlowReceipt[],
): Map<string, number> {
  const viaReceipts = new Map<string, number>();
  const backfilled = new Map<string, number>();
  for (const receipt of receipts) {
    const target = receipt.is_backfill ? backfilled : viaReceipts;
    for (const line of receipt.lines) {
      target.set(line.line_id, (target.get(line.line_id) ?? 0) + line.quantity);
    }
  }

  const out = new Map<string, number>();
  for (const line of lines) {
    const annotatedBefore = line.quantity_received - (viaReceipts.get(line.id) ?? 0);
    const gap = annotatedBefore - (backfilled.get(line.id) ?? 0);
    if (gap > 0) out.set(line.id, gap);
  }
  return out;
}

export function summarizeOrderFlow(
  lines: readonly FlowLine[],
  receipts: readonly FlowReceipt[],
  lots: readonly FlowLot[],
): OrderFlow {
  const ordered = sum(lines.map((line) => line.quantity_ordered));
  const received = sum(lines.map((line) => line.quantity_received));
  const missing = sum(lines.map((line) => Math.max(0, line.quantity_ordered - line.quantity_received)));
  const excess = sum(lines.map((line) => Math.max(0, line.quantity_received - line.quantity_ordered)));
  const unstocked = sum(unstockedByLine(lines, receipts).values());

  const stage = (name: FlowLot["stage"]) =>
    sum(lots.filter((lot) => lot.stage === name).map((lot) => lot.quantity));
  const blank = stage("blank");
  const atSerigraphy = stage("at_serigraphy");
  const ready = stage("ready");
  const toStore = sum(
    lots
      .filter((lot) => lot.stage !== "at_serigraphy" && lot.status === "pending_storage")
      .map((lot) => lot.quantity),
  );

  const stocked = sum(receipts.flatMap((receipt) => receipt.lines.map((line) => line.quantity)));
  const inStock = blank + atSerigraphy + ready;

  return {
    ordered,
    received,
    missing,
    excess,
    unstocked,
    blank,
    atSerigraphy,
    ready,
    toStore,
    out: Math.max(0, stocked - inStock),
  };
}

/**
 * Motivo por el que no se puede deshacer una llegada, o `null` si su stock sigue intacto: todo
 * sin ubicar, sin dorsal, sin pasar por serigrafía y sin entregas ni bajas. Es la misma regla
 * que aplica `undo_clothing_order_receipt` en la base de datos.
 */
export function receiptUndoBlocker(
  receipt: FlowReceipt,
  lots: readonly FlowLot[],
): string | null {
  const own = lots.filter((lot) => lot.source_receipt_id === receipt.id);
  if (
    own.some(
      (lot) =>
        lot.status !== "pending_storage" ||
        lot.jersey_number != null ||
        lot.serigraphy_batch_id != null ||
        lot.stage === "at_serigraphy",
    )
  ) {
    return "Ya se ha trabajado con prendas de esta llegada (ubicadas, numeradas o en serigrafía).";
  }
  for (const line of receipt.lines) {
    const inStock = sum(
      own.filter((lot) => lot.source_line_id === line.line_id).map((lot) => lot.quantity),
    );
    if (inStock !== line.quantity) {
      return "Ya se han entregado o dado de baja prendas de esta llegada.";
    }
  }
  return null;
}

/**
 * Cantidades de una llegada a partir de lo tecleado por línea: descarta vacíos y ceros, y cuenta
 * las líneas que superarían lo pedido (se permite, pero se avisa antes de confirmar).
 */
export function buildReceiptLines(
  lines: readonly FlowLine[],
  typed: Readonly<Record<string, number | undefined>>,
): {
  items: { line_id: string; quantity: number }[];
  units: number;
  overLines: number;
} {
  const items: { line_id: string; quantity: number }[] = [];
  let overLines = 0;
  for (const line of lines) {
    const raw = typed[line.id];
    if (raw === undefined || !Number.isFinite(raw)) continue;
    const quantity = Math.trunc(raw);
    if (quantity <= 0) continue;
    items.push({ line_id: line.id, quantity });
    if (line.quantity_received + quantity > line.quantity_ordered) overLines += 1;
  }
  return { items, units: sum(items.map((item) => item.quantity)), overLines };
}
