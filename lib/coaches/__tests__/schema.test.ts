import { describe, expect, it } from "vitest";

import { coachFieldErrors, coachSchema, type CoachFormValues } from "@/lib/coaches/schema";

const blank: CoachFormValues = {
  first_name: "Nombre",
  last_name: "Ficticio",
  birth_date: "",
  dni: "",
  email: "",
  phone: "",
  address_street_type: "",
  address_street: "",
  address_number: "",
  address_door: "",
  address_postal_code: "",
  address_municipality: "",
  address_province: "",
  level: "",
  clothing_size: "",
  garment_sizes: {},
  photo_taken: false,
  license_completed: false,
  spanish_license_completed: false,
  player_id: "",
};

describe("coachSchema", () => {
  it("solo exige nombre y apellidos; lo vacío se guarda como null", () => {
    const parsed = coachSchema.parse(blank);
    expect(parsed).toMatchObject({ dni: null, email: null, birth_date: null, level: null });
  });

  it("normaliza el DNI y acepta un pasaporte", () => {
    expect(coachSchema.parse({ ...blank, dni: "12.345.678-z" }).dni).toBe("12345678Z");
    expect(coachSchema.parse({ ...blank, dni: "pab123456" }).dni).toBe("PAB123456");
  });

  it("señala cada campo mal escrito", () => {
    const result = coachSchema.safeParse({
      ...blank,
      first_name: " ",
      dni: "12345678A",
      email: "nada",
      phone: "123",
      address_postal_code: "99",
      birth_date: "2999-01-01",
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(coachFieldErrors(result.error.issues)).sort()).toEqual(
      ["address_postal_code", "birth_date", "dni", "email", "first_name", "phone"].sort(),
    );
  });
});
