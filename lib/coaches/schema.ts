import { z } from "zod";

import { CLOTHING_SIZES } from "@/lib/clothing/constants";
import { COACH_LEVELS } from "@/lib/coaches/constants";
import { GARMENT_CATEGORIES } from "@/lib/roster/garment-sizes";
import { STREET_TYPES } from "@/lib/roster/constants";
import {
  documentValidationMessage,
  isAcceptablePlayerDocument,
  normalizeDocumentId,
} from "@/lib/roster/document";
import {
  birthDateValidationMessage,
  isValidEmail,
  isValidPhone,
  isValidSpanishPostalCode,
} from "@/lib/roster/validators";

/** Campo opcional: vacío se guarda como `null`; si tiene texto, se valida. */
function optionalText(max: number, check?: (value: string) => string | null) {
  return z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .superRefine((value, ctx) => {
      const message = value && check ? check(value) : null;
      if (message) ctx.addIssue({ code: "custom", message });
    })
    .transform((value) => value || null);
}

export const coachSchema = z.object({
  first_name: z.string().trim().min(1, "Indica el nombre").max(80),
  last_name: z.string().trim().min(1, "Indica los apellidos").max(120),
  birth_date: optionalText(10, birthDateValidationMessage),
  dni: optionalText(20, (value) => {
    const id = normalizeDocumentId(value);
    return isAcceptablePlayerDocument(id) ? null : documentValidationMessage(id);
  }).transform((value) => (value ? normalizeDocumentId(value) : null)),
  email: optionalText(254, (value) => (isValidEmail(value) ? null : "Email no válido")),
  phone: optionalText(20, (value) =>
    isValidPhone(value) ? null : "Teléfono no válido. Usa 9 dígitos o prefijo +34",
  ),
  address_street_type: optionalText(20, (value) =>
    (STREET_TYPES as readonly string[]).includes(value) ? null : "Tipo de vía no válido",
  ),
  address_street: optionalText(120),
  address_number: optionalText(20),
  address_door: optionalText(30),
  address_postal_code: optionalText(5, (value) =>
    isValidSpanishPostalCode(value) ? null : "Código postal no válido",
  ),
  address_municipality: optionalText(80),
  address_province: optionalText(80),
  level: z.union([z.enum(COACH_LEVELS), z.literal("")]).transform((value) => value || null),
  clothing_size: z.union([z.enum(CLOTHING_SIZES), z.literal("")]).transform((value) => value || null),
  garment_sizes: z.partialRecord(z.enum(GARMENT_CATEGORIES), z.enum(CLOTHING_SIZES)),
  photo_taken: z.boolean(),
  license_completed: z.boolean(),
  spanish_license_completed: z.boolean(),
  player_id: z.union([z.string().uuid(), z.literal("")]).transform((value) => value || null),
});

export type CoachFormValues = z.input<typeof coachSchema>;
export type CoachData = z.output<typeof coachSchema>;

/** Primer mensaje de error de cada campo. */
export function coachFieldErrors(
  issues: { path: PropertyKey[]; message: string }[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}
