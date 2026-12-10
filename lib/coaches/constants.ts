/** Constantes de la ficha de entrenador. Seguro en cliente y servidor. */

import type { GarmentCategory } from "@/lib/roster/garment-sizes";
import type { ClothingSize } from "@/lib/types/db";

export const COACH_LEVELS = [
  "sin_titulacion",
  "en_formacion",
  "nivel_1",
  "nivel_2",
  "nivel_3",
] as const;

export type CoachLevel = (typeof COACH_LEVELS)[number];

export const COACH_LEVEL_LABELS: Record<CoachLevel, string> = {
  sin_titulacion: "Sin titulación",
  en_formacion: "En formación",
  nivel_1: "Nivel I",
  nivel_2: "Nivel II",
  nivel_3: "Nivel III",
};

export function formatCoachLevel(level: CoachLevel | null): string {
  return level ? COACH_LEVEL_LABELS[level] : "Nivel sin indicar";
}

export function coachPhotoObjectPath(coachId: string): string {
  return `${coachId}/avatar.webp`;
}

export function coachPhotoRoute(
  coachId: string,
  opts?: { inline?: boolean; thumb?: boolean },
): string {
  const base = `/admin/entrenadores/${coachId}/foto`;
  if (opts?.thumb) return `${base}?thumb=1`;
  return opts?.inline ? `${base}?inline=1` : base;
}

export type Coach = {
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  dni: string | null;
  email: string | null;
  phone: string | null;
  address_street_type: string | null;
  address_street: string | null;
  address_number: string | null;
  address_door: string | null;
  address_postal_code: string | null;
  address_municipality: string | null;
  address_province: string | null;
  level: CoachLevel | null;
  photo_path: string | null;
  is_active: boolean;
  clothing_size: ClothingSize | null;
  garment_sizes: Partial<Record<GarmentCategory, ClothingSize>>;
  photo_taken: boolean;
  license_completed: boolean;
  spanish_license_completed: boolean;
  /** Persona de la que cuelga esta ficha. */
  person_id: string | null;
  /** Ficha de jugador de la que se trajeron los datos. */
  player_id: string | null;
  /** Cuenta de acceso vinculada. */
  user_id: string | null;
};
