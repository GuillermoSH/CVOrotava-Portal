import "server-only";

import { revalidatePath, updateTag } from "next/cache";

import { appRoutes } from "@/lib/constants";
import {
  clothingInventoryTag,
  clothingOrdersTag,
  clothingProductsTag,
  paymentFeesTag,
  paymentsTag,
  playerNotesTag,
  playerTag,
  rosterSeasonTag,
  tasksTag,
} from "@/lib/cache/tags";

/** Catálogo de prendas (use cache). Rutas no cacheadas siguen con path. */
export function invalidateClothingProducts() {
  updateTag(clothingProductsTag());
  // Snapshots de inventario/pedidos incrustan datos de prenda.
  updateTag(clothingInventoryTag());
  updateTag(clothingOrdersTag());
  revalidatePath("/admin/ropa/prendas", "layout");
  revalidatePath("/admin/ropa/pedidos/nuevo");
}

/** Lotes de almacén (use cache) + rutas que aún no van por tag. */
export function invalidateClothingInventory(playerId?: string) {
  updateTag(clothingInventoryTag());
  revalidatePath("/admin/ropa/almacen", "layout");
  revalidatePath("/admin/ropa/entregas", "layout");
  revalidatePath("/admin/ropa");
  if (playerId) {
    revalidatePath(appRoutes.players.detail(playerId));
  }
}

/** Pedidos de ropa (use cache). */
export function invalidateClothingOrders() {
  updateTag(clothingOrdersTag());
  revalidatePath("/admin/ropa/pedidos", "layout");
  revalidatePath("/admin/ropa");
}

/** Tarifas de la temporada (use cache). */
export function invalidatePaymentFees() {
  updateTag(paymentFeesTag());
  revalidatePath(appRoutes.payments.fees);
  revalidatePath(appRoutes.payments.list);
}

/** Cobros anotados desde el Portal (matrícula pagada, matriz de pagos). */
export function invalidatePayments() {
  updateTag(paymentsTag());
  revalidatePath(appRoutes.payments.list, "layout");
  revalidatePath("/admin/jugadores", "layout");
}

/** Plantilla / entregas; tags preparados para caché futura por temporada. */
export function invalidateRoster(season?: string) {
  if (season) {
    updateTag(rosterSeasonTag(season));
  }
  revalidatePath("/admin/jugadores", "layout");
  revalidatePath("/admin/ropa/entregas");
}

export function invalidatePlayer(playerId: string) {
  updateTag(playerTag(playerId));
  revalidatePath(appRoutes.players.detail(playerId));
  revalidatePath("/admin/jugadores", "layout");
}

/** Tareas internas: su página y el bloque del inicio. */
export function invalidateTasks() {
  updateTag(tasksTag());
  revalidatePath(appRoutes.tasks);
  revalidatePath(appRoutes.admin);
}

/** Solicitudes de inscripción: su pestaña en Plantilla. */
export function invalidateSignups() {
  revalidatePath(appRoutes.signups);
}

/** Anotaciones de un jugador: su ficha y el filtro «Con anotaciones» del listado. */
export function invalidatePlayerNotes(playerId: string) {
  updateTag(playerNotesTag());
  revalidatePath(appRoutes.players.detail(playerId));
  revalidatePath("/admin/jugadores", "layout");
}
