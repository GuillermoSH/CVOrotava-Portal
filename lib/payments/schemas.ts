import { z } from "zod";

import { PAYMENT_METHODS } from "@/lib/payments/constants";

const paidDateSchema = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");

/** Línea de tarifa que cierra el cobro; ambos null = cobro libre ("Otro"). */
const feeTargetFields = {
  fee_code: z.string().trim().min(1).max(60).nullish(),
  billing_month: z.coerce.number().int().min(1).max(12).nullish(),
};

export const registerPaymentSchema = z.object({
  player_id: z.string().uuid("Jugador no válido"),
  concept: z.string().trim().min(1, "Indica el concepto").max(120),
  amount: z.coerce.number().positive("El importe debe ser mayor que 0"),
  paid_date: paidDateSchema,
  method: z.enum(PAYMENT_METHODS),
  notes: z.string().trim().max(500).optional(),
  ...feeTargetFields,
});

export type RegisterPaymentInput = z.infer<typeof registerPaymentSchema>;

/** Marcar a un jugador como exento de pagos en su temporada, con motivo opcional. */
export const setExemptionSchema = z.object({
  player_id: z.string().uuid("Jugador no válido"),
  reason: z
    .string()
    .trim()
    .max(200, "El motivo es demasiado largo")
    .nullish()
    .transform((value) => value || null),
});

export const removeExemptionSchema = z.object({
  player_id: z.string().uuid("Jugador no válido"),
});

/** Registro en bloque: mismo concepto/fecha/método, importe propio de cada jugador. */
export const registerBulkPaymentsSchema = z.object({
  entries: z
    .array(
      z.object({
        player_id: z.string().uuid("Jugador no válido"),
        amount: z.coerce.number().positive("El importe debe ser mayor que 0"),
      }),
    )
    .min(1, "Selecciona al menos un jugador")
    .max(500),
  concept: z.string().trim().min(1, "Indica el concepto").max(120),
  paid_date: paidDateSchema,
  method: z.enum(PAYMENT_METHODS),
  notes: z.string().trim().max(500).optional(),
  ...feeTargetFields,
});

export type RegisterBulkPaymentsInput = z.infer<typeof registerBulkPaymentsSchema>;

export const updatePaymentMethodSchema = z.object({
  id: z.string().uuid("Cobro no válido"),
  method: z.enum(PAYMENT_METHODS),
});

/** Asigna un cobro libre (o de más) a una línea de tarifa de la temporada. */
export const assignPaymentFeeSchema = z.object({
  id: z.string().uuid("Cobro no válido"),
  fee_code: z.string().trim().min(1).max(60),
  billing_month: z.coerce.number().int().min(1).max(12).nullish(),
});

const waiverTargetSchema = z.object({
  player_id: z.string().uuid("Jugador no válido"),
  fee_code: z.string().trim().min(1).max(60),
  /** Mes natural de la mensualidad; vacío o 0 para conceptos únicos. */
  billing_month: z.number().int().min(0).max(12).default(0),
});

/** Anular (no cobrar) lo pendiente de un concepto/mes de la temporada actual. */
export const setWaiverSchema = waiverTargetSchema.extend({
  amount: z.coerce.number().positive("El importe debe ser mayor que 0"),
  reason: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
});

/** Explicar lo cobrado de más en un concepto/mes. */
export const justifySchema = waiverTargetSchema.extend({
  reason: z.string().trim().min(1, "Indica el motivo").max(200, "Máximo 200 caracteres"),
});

/** Volver a cobrar: deshace la anulación de ese concepto/mes. */
export const removeWaiverSchema = waiverTargetSchema;

/** Cobro puntual a un grupo, con el importe de cada jugador. */
export const createChargeSchema = z.object({
  label: z.string().trim().min(1, "Indica el concepto").max(80),
  due_date: paidDateSchema.nullish().transform((value) => value ?? null),
  entries: z
    .array(
      z.object({
        player_id: z.string().uuid("Jugador no válido"),
        amount: z.coerce.number().positive("El importe debe ser mayor que 0").max(10000),
      }),
    )
    .min(1, "Selecciona al menos un jugador")
    .max(500)
    .refine(
      (entries) => new Set(entries.map((e) => e.player_id)).size === entries.length,
      "Hay un jugador repetido",
    ),
});

export const deleteChargeSchema = z.object({ charge_id: z.string().uuid() });

export const deletePaymentSchema = z.object({
  id: z.string().uuid("Cobro no válido"),
});

const seasonSchema = z.string().trim().regex(/^\d{4}-\d{2}$/, "Temporada no válida");

export const feeAudienceSchema = z.enum(["base", "senior", "aficionados"]);

const optionalAmount = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z.coerce.number().positive("El importe debe ser mayor que 0").nullable(),
);

const optionalDueDate = z.preprocess(
  (value) => (value === "" || value === undefined || value === null ? null : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida")
    .nullable(),
);

export const upsertFeeLineSchema = z
  .object({
    id: z.string().uuid().optional(),
    season: seasonSchema,
    audience: feeAudienceSchema,
    code: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[a-z0-9_]+$/, "Código no válido"),
    label: z.string().trim().min(1, "Indica el nombre").max(80),
    kind: z.enum(["once", "monthly"]),
    amount: optionalAmount,
    amount_extended: optionalAmount,
    months: z.array(z.number().int().min(1).max(12)).max(12),
    due_date: optionalDueDate,
  })
  .refine((value) => value.kind === "once" || value.months.length > 0, {
    message: "Elige al menos un mes",
    path: ["months"],
  });

export type UpsertFeeLineInput = z.infer<typeof upsertFeeLineSchema>;

export const copySeasonFeesSchema = z.object({
  from_season: seasonSchema,
  to_season: seasonSchema,
});
