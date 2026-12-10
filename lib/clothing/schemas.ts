import { z } from "zod";

import {
  CLOTHING_BRANDS,
  CLOTHING_CATEGORIES,
  CLOTHING_COLORS,
  CLOTHING_SIZES,
  LOCATION_TYPES,
  ORDER_STATUSES,
} from "@/lib/clothing/constants";

export const orderLineSchema = z.object({
  product_id: z.string().uuid(),
  size: z.enum(CLOTHING_SIZES),
  quantity_ordered: z.coerce.number().int().min(1).max(9999),
});

/** Una prenda del pedido prevista para un jugador (una unidad, con dorsal si lleva). */
export const plannedDeliveryRowSchema = z.object({
  player_id: z.string().uuid(),
  product_id: z.string().uuid(),
  size: z.enum(CLOTHING_SIZES),
  jersey_number: z.number().int().min(0).max(99).nullable().default(null),
});

export const createOrderSchema = z.object({
  reference: z.string().min(2).max(40).optional(),
  supplier_name: z.string().min(1).max(120),
  season: z.string().min(4).max(20),
  notes: z.string().max(2000).optional(),
  lines: z.array(orderLineSchema).min(1),
  planned: z.array(plannedDeliveryRowSchema).max(1000).optional().default([]),
});

export const updateDraftOrderSchema = z.object({
  order_id: z.string().uuid(),
  supplier_name: z.string().min(1).max(120),
  season: z.string().min(4).max(20),
  notes: z.string().max(2000).optional(),
  lines: z.array(orderLineSchema).min(1),
  planned: z.array(plannedDeliveryRowSchema).max(1000).optional().default([]),
});

export const setOrderPlannedSchema = z.object({
  order_id: z.string().uuid(),
  planned: z.array(plannedDeliveryRowSchema).max(1000),
});

export const deleteDraftOrderSchema = z.object({
  order_id: z.string().uuid(),
});

export const updateOrderStatusSchema = z.object({
  order_id: z.string().uuid(),
  status: z.enum(ORDER_STATUSES),
});

export const createLocationSchema = z.object({
  parent_id: z.string().uuid().nullable(),
  location_type: z.enum(LOCATION_TYPES),
  label: z.string().min(1).max(80),
  code: z.string().min(1).max(40),
  season: z.string().min(4).max(20),
  notes: z.string().max(500).optional(),
});

export const assignInventorySchema = z.object({
  lot_id: z.string().uuid(),
  storage_location_id: z.string().uuid(),
});

export const createManualInventorySchema = z
  .object({
    product_id: z.string().uuid(),
    size: z.enum(CLOTHING_SIZES),
    quantity: z.coerce.number().int().min(1).max(9999),
    storage_location_id: z.string().uuid().nullable().optional(),
    notes: z.string().max(500).optional(),
    jersey_number: z.number().int().min(0).max(99).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.jersey_number != null && value.quantity !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "Una prenda con dorsal es una sola unidad",
        path: ["quantity"],
      });
    }
  });

const manualInventoryBatchLineSchema = z
  .object({
    size: z.enum(CLOTHING_SIZES),
    quantity: z.coerce.number().int().min(1).max(9999),
    jersey_number: z.number().int().min(0).max(99).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.jersey_number != null && value.quantity !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "Una prenda con dorsal es una sola unidad",
        path: ["quantity"],
      });
    }
  });

export const createManualInventoryBatchSchema = z.object({
  product_id: z.string().uuid(),
  storage_location_id: z.string().uuid().nullable().optional(),
  notes: z.string().max(500).optional(),
  lines: z.array(manualInventoryBatchLineSchema).min(1),
});

const stockOutLineSchema = z.object({
  product_id: z.string().uuid(),
  size: z.enum(CLOTHING_SIZES),
  storage_location_id: z.string().uuid().nullable(),
  quantity: z.coerce.number().int().min(1).max(9999),
  jersey_number: z.number().int().min(0).max(99).nullable().optional(),
});

/** A quién afecta un movimiento: un jugador o un entrenador, uno de los dos. */
const holderShape = {
  player_id: z.string().uuid().optional(),
  coach_id: z.string().uuid().optional(),
};

function requireOneHolder(
  value: { player_id?: string; coach_id?: string },
  ctx: z.RefinementCtx,
) {
  if (Boolean(value.player_id) === Boolean(value.coach_id)) {
    ctx.addIssue({ code: "custom", message: "Indica a quién", path: ["player_id"] });
  }
}

export const deliverInventorySchema = z
  .object({
    ...holderShape,
    notes: z.string().max(500).optional(),
    lines: z.array(stockOutLineSchema).min(1),
  })
  .superRefine(requireOneHolder);

export const writeOffInventorySchema = z.object({
  storage_location_id: z.string().uuid().nullable(),
  notes: z.string().max(500).optional(),
  lines: z.array(stockOutLineSchema).min(1),
});

const returnInventoryBaseSchema = z.object({
  ...holderShape,
  product_id: z.string().uuid(),
  size: z.enum(CLOTHING_SIZES),
  quantity: z.coerce.number().int().min(1).max(9999),
  jersey_number: z.number().int().min(0).max(99).nullable().optional(),
  related_movement_id: z.string().uuid().nullable().optional(),
  storage_location_id: z.string().uuid().nullable().optional(),
  notes: z.string().max(500).optional(),
});

export const returnInventorySchema = returnInventoryBaseSchema.superRefine((value, ctx) => {
  requireOneHolder(value, ctx);
  if (value.jersey_number != null && value.quantity !== 1) {
    ctx.addIssue({
      code: "custom",
      message: "Una prenda con dorsal es una sola unidad",
      path: ["quantity"],
    });
  }
});

export const changePlayerClothingSizeSchema = z
  .object({
    ...holderShape,
    return_line: returnInventoryBaseSchema.omit({ player_id: true, coach_id: true }),
    deliver_line: stockOutLineSchema,
    notes: z.string().max(500).optional(),
    update_clothing_size_preference: z.boolean().optional().default(false),
  })
  .superRefine(requireOneHolder);

export const assignJerseyNumbersSchema = z.object({
  lot_id: z.string().uuid(),
  jersey_numbers: z.array(z.coerce.number().int().min(0).max(99)).min(1),
});

export const createProductSchema = z.object({
  model: z.string().min(1).max(120),
  brand: z.enum(CLOTHING_BRANDS),
  category: z.enum(CLOTHING_CATEGORIES),
  color: z.enum(CLOTHING_COLORS),
  season: z.string().min(4).max(20),
  is_shop_item: z.boolean().optional().default(false),
  needs_serigraphy: z.boolean().optional(),
  notes: z.string().max(500).optional(),
});

export const updateProductSchema = createProductSchema.extend({
  id: z.string().uuid(),
  is_active: z.boolean().optional(),
});

const lineQuantitySchema = z.object({
  line_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(9999),
});

/** Una llegada del pedido: lo que ha llegado de cada línea. */
export const registerReceiptSchema = z.object({
  order_id: z.string().uuid(),
  lines: z.array(lineQuantitySchema).min(1, "Indica al menos una prenda que haya llegado"),
  notes: z.string().max(300).optional(),
});

export const orderIdSchema = z.object({ order_id: z.string().uuid() });

export const receiptIdSchema = z.object({ receipt_id: z.string().uuid() });

export const setReceivingClosedSchema = z.object({
  order_id: z.string().uuid(),
  closed: z.boolean(),
});

const lotQuantitySchema = z.object({
  lot_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(9999),
});

export const sendToSerigraphySchema = z.object({
  items: z.array(lotQuantitySchema).min(1, "Elige al menos una prenda para enviar"),
  notes: z.string().max(300).optional(),
});

/** Vuelta de serigrafía: todo el envío (sin `items`) o solo parte. */
export const returnSerigraphySchema = z.object({
  batch_id: z.string().uuid(),
  items: z.array(lotQuantitySchema).min(1).optional(),
});

export const updateLocationSchema = createLocationSchema.extend({
  id: z.string().uuid(),
});

export const moveLocationSchema = z.object({
  id: z.string().uuid(),
  parent_id: z.string().uuid().nullable(),
});
