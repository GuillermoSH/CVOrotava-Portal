import { describe, expect, it } from "vitest";

import { defaultSeasonFilter, seasonOfDate } from "@/lib/season";

describe("defaultSeasonFilter", () => {
  it("abre en la temporada actual si tiene algo", () => {
    expect(defaultSeasonFilter(["2025-26", "2026-27"], "2026-27")).toBe("2026-27");
  });

  it("abre en todas si la actual aún está vacía", () => {
    expect(defaultSeasonFilter(["2025-26"], "2026-27")).toBe("all");
  });
});

describe("seasonOfDate", () => {
  it("cambia de temporada el 1 de septiembre", () => {
    expect(seasonOfDate("2026-08-31T12:00:00Z")).toBe("2025-26");
    expect(seasonOfDate("2026-09-01T12:00:00Z")).toBe("2026-27");
  });
});
