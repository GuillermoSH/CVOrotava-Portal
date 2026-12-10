import { describe, expect, it } from "vitest";

import { coachValuesFromPlayer, fillEmptyCoachValues } from "@/lib/coaches/player-import";
import type { CoachFormValues } from "@/lib/coaches/schema";
import type { PlayerWithDetails } from "@/lib/types/db";

const player = {
  first_name: "Jugadora",
  last_name: "Ficticia",
  dni: "12345678Z",
  photo_taken: true,
  license_completed: true,
  contacts: [
    { relationship: "madre", email: "madre@example.test", phone: "600000001" },
    { relationship: "jugador", email: "ella@example.test", phone: "600000002" },
  ],
} as unknown as PlayerWithDetails;

describe("datos de jugador en la ficha de entrenador", () => {
  it("usa el contacto del propio jugador y no copia las licencias", () => {
    const data = coachValuesFromPlayer(player);
    expect(data.email).toBe("ella@example.test");
    expect(data).not.toHaveProperty("license_completed");
  });

  it("solo rellena lo vacío", () => {
    const values = {
      first_name: "Escrito",
      dni: "",
      photo_taken: false,
      garment_sizes: {},
    } as unknown as CoachFormValues;
    const result = fillEmptyCoachValues(values, coachValuesFromPlayer(player));
    expect(result).toMatchObject({ first_name: "Escrito", dni: "12345678Z", photo_taken: true });
  });
});
