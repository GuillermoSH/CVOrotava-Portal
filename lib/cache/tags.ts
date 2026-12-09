export function clothingProductsTag(): string {
  return "clothing:products";
}

export function clothingInventoryTag(): string {
  return "clothing:inventory";
}

export function clothingOrdersTag(): string {
  return "clothing:orders";
}

export function paymentFeesTag(): string {
  return "payments:fees";
}

export function paymentsTag(): string {
  return "payments:records";
}

export function rosterSeasonTag(season: string): string {
  return `roster:season:${season}`;
}

export function playerTag(id: string): string {
  return `roster:player:${id}`;
}

/** Tareas internas de dirección (página de tareas y bloque del inicio). */
export function tasksTag(): string {
  return "tasks:all";
}

/** Qué jugadores tienen anotaciones (filtro «Con anotaciones» del listado). */
export function playerNotesTag(): string {
  return "roster:notes";
}
