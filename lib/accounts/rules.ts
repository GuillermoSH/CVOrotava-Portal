/** Reglas de las cuentas del club. Sin dependencias de servidor: las usan la UI, las acciones y los tests. */

export const PORTAL_ROLES = ["admin", "manager", "parent", "coach"] as const;
export type PortalRole = (typeof PORTAL_ROLES)[number];

export const TEAM_ROLES = ["admin", "coach", "player"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const GENDERS = ["male", "female"] as const;
export type Gender = (typeof GENDERS)[number];

export const PORTAL_ROLE_LABELS: Record<PortalRole, string> = {
  admin: "Administrador",
  manager: "Gestor",
  parent: "Familia",
  coach: "Entrenador",
};

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  admin: "Administrador",
  coach: "Entrenador",
  player: "Jugador",
};

/**
 * `coach` en Portal abre hoy toda la zona de dirección, así que no se ofrece: solo se muestra en
 * la cuenta que ya lo tenga.
 */
export function assignablePortalRoles(current: PortalRole | null): PortalRole[] {
  return PORTAL_ROLES.filter((role) => role !== "coach" || current === "coach");
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type AccountStatus = "active" | "invited" | "inactive" | "no_access";

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: "Activa",
  invited: "Sin estrenar",
  inactive: "De baja",
  no_access: "Sin acceso",
};

export function accountStatus(account: {
  userId: string | null;
  hasAccess: boolean;
  isActive: boolean;
}): AccountStatus {
  if (!account.hasAccess) return "no_access";
  if (!account.userId) return "invited";
  return account.isActive ? "active" : "inactive";
}

/** Cambios que alguien no puede hacerse a sí mismo (o a un admin), para no dejar el club fuera. */
export function accountChangeError(
  target: { isSelf: boolean; teamRole: TeamRole | null; portalRole: PortalRole | null },
  changes: { isActive?: boolean; teamRole?: TeamRole; portalRole?: PortalRole | null },
): string | null {
  if (target.isSelf) {
    if (changes.portalRole !== undefined && changes.portalRole !== target.portalRole) {
      return "No puedes cambiar tu propio rol en Portal";
    }
    if (changes.teamRole !== undefined && changes.teamRole !== target.teamRole) {
      return "No puedes cambiar tu propio rol en Team Manager";
    }
    if (changes.isActive === false) return "No puedes darte de baja a ti mismo";
  }
  // Team Manager nunca bloquea a un admin: la baja no tendría efecto.
  if (changes.isActive === false && (changes.teamRole ?? target.teamRole) === "admin") {
    return "Quita antes el rol de administrador de Team Manager para darle de baja";
  }
  return null;
}
