import { describe, expect, it } from "vitest";

import type { Coach } from "@/lib/coaches/constants";
import { COACH_LEVEL_NONE, filterCoaches, type CoachListFilter } from "@/lib/coaches/list-filter";

function coach(overrides: Partial<Coach>): Coach {
  return {
    id: "1",
    first_name: "María",
    last_name: "Prueba",
    dni: "00000000T",
    email: "maria@example.com",
    phone: "600 11 22 33",
    level: "nivel_1",
    is_active: true,
    photo_taken: true,
    license_completed: true,
    spanish_license_completed: true,
    ...overrides,
  } as Coach;
}

const none: CoachListFilter = { query: "", levels: [], pending: [], showInactive: false };

const ids = (list: Coach[]) => list.map((row) => row.id);

describe("filterCoaches", () => {
  const rows = [
    coach({ id: "ok" }),
    coach({ id: "baja", is_active: false }),
    coach({
      id: "pendiente",
      first_name: "Juan",
      dni: null,
      email: null,
      phone: null,
      level: null,
      spanish_license_completed: false,
    }),
  ];

  it("oculta las bajas salvo que se pidan", () => {
    expect(ids(filterCoaches(rows, none))).toEqual(["ok", "pendiente"]);
    expect(ids(filterCoaches(rows, { ...none, showInactive: true }))).toHaveLength(3);
  });

  it("busca sin tildes y por teléfono sin espacios", () => {
    expect(ids(filterCoaches(rows, { ...none, query: "maria" }))).toEqual(["ok"]);
    expect(ids(filterCoaches(rows, { ...none, query: "600112233" }))).toEqual(["ok"]);
    expect(ids(filterCoaches(rows, { ...none, query: "00000000t" }))).toEqual(["ok"]);
  });

  it("filtra por nivel, incluido el que no está indicado", () => {
    expect(ids(filterCoaches(rows, { ...none, levels: [COACH_LEVEL_NONE] }))).toEqual([
      "pendiente",
    ]);
  });

  it("filtra por pasos del alta que faltan", () => {
    expect(ids(filterCoaches(rows, { ...none, pending: ["alta"] }))).toEqual(["pendiente"]);
    expect(ids(filterCoaches(rows, { ...none, pending: ["foto"] }))).toEqual([]);
    expect(ids(filterCoaches(rows, { ...none, pending: ["foto", "espanola"] }))).toEqual([
      "pendiente",
    ]);
  });
});
