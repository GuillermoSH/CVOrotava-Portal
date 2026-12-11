import { describe, expect, it } from "vitest";

import { signupWhatsappUrl, timeAgo } from "@/lib/signup/format";

const NOW = new Date("2026-12-11T12:00:00Z");

describe("timeAgo", () => {
  it.each([
    ["2026-12-11T11:59:40Z", "ahora"],
    ["2026-12-11T11:15:00Z", "hace 45 min"],
    ["2026-12-11T09:00:00Z", "hace 3 h"],
    ["2026-12-10T23:00:00Z", "ayer"],
    ["2026-12-08T12:00:00Z", "hace 3 días"],
  ])("%s → %s", (iso, expected) => {
    expect(timeAgo(iso, NOW)).toBe(expected);
  });
});

describe("signupWhatsappUrl", () => {
  it("añade el prefijo español y el nombre en el mensaje", () => {
    const url = signupWhatsappUrl("600000000", "Jugadora De Prueba");
    expect(url).toContain("https://wa.me/34600000000?text=");
    expect(decodeURIComponent(url ?? "")).toContain("Jugadora De Prueba");
  });

  it("sin teléfono no hay enlace", () => {
    expect(signupWhatsappUrl(null, "Jugadora De Prueba")).toBeNull();
  });
});
