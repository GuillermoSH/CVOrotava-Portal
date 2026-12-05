import { GARMENT_CATEGORIES } from "@/lib/roster/garment-sizes";
import { z } from "zod";
import { PRESERVABLE_PLAYER_FIELDS } from "@/lib/roster/player-update";

import { CLOTHING_SIZES } from "@/lib/clothing/constants";
import {
  CONTACT_RELATIONSHIPS,
  PLAYER_GENDERS,
  STREET_TYPES,
  TEAM_CATEGORIES,
  TEAM_GENDERS,
} from "@/lib/roster/constants";
import {
  documentValidationMessage,
  isAcceptablePlayerDocument,
  isNieDocument,
  isSpanishNationality,
  normalizeDocumentId,
} from "@/lib/roster/document";
import {
  birthDateValidationMessage,
  isValidEmail,
  isValidPhone,
  isValidSpanishPostalCode,
} from "@/lib/roster/validators";

const blankToUndefined = (value: string | undefined) => {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : undefined;
};

export const playerContactInputSchema = z.object({
  full_name: z.string().trim().min(1, "Indica el nombre del contacto").max(120),
  relationship: z.enum(CONTACT_RELATIONSHIPS),
  phone: z
    .string()
    .trim()
    .min(1, "Indica el teléfono")
    .refine(isValidPhone, "Teléfono no válido. Usa 9 dígitos o prefijo +34"),
  email: z.string().trim().min(1, "Indica el email").refine(isValidEmail, "Email no válido"),
  is_primary: z.boolean().optional().default(false),
});

export const upsertPlayerSchema = z
  .object({
    first_name: z.string().trim().min(1, "Indica el nombre").max(80),
    last_name: z.string().trim().min(1, "Indica los apellidos").max(120),
    birth_date: z.string().trim().superRefine((value, ctx) => {
      const message = birthDateValidationMessage(value);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    dni: z
      .string()
      .trim()
      .min(1, "Indica el DNI, NIE o documento")
      .transform(normalizeDocumentId)
      .superRefine((value, ctx) => {
        if (!isAcceptablePlayerDocument(value)) {
          ctx.addIssue({ code: "custom", message: documentValidationMessage(value) });
        }
      }),
    team_id: z
      .union([z.string().uuid(), z.literal(""), z.null()])
      .optional()
      .transform((value) => (value ? value : null)),
    gender: z
      .union([z.enum(PLAYER_GENDERS), z.literal(""), z.null()])
      .optional()
      .transform((value) => (value ? value : null)),
    season: z.string().min(4).max(20),
    license_completed: z.boolean().optional().default(false),
    spanish_license_completed: z.boolean().optional().default(false),
    registration_papers_received: z.boolean().optional().default(false),
    docs_delivered_to_family: z.boolean().optional().default(false),
    docs_delivered_at: z
      .string()
      .optional()
      .nullable()
      .transform((value) => (value && value.trim() ? value.trim() : null))
      .refine(
        (value) =>
          value === null ||
          /^\d{4}-\d{2}-\d{2}$/.test(value) ||
          !Number.isNaN(Date.parse(value)),
        "Fecha de docs no válida",
      ),
    photo_taken: z.boolean().optional().default(false),
    photo_consent: z.boolean().optional().default(false),
    in_whatsapp_group: z.boolean().optional().default(false),
    medical_notes: z.string().max(2000).optional().transform(blankToUndefined),
    clothing_size: z.enum(CLOTHING_SIZES).nullable().optional(),
    address: z.string().max(300).optional().transform(blankToUndefined),
    address_street_type: z
      .string()
      .trim()
      .min(1, "Indica el tipo de vía")
      .refine(
        (value): value is (typeof STREET_TYPES)[number] =>
          (STREET_TYPES as readonly string[]).includes(value),
        "Indica el tipo de vía",
      ),
    address_street: z.string().trim().min(1, "Indica la vía").max(120),
    address_number: z.string().trim().min(1, "Indica el número").max(20),
    address_door: z.string().max(30).optional().transform(blankToUndefined),
    address_postal_code: z
      .string()
      .trim()
      .min(1, "Indica el código postal")
      .refine(isValidSpanishPostalCode, "Código postal no válido"),
    address_municipality: z.string().trim().min(1, "Indica el municipio").max(80),
    address_province: z.string().trim().min(1, "Indica la provincia").max(80),
    birth_country: z.string().max(80).optional().transform(blankToUndefined),
    nationality: z
      .string()
      .max(80)
      .optional()
      .transform(blankToUndefined)
      .transform((value) => (value && !isSpanishNationality(value) ? value : undefined)),
    pays_extended_monthly: z.boolean().optional().default(false),
    pays_as_senior: z.boolean().optional().default(false),
    jersey_number: z.number().int().min(0, "El dorsal va de 0 a 99").max(99, "El dorsal va de 0 a 99").nullable().optional(),
    garment_sizes: z
      .partialRecord(z.enum(GARMENT_CATEGORIES), z.enum(CLOTHING_SIZES))
      .optional(),
    is_active: z.boolean().optional().default(true),
    contacts: z.array(playerContactInputSchema).min(1, "Indica un contacto").max(2),
  })
  .superRefine((value, ctx) => {
    if (isNieDocument(value.dni) && !value.birth_country) {
      ctx.addIssue({
        code: "custom",
        message: "Indica el país de nacimiento",
        path: ["birth_country"],
      });
    }
  });

export const createPlayerSchema = upsertPlayerSchema;

/**
 * Alta rápida: solo nombre/apellidos (+ equipo opcional) para tener al jugador
 * ya en el sistema mientras llegan papeles, foto y pago. El resto de la ficha
 * (DNI, dirección, contactos...) se completa después editando al jugador.
 */
export const quickCreatePlayerSchema = z.object({
  first_name: z.string().trim().min(1, "Indica el nombre").max(80),
  last_name: z.string().trim().min(1, "Indica los apellidos").max(120),
  team_id: z
    .union([z.string().uuid(), z.literal(""), z.null()])
    .optional()
    .transform((value) => (value ? value : null)),
  season: z.string().min(4).max(20),
});

export const updatePlayerSchema = upsertPlayerSchema.and(
  z.object({
    id: z.string().uuid(),
    /** Campos que la ficha no tocó: se conserva el valor actual de la base de datos. */
    preserve_fields: z.array(z.enum(PRESERVABLE_PLAYER_FIELDS)).max(20).optional(),
  }),
);

export const createTeamSchema = z
  .object({
    name: z.string().trim().min(1, "Indica el nombre del equipo").max(80),
    category: z.enum(TEAM_CATEGORIES),
    gender: z.enum(TEAM_GENDERS),
    season: z.string().min(4).max(20),
  })
  .superRefine((value, ctx) => {
    if (value.gender === "mixed" && value.category !== "aficionados") {
      ctx.addIssue({
        code: "custom",
        message: "Mixto solo está disponible en aficionados",
        path: ["gender"],
      });
    }
  });

export const setPlayerActiveSchema = z.object({
  id: z.string().uuid(),
  is_active: z.boolean(),
});

export const PLAYER_LIST_TOGGLE_FIELD_VALUES = [
  "registration_papers_received",
  "docs_delivered_to_family",
  "photo_taken",
  "license_completed",
  "spanish_license_completed",
  "in_whatsapp_group",
] as const;

export const updatePlayerChecklistFieldSchema = z.object({
  id: z.string().uuid(),
  field: z.enum(PLAYER_LIST_TOGGLE_FIELD_VALUES),
  value: z.boolean(),
});

/** Campos que se marcan en lote: los del listado + autoriza fotos. */
export const PLAYER_BULK_FIELD_VALUES = [...PLAYER_LIST_TOGGLE_FIELD_VALUES, "photo_consent"] as const;

export const bulkUpdatePlayerChecklistSchema = z.object({
  player_ids: z.array(z.string().uuid()).min(1, "Selecciona al menos un jugador").max(2000),
  field: z.enum(PLAYER_BULK_FIELD_VALUES),
  value: z.boolean(),
});

export const PLAYER_FEE_MODES = ["standard", "extended", "senior"] as const;

export const bulkSetPlayersFeeModeSchema = z.object({
  player_ids: z.array(z.string().uuid()).min(1, "Selecciona al menos un jugador").max(2000),
  mode: z.enum(PLAYER_FEE_MODES),
});

export const bulkSetPlayersActiveSchema = z.object({
  player_ids: z.array(z.string().uuid()).min(1, "Selecciona al menos un jugador").max(2000),
  is_active: z.boolean(),
});

export const bulkSetPlayersTeamSchema = z.object({
  player_ids: z.array(z.string().uuid()).min(1, "Selecciona al menos un jugador").max(2000),
  team_id: z.string().uuid().nullable(),
});

export const deletePlayersSchema = z.object({
  player_ids: z
    .array(z.string().uuid())
    .min(1, "Selecciona al menos un jugador")
    .max(200),
});
