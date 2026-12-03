"use server";

import { revalidatePath } from "next/cache";

import { invalidateClothingInventory, invalidateClothingOrders } from "@/lib/cache/invalidate";
import { requireClothingWriteAccess } from "@/lib/clothing/auth";
import { getClothingDb } from "@/lib/clothing/repository/client";
import { returnSerigraphyLots, sendLotsToSerigraphy } from "@/lib/clothing/repository/serigraphy";
import { returnSerigraphySchema, sendToSerigraphySchema } from "@/lib/clothing/schemas";
import { appRoutes } from "@/lib/constants";

export type SerigraphyActionResult =
  | { ok: true; batchId?: string; units?: number }
  | { ok: false; error: string };

function revalidateSerigraphy() {
  invalidateClothingInventory();
  invalidateClothingOrders();
  revalidatePath(appRoutes.clothing.serigraphy);
}

/** Crea un envío a serigrafía con prendas sin personalizar (de uno o varios pedidos). */
export async function sendToSerigraphyAction(input: unknown): Promise<SerigraphyActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = sendToSerigraphySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }
    const db = await getClothingDb();
    const batchId = await sendLotsToSerigraphy(db, parsed.data);
    revalidateSerigraphy();
    return { ok: true, batchId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

/** Registra la vuelta de serigrafía (entera o parcial): lo que vuelve queda listo para entregar. */
export async function returnFromSerigraphyAction(input: unknown): Promise<SerigraphyActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = returnSerigraphySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }
    const db = await getClothingDb();
    const units = await returnSerigraphyLots(db, parsed.data.batch_id, parsed.data.items ?? null);
    revalidateSerigraphy();
    return { ok: true, units };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}
