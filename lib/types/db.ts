/**
 * Placeholder domain types until Supabase migrations + generated types exist.
 * Do not store real member data in mocks committed to the repo.
 */

import type { UserRole } from "@/lib/constants";

export type Profile = {
  id: string;
  role: UserRole;
  display_name: string | null;
};

/** supabase/migrations/20260831120000_portal_access_and_roster.sql (+ mixed) */
export type Team = {
  id: string;
  name: string;
  category: string;
  gender: "male" | "female" | "mixed";
  season: string;
};

export type Player = {
  id: string;
  full_name: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  team_id: string | null;
  /** Set when the player has their own login (senior players). */
  user_id: string | null;
  season: string;
  is_active: boolean;
  /** Sexo del jugador; en equipos mixtos suele ser obligatorio. */
  gender: "male" | "female" | null;
  dni: string | null;
  /** Licencia de la Federación Canaria. */
  license_completed: boolean;
  /** Licencia de la Federación Española (RFEVB). */
  spanish_license_completed: boolean;
  registration_papers_received: boolean;
  docs_delivered_to_family: boolean;
  docs_delivered_at: string | null;
  photo_taken: boolean;
  photo_consent: boolean;
  /** Path en bucket player-photos; uso interno / federativa (≠ photo_consent). */
  photo_path: string | null;
  in_whatsapp_group: boolean;
  medical_notes: string | null;
  clothing_size: ClothingSize | null;
  address: string | null;
  address_street_type: string | null;
  address_street: string | null;
  address_number: string | null;
  address_door: string | null;
  address_postal_code: string | null;
  address_municipality: string | null;
  address_province: string | null;
  birth_country: string | null;
  nationality: string | null;
  /** Cuota mensual ampliada (30 €) en categorías base; default false = 25 €. */
  pays_extended_monthly: boolean;
  /** Categoría base que paga la tarifa de sénior (entrena siempre con séniors). */
  pays_as_senior?: boolean;
  /** Dorsal de la temporada (0-99). */
  jersey_number?: number | null;
};

export type PlayerGuardian = {
  id: string;
  player_id: string;
  guardian_user_id: string;
  relationship: string | null;
};

export type PlayerContactRelationship = "madre" | "padre" | "tutor" | "otro" | "jugador";

export type PlayerContact = {
  id: string;
  player_id: string;
  full_name: string;
  relationship: PlayerContactRelationship;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
  portal_user_id: string | null;
};

export type PlayerWithTeam = Player & {
  team: Team | null;
};

/** Lista admin: jugador + equipo + teléfono/email del contacto primario. */
export type PlayerListItem = PlayerWithTeam & {
  primary_phone: string | null;
  primary_email: string | null;
};

export type PlayerWithDetails = PlayerWithTeam & {
  contacts: PlayerContact[];
  /** Talla de cada prenda (tarjeta de tallaje); solo se carga en la ficha. */
  garment_sizes?: Partial<Record<string, ClothingSize>>;
};

export type UserAppRole = {
  id: string;
  user_id: string;
  app: "team_manager" | "portal";
  role: UserRole;
};

export type PaymentMethod = "transferencia" | "efectivo";
export type PaymentStatus = "paid" | "pending";

/**
 * Fila de `payments` — tabla compartida con Team Manager (no gestionada solo por
 * este repo). `amount` son euros (numeric), no céntimos. El Portal solo escribe
 * filas con status "paid" (ver lib/payments/repository/payments.ts); "pending"
 * puede existir por datos de Team Manager pero no se crea desde aquí.
 * supabase/migrations/20260925120000_payments_player_id.sql,
 * 20260930130000_payments_method.sql
 */
export type Payment = {
  id: string;
  user_id: string | null;
  player_id: string | null;
  concept: string;
  amount: number;
  status: PaymentStatus;
  due_date: string | null;
  paid_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  season: string | null;
  method: PaymentMethod | null;
  /** Línea de tarifa que cierra el cobro (supabase/migrations/20261013100000_season_fee_lines.sql). */
  fee_code: string | null;
  /** Mes natural (1–12) que cubre una mensualidad; null en cobros únicos y cuotas antiguas. */
  billing_month: number | null;
};

export type FeeAudience = "base" | "senior" | "aficionados";
export type FeeLineKind = "once" | "monthly";

/** supabase/migrations/20261013100000_season_fee_lines.sql — tarifa por temporada y audiencia. */
export type SeasonFeeLine = {
  id: string;
  season: string;
  audience: FeeAudience;
  code: string;
  label: string;
  kind: FeeLineKind;
  /** null = importe sin fijar; no genera deuda. */
  amount: number | null;
  /** Solo mensualidad de base (players.pays_extended_monthly). */
  amount_extended: number | null;
  /** Meses naturales (1–12); vacío en kind "once". */
  months: number[];
  /**
   * Fecha límite (YYYY-MM-DD) de pagos únicos. Null = sin plazo (se trata como ya vencido).
   * No aplica a mensualidades (ahí el vencimiento es por mes de temporada).
   */
  due_date: string | null;
  sort_order: number;
};

/** supabase/migrations/20261001100000_payment_concepts.sql — catálogo propio del Portal. */
export type PaymentConcept = {
  id: string;
  concept: string;
  amount: number;
  /** Cuenta para "matrícula pagada" en /admin/pagos (ver lib/payments/repository/payments.ts). */
  is_matricula: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** supabase/migrations/20260831130000_clothing_warehouse.sql */

export type ClothingProductCategory =
  | "shirt_warmup"
  | "shirt_competition"
  | "jacket"
  | "pants_short"
  | "shorts"
  | "sweatshirt"
  | "pants_long"
  | "backpack"
  | "socks";

export type ClothingProductColor =
  | "blanco"
  | "negro"
  | "rojo"
  | "rojo_blanco"
  | "negro_blanco"
  | "rojo_negro";

export type ClothingProductBrand = "hummel" | "aqua_royal" | "joma" | "errea";

/** El pedido es solo la compra (20261202120000_clothing_partial_receipts.sql). */
export type ClothingOrderStatus = "draft" | "ordered" | "partially_received" | "received";

/** Estados del flujo anterior: solo aparecen en el historial de pedidos antiguos. */
export type ClothingLegacyOrderStatus = "at_serigraphy" | "returned_from_serigraphy" | "closed";

/** Fase de una prenda en stock, independiente del pedido. */
export type ClothingLotStage = "blank" | "at_serigraphy" | "ready";

export type ClothingSerigraphyBatchStatus = "sent" | "returned";

export type ClothingLocationType = "cabinet" | "shelf" | "box";

export type ClothingInventoryStatus = "pending_storage" | "stored";

export type ClothingInventorySourceType = "order" | "manual";

export type ClothingStockMovementKind = "delivery" | "write_off" | "return";

/** Matches `clothing_size` enum in Supabase. */
export type ClothingSize =
  | "xxs"
  | "xs"
  | "s"
  | "m"
  | "l"
  | "xl"
  | "xxl"
  | "3xl"
  | "4xl"
  | "5xl"
  | "104"
  | "110"
  | "116"
  | "122"
  | "128"
  | "134"
  | "140"
  | "146"
  | "152"
  | "164"
  | "176"
  | "one_size"
  | "sock_32_36"
  | "sock_36_40"
  | "sock_41_45"
  | "sock_46_48";

export type ClothingProduct = {
  id: string;
  model: string;
  brand: ClothingProductBrand;
  category: ClothingProductCategory;
  color: ClothingProductColor;
  season: string;
  is_active: boolean;
  is_shop_item: boolean;
  /** Llega sin personalizar y pasa por serigrafía antes de entregarse. */
  needs_serigraphy: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ClothingSupplierOrder = {
  id: string;
  reference: string;
  supplier_name: string;
  season: string;
  status: ClothingOrderStatus;
  /** Se dio por recibido aunque falten unidades. */
  receiving_closed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ClothingSupplierOrderStatusEvent = {
  id: string;
  order_id: string;
  status: ClothingOrderStatus | ClothingLegacyOrderStatus;
  changed_at: string;
  changed_by: string | null;
};

export type ClothingSupplierOrderLine = {
  id: string;
  order_id: string;
  product_id: string;
  size: ClothingSize;
  quantity_ordered: number;
  quantity_received: number;
  created_at: string;
};

/** Prenda de un pedido que se prevé entregar a un jugador (una fila = una unidad). */
export type ClothingPlannedDelivery = {
  id: string;
  order_id: string;
  player_id: string;
  product_id: string;
  size: ClothingSize;
  jersey_number: number | null;
  /** Null mientras no se haya entregado. */
  delivered_at: string | null;
  created_at: string;
};

export type ClothingStorageLocation = {
  id: string;
  parent_id: string | null;
  location_type: ClothingLocationType;
  label: string;
  code: string;
  season: string;
  sort_order: number;
  notes: string | null;
  created_at: string;
};

export type ClothingInventoryLot = {
  id: string;
  product_id: string;
  size: ClothingSize;
  quantity: number;
  status: ClothingInventoryStatus;
  storage_location_id: string | null;
  source_order_id: string | null;
  source_line_id: string | null;
  source_type: ClothingInventorySourceType;
  notes: string | null;
  returned_from_serigraphy_at: string | null;
  jersey_number: number | null;
  stage: ClothingLotStage;
  /** Llegada del pedido que la metió en stock. */
  source_receipt_id: string | null;
  /** Envío a serigrafía en el que está o del que volvió. */
  serigraphy_batch_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Una llegada de un pedido: lo que llegó de cada línea en esa remesa. */
export type ClothingOrderReceipt = {
  id: string;
  order_id: string;
  received_at: string;
  notes: string | null;
  /** Pasó a stock unidades anotadas antes de existir las llegadas. */
  is_backfill: boolean;
  lines: { line_id: string; quantity: number }[];
};

export type ClothingSerigraphyBatch = {
  id: string;
  reference: string;
  status: ClothingSerigraphyBatchStatus;
  sent_at: string;
  returned_at: string | null;
  notes: string | null;
};

/** Enriched types for UI snapshots */

export type ClothingOrderLineWithProduct = ClothingSupplierOrderLine & {
  product: ClothingProduct;
};

export type ClothingOrderWithLines = ClothingSupplierOrder & {
  lines: ClothingOrderLineWithProduct[];
};

export type ClothingOrderWithLinesAndEvents = ClothingOrderWithLines & {
  status_events: ClothingSupplierOrderStatusEvent[];
};

export type ClothingInventoryLotWithDetails = ClothingInventoryLot & {
  product: ClothingProduct;
  location_path: string | null;
};

export type ClothingStockMovement = {
  id: string;
  kind: ClothingStockMovementKind;
  lot_id: string | null;
  product_id: string;
  size: ClothingSize;
  quantity: number;
  recipient_name: string | null;
  notes: string | null;
  created_by: string | null;
  jersey_number: number | null;
  player_id: string | null;
  coach_id: string | null;
  related_movement_id: string | null;
  created_at: string;
};

export type ClothingDeliveryHistoryItem = ClothingStockMovement & {
  product: ClothingProduct;
  player_name: string;
};

/** Open delivery line still held by a player (delivered − returned). */
export type ClothingPossessionItem = {
  delivery_id: string;
  player_id: string;
  player_name: string;
  product_id: string;
  product: ClothingProduct;
  size: ClothingSize;
  jersey_number: number | null;
  quantity: number;
  delivered_at: string;
};

export type ClothingStorageLocationNode = ClothingStorageLocation & {
  children: ClothingStorageLocationNode[];
};
