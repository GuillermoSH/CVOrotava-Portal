"use server";

import { revalidatePath } from "next/cache";

import { invalidateClothingInventory, invalidateClothingOrders } from "@/lib/cache/invalidate";
import { requireClothingWriteAccess } from "@/lib/clothing/auth";
import { plannedIdsFulfilledBy, plannedIdsReopenedBy } from "@/lib/clothing/plannedDeliveries";
import { getClothingDb } from "@/lib/clothing/repository/client";
import {
  listDeliveredPlannedForPlayer,
  listPendingPlannedForPlayer,
  markPlannedDelivered,
  reopenPlanned,
} from "@/lib/clothing/repository/plannedDeliveries";
import {
  applyStockOutLines,
  applyStockReturn,
  assignJerseyNumbers,
  assignLotToLocation,
  createManualInventoryBatch,
  createManualInventoryLot,
  getLotById,
} from "@/lib/clothing/repository/inventory";
import { assertTeamJerseyAvailable } from "@/lib/clothing/repository/jerseyConflict";
import { getLocationById } from "@/lib/clothing/repository/locations";
import {
  getPlayerById,
  updatePlayerClothingSizePreference,
} from "@/lib/clothing/repository/players";
import { getProductById } from "@/lib/clothing/repository/products";
import {
  assignInventorySchema,
  assignJerseyNumbersSchema,
  changePlayerClothingSizeSchema,
  createManualInventoryBatchSchema,
  createManualInventorySchema,
  deliverInventorySchema,
  returnInventorySchema,
  writeOffInventorySchema,
} from "@/lib/clothing/schemas";
import { getCoach, updateCoach } from "@/lib/coaches/repository";
import { appRoutes } from "@/lib/constants";

export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

function revalidateClothing(playerId?: string) {
  invalidateClothingInventory(playerId);
}

/** El detalle de pedido muestra qué previsiones están entregadas. */
function revalidateOrdersForPlanned() {
  invalidateClothingOrders();
}

export async function assignInventoryToLocation(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = assignInventorySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getClothingDb();
    const { lot_id, storage_location_id } = parsed.data;

    const lot = await getLotById(db, lot_id);
    if (!lot) return { ok: false, error: "Lote no encontrado" };
    if (lot.status !== "pending_storage") {
      return { ok: false, error: "Este lote ya tiene ubicación asignada" };
    }

    const location = await getLocationById(db, storage_location_id);
    if (!location) return { ok: false, error: "Ubicación no encontrada" };
    if (location.location_type !== "box") {
      return { ok: false, error: "Solo se puede asignar stock a una caja" };
    }

    await assignLotToLocation(db, lot_id, storage_location_id);
    revalidateClothing();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function createManualInventoryLotAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = createManualInventorySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getClothingDb();
    const { product_id, size, quantity, storage_location_id, notes, jersey_number } = parsed.data;

    const product = await getProductById(db, product_id);
    if (!product) return { ok: false, error: "Prenda no encontrada" };
    if (!product.is_active) return { ok: false, error: "La prenda no está activa" };

    if (storage_location_id) {
      const location = await getLocationById(db, storage_location_id);
      if (!location) return { ok: false, error: "Ubicación no encontrada" };
      if (location.location_type !== "box") {
        return { ok: false, error: "Solo se puede asignar stock a una caja" };
      }
    }

    const lot = await createManualInventoryLot(db, {
      product_id,
      size,
      quantity: jersey_number == null ? quantity : 1,
      storage_location_id: storage_location_id ?? null,
      notes,
      jersey_number: jersey_number ?? null,
    });

    revalidateClothing();
    return { ok: true, id: lot.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function createManualInventoryBatchAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = createManualInventoryBatchSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getClothingDb();
    const { product_id, storage_location_id, notes, lines } = parsed.data;

    const product = await getProductById(db, product_id);
    if (!product) return { ok: false, error: "Prenda no encontrada" };
    if (!product.is_active) return { ok: false, error: "La prenda no está activa" };

    if (storage_location_id) {
      const location = await getLocationById(db, storage_location_id);
      if (!location) return { ok: false, error: "Ubicación no encontrada" };
      if (location.location_type !== "box") {
        return { ok: false, error: "Solo se puede asignar stock a una caja" };
      }
    }

    const lots = await createManualInventoryBatch(db, {
      product_id,
      storage_location_id: storage_location_id ?? null,
      notes,
      lines: lines.map((line) => ({
        size: line.size,
        quantity: line.jersey_number == null ? line.quantity : 1,
        jersey_number: line.jersey_number ?? null,
      })),
    });

    revalidateClothing();
    return { ok: true, id: lots[0]?.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

async function currentUserId(db: Awaited<ReturnType<typeof getClothingDb>>): Promise<string | null> {
  const { data } = await db.auth.getUser();
  return data.user?.id ?? null;
}

type ClothingDb = Awaited<ReturnType<typeof getClothingDb>>;

/** Jugador o entrenador que recibe o devuelve ropa. */
async function resolveHolder(db: ClothingDb, ids: { player_id?: string; coach_id?: string }) {
  if (ids.coach_id) {
    const coach = await getCoach(ids.coach_id);
    if (!coach) return null;
    return {
      ids: { player_id: null, coach_id: coach.id },
      name: `${coach.first_name} ${coach.last_name}`,
      isActive: coach.is_active,
      player: null,
    };
  }
  const player = ids.player_id ? await getPlayerById(db, ids.player_id) : null;
  if (!player) return null;
  return {
    ids: { player_id: player.id, coach_id: null },
    name: player.full_name,
    isActive: player.is_active,
    player,
  };
}

function revalidateHolder(ids: { player_id: string | null; coach_id: string | null }) {
  revalidateClothing(ids.player_id ?? undefined);
  if (ids.coach_id) revalidatePath(appRoutes.coaches.detail(ids.coach_id));
}

export async function deliverInventoryAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = deliverInventorySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getClothingDb();
    const holder = await resolveHolder(db, parsed.data);
    if (!holder) return { ok: false, error: "Persona no encontrada" };
    if (!holder.isActive) return { ok: false, error: "La ficha está de baja" };
    const { player } = holder;

    const lines = parsed.data.lines.map((line) => ({
      productId: line.product_id,
      size: line.size,
      storageLocationId: line.storage_location_id,
      quantity: line.quantity,
      jerseyNumber: line.jersey_number ?? null,
    }));

    // El dorsal por equipo y las entregas previstas son solo de jugadores.
    if (player) {
      await assertTeamJerseyAvailable(db, {
        player,
        lines: lines.map((line) => ({
          productId: line.productId,
          size: line.size,
          jerseyNumber: line.jerseyNumber,
        })),
      });
    }

    await applyStockOutLines(db, {
      kind: "delivery",
      ...holder.ids,
      recipient_name: holder.name,
      notes: parsed.data.notes,
      created_by: await currentUserId(db),
      lines,
    });

    // Lo entregado cierra las previsiones del jugador. Si esto fallara, la entrega ya está
    // registrada: no se devuelve error (la previsión quedaría pendiente y se puede entregar de
    // nuevo solo si hay stock).
    try {
      const pending = player ? await listPendingPlannedForPlayer(db, player.id) : [];
      const fulfilled = plannedIdsFulfilledBy(
        pending,
        lines.map((line) => ({
          product_id: line.productId,
          size: line.size,
          jersey_number: line.jerseyNumber,
          quantity: line.quantity,
        })),
      );
      await markPlannedDelivered(db, fulfilled);
    } catch {
      /* la entrega no se deshace por esto */
    }

    revalidateHolder(holder.ids);
    revalidateOrdersForPlanned();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function writeOffInventoryAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = writeOffInventorySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const locationId = parsed.data.storage_location_id;
    for (const line of parsed.data.lines) {
      if (line.storage_location_id !== locationId) {
        return { ok: false, error: "Todas las líneas deben ser de la misma caja" };
      }
    }

    const db = await getClothingDb();
    if (locationId) {
      const location = await getLocationById(db, locationId);
      if (!location) return { ok: false, error: "Caja no encontrada" };
      if (location.location_type !== "box") {
        return { ok: false, error: "Solo se puede eliminar stock de una caja" };
      }
    }

    await applyStockOutLines(db, {
      kind: "write_off",
      notes: parsed.data.notes,
      created_by: await currentUserId(db),
      lines: parsed.data.lines.map((line) => ({
        productId: line.product_id,
        size: line.size,
        storageLocationId: line.storage_location_id,
        quantity: line.quantity,
        jerseyNumber: line.jersey_number ?? null,
      })),
    });

    revalidateClothing();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function returnInventoryAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = returnInventorySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getClothingDb();
    const holder = await resolveHolder(db, parsed.data);
    if (!holder) return { ok: false, error: "Persona no encontrada" };
    const { player } = holder;

    const product = await getProductById(db, parsed.data.product_id);
    if (!product) return { ok: false, error: "Prenda no encontrada" };

    if (parsed.data.storage_location_id) {
      const location = await getLocationById(db, parsed.data.storage_location_id);
      if (!location) return { ok: false, error: "Ubicación no encontrada" };
      if (location.location_type !== "box") {
        return { ok: false, error: "Solo se puede devolver stock a una caja" };
      }
    }

    const id = await applyStockReturn(db, {
      ...holder.ids,
      recipient_name: holder.name,
      product_id: parsed.data.product_id,
      size: parsed.data.size,
      quantity: parsed.data.quantity,
      jersey_number: parsed.data.jersey_number ?? null,
      related_movement_id: parsed.data.related_movement_id ?? null,
      storage_location_id: parsed.data.storage_location_id ?? null,
      notes: parsed.data.notes,
      created_by: await currentUserId(db),
    });

    // Lo devuelto reabre la prevista que se había dado por entregada: el jugador sigue sin la
    // prenda. Si esto fallara, la devolución ya está registrada y no se deshace.
    try {
      const delivered = player ? await listDeliveredPlannedForPlayer(db, player.id) : [];
      await reopenPlanned(
        db,
        plannedIdsReopenedBy(delivered, {
          product_id: parsed.data.product_id,
          size: parsed.data.size,
          jersey_number: parsed.data.jersey_number ?? null,
          quantity: parsed.data.quantity,
        }),
      );
    } catch {
      /* la devolución no se deshace por esto */
    }

    revalidateHolder(holder.ids);
    revalidateOrdersForPlanned();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function changePlayerClothingSizeAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = changePlayerClothingSizeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const db = await getClothingDb();
    const holder = await resolveHolder(db, parsed.data);
    if (!holder) return { ok: false, error: "Persona no encontrada" };
    if (!holder.isActive) return { ok: false, error: "La ficha está de baja" };
    const { player } = holder;

    const returnLine = parsed.data.return_line;
    const deliverLine = parsed.data.deliver_line;

    if (returnLine.jersey_number != null && returnLine.quantity !== 1) {
      return { ok: false, error: "Una prenda con dorsal es una sola unidad" };
    }

    const product = await getProductById(db, returnLine.product_id);
    if (!product) return { ok: false, error: "Prenda no encontrada" };

    if (returnLine.storage_location_id) {
      const location = await getLocationById(db, returnLine.storage_location_id);
      if (!location) return { ok: false, error: "Ubicación no encontrada" };
      if (location.location_type !== "box") {
        return { ok: false, error: "Solo se puede devolver stock a una caja" };
      }
    }

    const notes = parsed.data.notes?.trim() || undefined;
    const createdBy = await currentUserId(db);

    await applyStockReturn(db, {
      ...holder.ids,
      recipient_name: holder.name,
      product_id: returnLine.product_id,
      size: returnLine.size,
      quantity: returnLine.quantity,
      jersey_number: returnLine.jersey_number ?? null,
      related_movement_id: returnLine.related_movement_id ?? null,
      storage_location_id: returnLine.storage_location_id ?? null,
      notes: returnLine.notes ?? notes,
      created_by: createdBy,
    });

    try {
      if (player) {
        await assertTeamJerseyAvailable(db, {
          player,
          lines: [
            {
              productId: deliverLine.product_id,
              size: deliverLine.size,
              jerseyNumber: deliverLine.jersey_number ?? null,
            },
          ],
        });
      }

      await applyStockOutLines(db, {
        kind: "delivery",
        ...holder.ids,
        recipient_name: holder.name,
        notes: notes ?? "Cambio de talla",
        created_by: createdBy,
        lines: [
          {
            productId: deliverLine.product_id,
            size: deliverLine.size,
            storageLocationId: deliverLine.storage_location_id,
            quantity: deliverLine.quantity,
            jerseyNumber: deliverLine.jersey_number ?? null,
          },
        ],
      });
    } catch (deliverError) {
      const message =
        deliverError instanceof Error ? deliverError.message : "No se pudo entregar la nueva talla";
      return {
        ok: false,
        error: `Devolución hecha, pero falló la nueva entrega: ${message}`,
      };
    }

    if (parsed.data.update_clothing_size_preference) {
      if (player) await updatePlayerClothingSizePreference(db, player.id, deliverLine.size);
      else await updateCoach(holder.ids.coach_id!, { clothing_size: deliverLine.size });
    }

    revalidateHolder(holder.ids);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}

export async function assignJerseyNumbersAction(input: unknown): Promise<ActionResult> {
  try {
    await requireClothingWriteAccess();
    const parsed = assignJerseyNumbersSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }

    const unique = new Set(parsed.data.jersey_numbers);
    if (unique.size !== parsed.data.jersey_numbers.length) {
      return { ok: false, error: "Hay dorsales repetidos" };
    }

    const db = await getClothingDb();
    const lot = await getLotById(db, parsed.data.lot_id);
    if (!lot) return { ok: false, error: "Lote no encontrado" };
    if (lot.jersey_number != null) return { ok: false, error: "Este lote ya tiene dorsal" };
    if (parsed.data.jersey_numbers.length > lot.quantity) {
      return { ok: false, error: "Hay más dorsales que unidades en el lote" };
    }

    await assignJerseyNumbers(db, lot.id, parsed.data.jersey_numbers);
    revalidateClothing();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
  }
}
