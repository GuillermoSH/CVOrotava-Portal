import { describe, expect, it } from "vitest";

import {
  accountChangeError,
  accountStatus,
  assignablePortalRoles,
} from "@/lib/accounts/rules";

const other = { isSelf: false, teamRole: "player", portalRole: null } as const;
const me = { isSelf: true, teamRole: "admin", portalRole: "admin" } as const;

describe("accountStatus", () => {
  it("sin acceso manda sobre todo lo demás", () => {
    expect(accountStatus({ userId: "u", hasAccess: false, isActive: true })).toBe("no_access");
  });
  it("autorizada pero sin entrar todavía", () => {
    expect(accountStatus({ userId: null, hasAccess: true, isActive: true })).toBe("invited");
  });
  it("de baja o activa según el perfil", () => {
    expect(accountStatus({ userId: "u", hasAccess: true, isActive: false })).toBe("inactive");
    expect(accountStatus({ userId: "u", hasAccess: true, isActive: true })).toBe("active");
  });
});

describe("accountChangeError", () => {
  it("no deja quitarse los permisos ni darse de baja", () => {
    expect(accountChangeError(me, { portalRole: null })).toMatch(/Portal/);
    expect(accountChangeError(me, { teamRole: "player" })).toMatch(/Team Manager/);
    expect(accountChangeError(me, { isActive: false })).toMatch(/ti mismo/);
  });
  it("no deja dar de baja a un admin de Team Manager sin quitarle antes el rol", () => {
    const admin = { ...other, teamRole: "admin" } as const;
    expect(accountChangeError(admin, { isActive: false })).not.toBeNull();
    expect(accountChangeError(admin, { isActive: false, teamRole: "player" })).toBeNull();
    expect(accountChangeError(other, { isActive: false, teamRole: "admin" })).not.toBeNull();
  });
  it("permite cambiar a otra cuenta", () => {
    expect(accountChangeError(other, { portalRole: "manager", isActive: false })).toBeNull();
  });
});

describe("assignablePortalRoles", () => {
  it("no ofrece entrenador salvo a quien ya lo tiene", () => {
    expect(assignablePortalRoles(null)).toEqual(["admin", "manager", "parent"]);
    expect(assignablePortalRoles("coach")).toContain("coach");
  });
});
