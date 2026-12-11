import { describe, expect, it, vi } from "vitest";

import { renderSignupEmail } from "@/lib/signup/email";
import { handleSignup, type SignupDeps } from "@/lib/signup/handler";
import { parseSignup } from "@/lib/signup/validation";

const NOW = new Date("2026-12-11T12:00:00Z");
const SECRET = "secreto-de-prueba";

const valid = {
  name: "Jugadora De Prueba",
  birthdate: "2015-03-09",
  contact: "prueba@example.com",
  message: "Hola",
  consent: true,
};

function deps(over: Partial<SignupDeps> = {}): SignupDeps {
  return {
    secret: SECRET,
    now: () => NOW,
    countSince: vi.fn().mockResolvedValue(0),
    insert: vi.fn().mockResolvedValue("id-1"),
    notify: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

const call = (body: unknown, d: SignupDeps, secret: string | null = SECRET) =>
  handleSignup({ secret, clientIp: "203.0.113.7", body: JSON.stringify(body) }, d);

describe("parseSignup", () => {
  it("separa el contacto en email o teléfono", () => {
    expect(parseSignup(valid, NOW)).toMatchObject({
      ok: true,
      data: { contactEmail: "prueba@example.com", contactPhone: null },
    });
    expect(parseSignup({ ...valid, contact: "600 00 00 00" }, NOW)).toMatchObject({
      ok: true,
      data: { contactEmail: null, contactPhone: "600000000" },
    });
  });

  it.each([
    ["name", { name: "María" }],
    ["name", { name: "Juan 123" }],
    ["birthdate", { birthdate: "2027-01-01" }],
    ["birthdate", { birthdate: "1900-01-01" }],
    ["birthdate", { birthdate: "2015-02-31" }],
    ["contact", { contact: "abc123456789" }],
    ["contact", { contact: "a@b.c" }],
    ["consent", { consent: false }],
    ["message", { message: "x".repeat(1001) }],
  ])("rechaza %s no válido", (field, patch) => {
    const result = parseSignup({ ...valid, ...patch }, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toHaveProperty(field);
  });

  it("solo guarda el interés de mayores de edad", () => {
    expect(parseSignup({ ...valid, interest: "Senior" }, NOW)).toMatchObject({ data: { interest: null } });
    expect(parseSignup({ ...valid, birthdate: "1990-01-01", interest: "Senior" }, NOW)).toMatchObject({
      data: { interest: "Senior" },
    });
  });
});

describe("handleSignup", () => {
  it("guarda y avisa", async () => {
    const d = deps();
    expect((await call(valid, d)).status).toBe(201);
    expect(d.insert).toHaveBeenCalledOnce();
    expect(d.notify).toHaveBeenCalledOnce();
  });

  it("sin secreto configurado no responde", async () => {
    const d = deps({ secret: null });
    expect((await call(valid, d)).status).toBe(503);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it.each([null, "", "otro"])("rechaza el secreto %j", async (secret) => {
    const d = deps();
    expect((await call(valid, d, secret)).status).toBe(401);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it("el campo trampa responde bien sin guardar nada", async () => {
    const d = deps();
    expect((await call({ ...valid, website: "spam" }, d)).status).toBe(201);
    expect(d.insert).not.toHaveBeenCalled();
    expect(d.notify).not.toHaveBeenCalled();
  });

  it("limita los envíos por IP", async () => {
    const d = deps({ countSince: vi.fn().mockResolvedValue(5) });
    expect((await call(valid, d)).status).toBe(429);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it("pasado el cupo diario de avisos guarda sin enviar correo", async () => {
    const countSince = vi.fn().mockImplementation(async (_since, ipHash) => (ipHash ? 0 : 20));
    const d = deps({ countSince });
    expect((await call(valid, d)).status).toBe(201);
    expect(d.insert).toHaveBeenCalledOnce();
    expect(d.notify).not.toHaveBeenCalled();
  });

  it("no guarda la IP en claro", async () => {
    const d = deps();
    await call(valid, d);
    expect(JSON.stringify(vi.mocked(d.insert).mock.calls[0])).not.toContain("203.0.113.7");
  });

  it("si falla el correo la solicitud se da por recibida", async () => {
    const d = deps({ notify: vi.fn().mockRejectedValue(new Error("sin cupo")) });
    expect((await call(valid, d)).status).toBe(201);
  });

  it("cuerpo no válido o demasiado grande", async () => {
    const d = deps();
    expect((await handleSignup({ secret: SECRET, clientIp: "x", body: "{" }, d)).status).toBe(400);
    expect((await call({ ...valid, message: "x".repeat(20_000) }, d)).status).toBe(413);
  });
});

describe("renderSignupEmail", () => {
  it("escapa el HTML de lo que escribe el visitante", () => {
    const parsed = parseSignup({ ...valid, message: "<img src=x onerror=alert(1)>" }, NOW);
    if (!parsed.ok) throw new Error("debería ser válido");
    const email = renderSignupEmail(parsed.data, NOW);
    expect(email.html).not.toContain("<img");
    expect(email.subject).toBe("Nueva solicitud: Jugadora De Prueba (11 años)");
  });
});
