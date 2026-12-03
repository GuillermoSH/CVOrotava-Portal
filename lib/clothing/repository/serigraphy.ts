import type { ClothingDb } from "@/lib/clothing/repository/client";
import { dbErrorMessage } from "@/lib/clothing/repository/helpers";
import { mapSerigraphyBatch } from "@/lib/clothing/repository/mappers";
import { rpcErrorMessage } from "@/lib/clothing/repository/receipts";
import type { ClothingSerigraphyBatch } from "@/lib/types/db";

export type LotQuantity = { lot_id: string; quantity: number };

export async function listSerigraphyBatches(db: ClothingDb): Promise<ClothingSerigraphyBatch[]> {
  const { data, error } = await db
    .from("clothing_serigraphy_batches")
    .select("id, reference, status, sent_at, returned_at, notes")
    .order("sent_at", { ascending: false });

  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) return [];
    throw new Error(dbErrorMessage(error));
  }
  return (data ?? []).map(mapSerigraphyBatch);
}

/** Crea un envío a serigrafía con las unidades indicadas de prendas sin personalizar. */
export async function sendLotsToSerigraphy(
  db: ClothingDb,
  input: { items: LotQuantity[]; notes?: string | null },
): Promise<string> {
  const { data, error } = await db.rpc("send_clothing_lots_to_serigraphy", {
    p_items: input.items,
    p_notes: input.notes ?? null,
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return String(data);
}

/** Registra la vuelta de un envío: entero (`items` null) o solo parte. Devuelve las unidades. */
export async function returnSerigraphyLots(
  db: ClothingDb,
  batchId: string,
  items: LotQuantity[] | null,
): Promise<number> {
  const { data, error } = await db.rpc("return_clothing_serigraphy_lots", {
    p_batch_id: batchId,
    p_items: items,
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return Number(data ?? 0);
}
