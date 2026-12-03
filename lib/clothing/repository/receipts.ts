import type { ClothingDb } from "@/lib/clothing/repository/client";
import { dbErrorMessage } from "@/lib/clothing/repository/helpers";
import { mapReceipt } from "@/lib/clothing/repository/mappers";
import type { ClothingOrderReceipt, ClothingOrderStatus } from "@/lib/types/db";

const MIGRATION = "20261202120000_clothing_partial_receipts.sql";

/** Error de una función SQL; si falta la migración, lo dice en lugar del error de PostgREST. */
export function rpcErrorMessage(error: { message: string }): string {
  const message = dbErrorMessage(error);
  if (/could not find the function|schema cache|does not exist/i.test(message)) {
    return `Falta aplicar la migración ${MIGRATION} en Supabase.`;
  }
  return message;
}

export async function listReceiptsByOrder(
  db: ClothingDb,
  orderId: string,
): Promise<ClothingOrderReceipt[]> {
  const { data, error } = await db
    .from("clothing_supplier_order_receipts")
    .select(
      "id, order_id, received_at, notes, is_backfill, clothing_supplier_order_receipt_lines(line_id, quantity)",
    )
    .eq("order_id", orderId)
    .order("received_at", { ascending: false });

  if (error) {
    // Sin la migración aún no hay llegadas: el detalle sigue funcionando.
    if (/does not exist|schema cache/i.test(error.message)) return [];
    throw new Error(dbErrorMessage(error));
  }
  return (data ?? []).map(mapReceipt);
}

/** Todas las llegadas (para el mapa del circuito: qué hay anotado sin pasar al stock). */
export async function listAllReceipts(db: ClothingDb): Promise<ClothingOrderReceipt[]> {
  const { data, error } = await db
    .from("clothing_supplier_order_receipts")
    .select(
      "id, order_id, received_at, notes, is_backfill, clothing_supplier_order_receipt_lines(line_id, quantity)",
    );

  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) return [];
    throw new Error(dbErrorMessage(error));
  }
  return (data ?? []).map(mapReceipt);
}

/** Registra una llegada del pedido y mete esas unidades en stock al momento. */
export async function registerOrderReceipt(
  db: ClothingDb,
  input: {
    order_id: string;
    lines: { line_id: string; quantity: number }[];
    notes?: string | null;
  },
): Promise<string> {
  const { data, error } = await db.rpc("register_clothing_order_receipt", {
    p_order_id: input.order_id,
    p_lines: input.lines,
    p_notes: input.notes ?? null,
    p_received_at: null,
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return String(data);
}

/** Pasa a stock lo anotado como recibido antes de existir las llegadas. */
export async function stockOrderBackfill(db: ClothingDb, orderId: string): Promise<string> {
  const { data, error } = await db.rpc("stock_clothing_order_backfill", { p_order_id: orderId });
  if (error) throw new Error(rpcErrorMessage(error));
  return String(data);
}

/** Deshace una llegada si su stock sigue intacto. */
export async function undoOrderReceipt(db: ClothingDb, receiptId: string): Promise<void> {
  const { error } = await db.rpc("undo_clothing_order_receipt", { p_receipt_id: receiptId });
  if (error) throw new Error(rpcErrorMessage(error));
}

/** Da el pedido por recibido aunque falte algo, o reabre la recepción. */
export async function setOrderReceivingClosed(
  db: ClothingDb,
  orderId: string,
  closed: boolean,
): Promise<ClothingOrderStatus> {
  const { data, error } = await db.rpc("set_clothing_order_receiving_closed", {
    p_order_id: orderId,
    p_closed: closed,
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return data as ClothingOrderStatus;
}
