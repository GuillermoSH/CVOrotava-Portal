import { ORDER_BACKWARD_TRANSITIONS, ORDER_TRANSITIONS } from "@/lib/clothing/constants";
import { stockRollbackBlocker } from "@/lib/clothing/orderRollback";
import type { ClothingDb } from "@/lib/clothing/repository/client";
import { dbErrorMessage } from "@/lib/clothing/repository/helpers";
import { deleteLotsByIds, listLotsByOrder } from "@/lib/clothing/repository/inventory";
import {
  mapOrder,
  mapOrderLine,
  mapOrderStatusEvent,
} from "@/lib/clothing/repository/mappers";
import type {
  ClothingOrderStatus,
  ClothingSize,
  ClothingSupplierOrder,
  ClothingSupplierOrderLine,
  ClothingSupplierOrderStatusEvent,
} from "@/lib/types/db";

async function insertOrderStatusEvent(
  db: ClothingDb,
  input: {
    order_id: string;
    status: ClothingOrderStatus;
    changed_at?: string;
    changed_by?: string | null;
  },
): Promise<ClothingSupplierOrderStatusEvent> {
  const { data, error } = await db
    .from("clothing_supplier_order_status_events")
    .insert({
      order_id: input.order_id,
      status: input.status,
      changed_at: input.changed_at ?? new Date().toISOString(),
      changed_by: input.changed_by ?? null,
    })
    .select("*")
    .single();

  if (error) throw new Error(dbErrorMessage(error));
  return mapOrderStatusEvent(data);
}

export async function listOrderStatusEvents(
  db: ClothingDb,
  orderId: string,
): Promise<ClothingSupplierOrderStatusEvent[]> {
  const { data, error } = await db
    .from("clothing_supplier_order_status_events")
    .select("*")
    .eq("order_id", orderId)
    .order("changed_at", { ascending: true });

  if (error) throw new Error(dbErrorMessage(error));
  return (data ?? []).map(mapOrderStatusEvent);
}

export async function listOrdersWithLines(db: ClothingDb): Promise<{
  orders: ClothingSupplierOrder[];
  lines: ClothingSupplierOrderLine[];
}> {
  const [ordersRes, linesRes] = await Promise.all([
    db.from("clothing_supplier_orders").select("*").order("updated_at", { ascending: false }),
    db.from("clothing_supplier_order_lines").select("*"),
  ]);

  if (ordersRes.error) throw new Error(dbErrorMessage(ordersRes.error));
  if (linesRes.error) throw new Error(dbErrorMessage(linesRes.error));

  return {
    orders: (ordersRes.data ?? []).map(mapOrder),
    lines: (linesRes.data ?? []).map(mapOrderLine),
  };
}

export async function getOrderWithLines(
  db: ClothingDb,
  orderId: string,
): Promise<{ order: ClothingSupplierOrder; lines: ClothingSupplierOrderLine[] } | null> {
  const { data: orderRow, error: orderError } = await db
    .from("clothing_supplier_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError) throw new Error(dbErrorMessage(orderError));
  if (!orderRow) return null;

  const { data: lineRows, error: lineError } = await db
    .from("clothing_supplier_order_lines")
    .select("*")
    .eq("order_id", orderId);

  if (lineError) throw new Error(dbErrorMessage(lineError));

  return {
    order: mapOrder(orderRow),
    lines: (lineRows ?? []).map(mapOrderLine),
  };
}

export async function nextOrderReference(db: ClothingDb, season: string): Promise<string> {
  const year = season.split("-")[0] ?? new Date().getFullYear().toString();
  const prefix = `PED-${year}-`;

  const { data, error } = await db
    .from("clothing_supplier_orders")
    .select("reference")
    .like("reference", `${prefix}%`);

  if (error) throw new Error(dbErrorMessage(error));

  const max = (data ?? []).reduce((acc, row) => {
    const suffix = String(row.reference).slice(prefix.length);
    const n = Number.parseInt(suffix, 10);
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);

  return `${prefix}${String(max + 1).padStart(2, "0")}`;
}

export async function createSupplierOrder(
  db: ClothingDb,
  input: {
    reference?: string;
    supplier_name: string;
    season: string;
    notes?: string | null;
    lines: { product_id: string; size: ClothingSize; quantity_ordered: number }[];
    changed_by?: string | null;
  },
): Promise<{ order: ClothingSupplierOrder; lines: ClothingSupplierOrderLine[] }> {
  const reference = input.reference ?? (await nextOrderReference(db, input.season));

  const { data: orderRow, error: orderError } = await db
    .from("clothing_supplier_orders")
    .insert({
      reference,
      supplier_name: input.supplier_name.trim(),
      season: input.season.trim(),
      notes: input.notes ?? null,
      status: "draft",
    })
    .select("*")
    .single();

  if (orderError) throw new Error(dbErrorMessage(orderError));

  const lineInserts = input.lines.map((line) => ({
    order_id: orderRow.id,
    product_id: line.product_id,
    size: line.size,
    quantity_ordered: line.quantity_ordered,
    quantity_received: 0,
  }));

  const { data: lineRows, error: lineError } = await db
    .from("clothing_supplier_order_lines")
    .insert(lineInserts)
    .select("*");

  if (lineError) throw new Error(dbErrorMessage(lineError));

  await insertOrderStatusEvent(db, {
    order_id: orderRow.id,
    status: "draft",
    changed_at: orderRow.created_at,
    changed_by: input.changed_by ?? null,
  });

  return {
    order: mapOrder(orderRow),
    lines: (lineRows ?? []).map(mapOrderLine),
  };
}

export async function updateDraftOrder(
  db: ClothingDb,
  input: {
    order_id: string;
    supplier_name: string;
    season: string;
    notes?: string | null;
    lines: { product_id: string; size: ClothingSize; quantity_ordered: number }[];
  },
): Promise<{ order: ClothingSupplierOrder; lines: ClothingSupplierOrderLine[] }> {
  const existing = await getOrderWithLines(db, input.order_id);
  if (!existing) throw new Error("Pedido no encontrado");
  if (existing.order.status !== "draft") {
    throw new Error("Solo se puede editar un pedido en borrador");
  }

  const changedAt = new Date().toISOString();
  const { data: orderRow, error: orderError } = await db
    .from("clothing_supplier_orders")
    .update({
      supplier_name: input.supplier_name.trim(),
      season: input.season.trim(),
      notes: input.notes ?? null,
      updated_at: changedAt,
    })
    .eq("id", input.order_id)
    .select("*")
    .single();

  if (orderError) throw new Error(dbErrorMessage(orderError));

  const { error: deleteError } = await db
    .from("clothing_supplier_order_lines")
    .delete()
    .eq("order_id", input.order_id);

  if (deleteError) throw new Error(dbErrorMessage(deleteError));

  const lineInserts = input.lines.map((line) => ({
    order_id: input.order_id,
    product_id: line.product_id,
    size: line.size,
    quantity_ordered: line.quantity_ordered,
    quantity_received: 0,
  }));

  const { data: lineRows, error: lineError } = await db
    .from("clothing_supplier_order_lines")
    .insert(lineInserts)
    .select("*");

  if (lineError) throw new Error(dbErrorMessage(lineError));

  return {
    order: mapOrder(orderRow),
    lines: (lineRows ?? []).map(mapOrderLine),
  };
}

async function countOrderReceipts(db: ClothingDb, orderId: string): Promise<number> {
  const { count, error } = await db
    .from("clothing_supplier_order_receipts")
    .select("id", { count: "exact", head: true })
    .eq("order_id", orderId);
  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) return 0;
    throw new Error(dbErrorMessage(error));
  }
  return count ?? 0;
}

const HAS_RECEIPTS =
  "Este pedido ya tiene llegadas registradas. Deshazlas antes desde la pestaña «Llegadas».";

/**
 * Cambio manual de estado: enviar el borrador o volver a borrador. Recibiendo y recibido los
 * deciden las llegadas (ver `register_clothing_order_receipt`).
 */
export async function updateOrderStatus(
  db: ClothingDb,
  orderId: string,
  status: ClothingOrderStatus,
  changedBy?: string | null,
): Promise<ClothingSupplierOrder> {
  const existing = await getOrderWithLines(db, orderId);
  if (!existing) throw new Error("Pedido no encontrado");

  const allowed = [
    ...ORDER_TRANSITIONS[existing.order.status],
    ...ORDER_BACKWARD_TRANSITIONS[existing.order.status],
  ];
  if (!allowed.includes(status)) {
    throw new Error("Transición de estado no permitida");
  }
  if (status === "draft" && (await countOrderReceipts(db, orderId)) > 0) {
    throw new Error(HAS_RECEIPTS);
  }

  const changedAt = new Date().toISOString();

  const { data, error } = await db
    .from("clothing_supplier_orders")
    .update({ status, updated_at: changedAt, receiving_closed_at: null })
    .eq("id", orderId)
    .select("*")
    .single();

  if (error) throw new Error(dbErrorMessage(error));

  await insertOrderStatusEvent(db, {
    order_id: orderId,
    status,
    changed_at: changedAt,
    changed_by: changedBy ?? null,
  });

  // Volver a borrador: lo anotado como recibido (sin llegadas) se pone a cero.
  if (status === "draft") {
    const { error: resetError } = await db
      .from("clothing_supplier_order_lines")
      .update({ quantity_received: 0 })
      .eq("order_id", orderId);
    if (resetError) throw new Error(dbErrorMessage(resetError));
  }

  return mapOrder(data);
}

/** Elimina un pedido sin llegadas registradas (con llegadas, hay que deshacerlas antes). */
export async function deleteOrder(db: ClothingDb, orderId: string): Promise<void> {
  const existing = await getOrderWithLines(db, orderId);
  if (!existing) throw new Error("Pedido no encontrado");
  if ((await countOrderReceipts(db, orderId)) > 0) throw new Error(HAS_RECEIPTS);
  // Stock del sistema anterior (vuelta de serigrafía): solo si sigue intacto.
  const lots = await listLotsByOrder(db, orderId);
  if (lots.length > 0) {
    const blocker = stockRollbackBlocker(lots, existing.lines);
    if (blocker) throw new Error(blocker);
    await deleteLotsByIds(
      db,
      lots.map((lot) => lot.id),
    );
  }
  await deleteOrdersByIds(db, [orderId]);
}

export async function deleteDraftOrder(db: ClothingDb, orderId: string): Promise<void> {
  const existing = await getOrderWithLines(db, orderId);
  if (!existing) throw new Error("Pedido no encontrado");
  if (existing.order.status !== "draft") {
    throw new Error("Solo se puede eliminar un pedido en borrador");
  }
  await deleteOrdersByIds(db, [orderId]);
}

export async function deleteOrdersByIds(db: ClothingDb, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await db.from("clothing_supplier_orders").delete().in("id", ids);
  if (error) throw new Error(dbErrorMessage(error));
}
