import { getCurrentSeason } from "@/lib/season";

export const CLOTHING_CATEGORIES = [
  "shirt_warmup",
  "shirt_competition",
  "jacket",
  "pants_short",
  "shorts",
  "sweatshirt",
  "pants_long",
  "backpack",
  "socks",
] as const;

export type ClothingCategory = (typeof CLOTHING_CATEGORIES)[number];

export const CLOTHING_CATEGORY_LABELS: Record<ClothingCategory, string> = {
  shirt_warmup: "Camiseta calentamiento",
  shirt_competition: "Camiseta competición",
  jacket: "Chaqueta",
  pants_short: "Pantalón corto",
  shorts: "Malla corta",
  sweatshirt: "Sudadera",
  pants_long: "Pantalón largo",
  backpack: "Mochila",
  socks: "Calcetines",
};

export const CLOTHING_SOLID_COLORS = ["negro", "rojo", "blanco"] as const;

export type ClothingSolidColorName = (typeof CLOTHING_SOLID_COLORS)[number];

export const CLOTHING_COLORS = [
  "negro",
  "rojo",
  "blanco",
  "rojo_blanco",
  "negro_blanco",
  "rojo_negro",
] as const;

export type ClothingColorName = (typeof CLOTHING_COLORS)[number];

export const CLOTHING_COLOR_LABELS: Record<ClothingColorName, string> = {
  blanco: "Blanco",
  negro: "Negro",
  rojo: "Rojo",
  rojo_blanco: "Rojo/Blanco",
  negro_blanco: "Negro/Blanco",
  rojo_negro: "Rojo/Negro",
};

export function isClothingComboColor(
  color: ClothingColorName,
): color is "rojo_blanco" | "negro_blanco" | "rojo_negro" {
  return color.includes("_");
}

export function parseClothingComboColor(
  color: ClothingColorName,
): [ClothingSolidColorName, ClothingSolidColorName] | null {
  if (!isClothingComboColor(color)) return null;
  const [first, second] = color.split("_") as [ClothingSolidColorName, ClothingSolidColorName];
  return [first, second];
}

export const CLOTHING_BRANDS = ["hummel", "aqua_royal", "joma", "errea"] as const;

export type ClothingBrandName = (typeof CLOTHING_BRANDS)[number];

export const CLOTHING_BRAND_LABELS: Record<ClothingBrandName, string> = {
  hummel: "Hummel",
  aqua_royal: "Aqua Royal",
  joma: "Joma",
  errea: "Errea",
};

/**
 * El pedido es solo la compra. La serigrafía y la entrega van por prenda (fase del lote), no por
 * pedido: ver `LOT_STAGES` y `supabase/migrations/20261202120000_clothing_partial_receipts.sql`.
 */
export const ORDER_STATUSES = ["draft", "ordered", "partially_received", "received"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "Borrador",
  ordered: "Enviado",
  partially_received: "Recibiendo",
  received: "Recibido",
};

/** Nombres de los estados del flujo anterior, para el historial de pedidos antiguos. */
export const ORDER_HISTORY_LABELS: Record<string, string> = {
  ...ORDER_STATUS_LABELS,
  ordered: "Pedido enviado",
  partially_received: "Primera llegada",
  received: "Recibido entero",
  at_serigraphy: "En serigrafía",
  returned_from_serigraphy: "Vuelta de serigrafía",
  closed: "Cerrado",
};

/** Pedidos abiertos: los que aún esperan algo del proveedor. */
export const OPEN_ORDER_STATUSES: OrderStatus[] = ["draft", "ordered", "partially_received"];

/** Se pueden registrar llegadas (si no se ha dado por recibido). */
export function canReceive(status: OrderStatus): boolean {
  return status === "ordered" || status === "partially_received";
}

/** Avance manual: solo enviar el borrador. Lo demás lo deciden las llegadas. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ["ordered"],
  ordered: ["draft"],
  partially_received: ["draft"],
  received: [],
};

/** Volver a borrador solo sin llegadas registradas (lo comprueba el repositorio). */
export const ORDER_BACKWARD_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: [],
  ordered: ["draft"],
  partially_received: ["draft"],
  received: [],
};

/** Avance lineal del pedido (excluye la marcha atrás a borrador). */
export function getForwardOrderTransitions(status: OrderStatus): OrderStatus[] {
  return ORDER_TRANSITIONS[status].filter((next) => next !== "draft");
}

/** Fase de una prenda en stock. */
export const LOT_STAGES = ["blank", "at_serigraphy", "ready"] as const;
export type LotStage = (typeof LOT_STAGES)[number];

export const LOT_STAGE_LABELS: Record<LotStage, string> = {
  blank: "Sin personalizar",
  at_serigraphy: "En serigrafía",
  ready: "Lista para entregar",
};

export const LOT_STAGE_SHORT_LABELS: Record<LotStage, string> = {
  blank: "Sin personalizar",
  at_serigraphy: "En serigrafía",
  ready: "Lista",
};

/** Categorías que por defecto pasan por serigrafía (escudo o dorsal). */
export const SERIGRAPHY_DEFAULT_CATEGORIES: ClothingCategory[] = [
  "shirt_warmup",
  "shirt_competition",
  "sweatshirt",
  "jacket",
];

export const LOCATION_TYPES = ["cabinet", "shelf", "box"] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  cabinet: "Armario",
  shelf: "Balda",
  box: "Caja",
};

export const INVENTORY_STATUSES = ["pending_storage", "stored"] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

export const INVENTORY_STATUS_LABELS: Record<InventoryStatus, string> = {
  pending_storage: "Pendiente ubicar",
  stored: "En almacén",
};

export const INVENTORY_SOURCE_LABELS = {
  manual: "Manual",
  order: "Pedido",
} as const;

export const STOCK_MOVEMENT_KINDS = ["delivery", "write_off", "return"] as const;

export const STOCK_MOVEMENT_KIND_LABELS = {
  delivery: "Entrega",
  write_off: "Baja",
  return: "Devolución",
} as const;

/** Active club season at module load. Prefer `getCurrentSeason()` in forms. */
export const CURRENT_SEASON = getCurrentSeason();

/** Alias for product category labels. */
export const PRODUCT_CATEGORY_LABELS = CLOTHING_CATEGORY_LABELS;

/** Adult letter sizes (Hummel / European sportswear). */
export const CLOTHING_ADULT_SIZES = [
  "xxs",
  "xs",
  "s",
  "m",
  "l",
  "xl",
  "xxl",
  "3xl",
  "4xl",
  "5xl",
] as const;

/** Youth height sizes in cm (Hummel kids). */
export const CLOTHING_YOUTH_SIZES = [
  "104",
  "110",
  "116",
  "122",
  "128",
  "134",
  "140",
  "146",
  "152",
  "164",
  "176",
] as const;

export const CLOTHING_OTHER_SIZES = ["one_size"] as const;

/** Calcetines: tramos de número de pie. */
export const CLOTHING_SOCK_SIZES = ["sock_32_36", "sock_36_40", "sock_41_45", "sock_46_48"] as const;

export const CLOTHING_SIZES = [
  ...CLOTHING_ADULT_SIZES,
  ...CLOTHING_YOUTH_SIZES,
  ...CLOTHING_OTHER_SIZES,
  ...CLOTHING_SOCK_SIZES,
] as const;

export type ClothingSize = (typeof CLOTHING_SIZES)[number];

export const CLOTHING_SIZE_LABELS: Record<ClothingSize, string> = {
  xxs: "XXS",
  xs: "XS",
  s: "S",
  m: "M",
  l: "L",
  xl: "XL",
  xxl: "XXL",
  "3xl": "3XL",
  "4xl": "4XL",
  "5xl": "5XL",
  "104": "104",
  "110": "110",
  "116": "116",
  "122": "122",
  "128": "128",
  "134": "134",
  "140": "140",
  "146": "146",
  "152": "152",
  "164": "164",
  "176": "176",
  one_size: "Única",
  sock_32_36: "32-36",
  sock_36_40: "36-40",
  sock_41_45: "41-45",
  sock_46_48: "46-48",
};

export const CLOTHING_SIZE_GROUPS = [
  { id: "adult", label: "Adulto", sizes: CLOTHING_ADULT_SIZES },
  { id: "youth", label: "Infantil (cm)", sizes: CLOTHING_YOUTH_SIZES },
  { id: "socks", label: "Calcetines (pie)", sizes: CLOTHING_SOCK_SIZES },
  { id: "other", label: "Otros", sizes: CLOTHING_OTHER_SIZES },
] as const;

export function isSockSize(size: string): boolean {
  return (CLOTHING_SOCK_SIZES as readonly string[]).includes(size);
}

/** Tallas que se ofrecen para una prenda; sin categoría, las de ropa (talla general). */
export function sizesForCategory(category?: ClothingCategory | null): ClothingSize[] {
  if (category === "socks") return [...CLOTHING_SOCK_SIZES, ...CLOTHING_OTHER_SIZES];
  return CLOTHING_SIZES.filter((size) => !isSockSize(size));
}
