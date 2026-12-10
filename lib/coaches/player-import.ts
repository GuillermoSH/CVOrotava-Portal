import type { CoachFormValues } from "@/lib/coaches/schema";
import type { PlayerWithDetails } from "@/lib/types/db";

export type PlayerImport = Partial<CoachFormValues>;

/**
 * Lo que comparten las dos fichas de una persona. Quedan fuera las licencias (son otras como
 * entrenador) y los contactos de familiares: solo vale el teléfono y correo del propio jugador.
 */
export function coachValuesFromPlayer(player: PlayerWithDetails): PlayerImport {
  const own = player.contacts.find((contact) => contact.relationship === "jugador");
  return {
    first_name: player.first_name,
    last_name: player.last_name,
    birth_date: player.birth_date ?? "",
    dni: player.dni ?? "",
    email: own?.email ?? "",
    phone: own?.phone ?? "",
    address_street_type: player.address_street_type ?? "",
    address_street: player.address_street ?? "",
    address_number: player.address_number ?? "",
    address_door: player.address_door ?? "",
    address_postal_code: player.address_postal_code ?? "",
    address_municipality: player.address_municipality ?? "",
    address_province: player.address_province ?? "",
    clothing_size: player.clothing_size ?? "",
    garment_sizes: player.garment_sizes ?? {},
    photo_taken: player.photo_taken,
  };
}

const isEmpty = (value: unknown) =>
  value === "" ||
  value === false ||
  value == null ||
  (typeof value === "object" && Object.keys(value).length === 0);

/** Rellena solo lo que está vacío: nunca pisa lo ya escrito. */
export function fillEmptyCoachValues(
  values: CoachFormValues,
  incoming: PlayerImport,
): CoachFormValues {
  const filled = Object.entries(incoming).filter(
    ([key, value]) => !isEmpty(value) && isEmpty(values[key as keyof CoachFormValues]),
  );
  return { ...values, ...Object.fromEntries(filled) };
}
