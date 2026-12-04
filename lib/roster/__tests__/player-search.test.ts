import { describe, expect, it } from "vitest";

import {
  compactDocument,
  idSearchKeys,
  matchesIdSearch,
  phoneDigits,
} from "@/lib/roster/player-search";

describe("idSearchKeys", () => {
  it("teléfono con o sin espacios, guiones o prefijo", () => {
    expect(idSearchKeys("600 11 22 33").phone).toBe("600112233");
    expect(idSearchKeys("+34 600-112-233").phone).toBe("34600112233");
  });

  it("documento con letra, puntos o guion", () => {
    expect(idSearchKeys("12.345.678-A").document).toBe("12345678a");
    expect(idSearchKeys("x1234567l").document).toBe("x1234567l");
  });

  it("busca desde el primer dígito; sin dígitos no es teléfono ni DNI", () => {
    expect(idSearchKeys("6")).toEqual({ phone: "6", document: "6" });
    expect(idSearchKeys("x").document).toBeNull();
    expect(idSearchKeys("maria").document).toBeNull();
    expect(idSearchKeys("maria").phone).toBeNull();
  });
});

describe("matchesIdSearch", () => {
  const player = { dni: "12345678A", phones: ["+34 600 11 22 33", null] };

  it("encuentra por el principio del teléfono, con o sin prefijo +34", () => {
    expect(matchesIdSearch(idSearchKeys("600112233"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("600 11 22"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("+34 600"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("699 99 99"), player)).toBe(false);
  });

  it("no coincide con números del medio del teléfono", () => {
    expect(matchesIdSearch(idSearchKeys("112233"), player)).toBe(false);
  });

  it("encuentra por el principio del DNI, con o sin separadores y en minúsculas", () => {
    expect(matchesIdSearch(idSearchKeys("12345678-a"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("123"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("87654321"), player)).toBe(false);
  });

  it("con un solo dígito ya coincide por el principio", () => {
    expect(matchesIdSearch(idSearchKeys("6"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("1"), player)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("9"), player)).toBe(false);
  });

  it("no coincide con números del medio del DNI", () => {
    expect(matchesIdSearch(idSearchKeys("5678a"), player)).toBe(false);
    expect(matchesIdSearch(idSearchKeys("671"), { dni: "12671345B", phones: [] })).toBe(false);
  });

  it("NIE con o sin la letra inicial", () => {
    const nie = { dni: "X1234567L", phones: [] };
    expect(matchesIdSearch(idSearchKeys("x123"), nie)).toBe(true);
    expect(matchesIdSearch(idSearchKeys("1234567"), nie)).toBe(true);
  });

  it("sin DNI ni teléfonos no coincide", () => {
    expect(matchesIdSearch(idSearchKeys("12345678"), { dni: null, phones: [] })).toBe(false);
  });
});

describe("normalizadores", () => {
  it("quitan el formato", () => {
    expect(phoneDigits("(+34) 922-33.44")).toBe("349223344");
    expect(compactDocument(" Y-1234567·Z ")).toBe("y1234567z");
    expect(phoneDigits(null)).toBe("");
  });
});
