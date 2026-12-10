import "server-only";

import {
  GENDERS,
  normalizeEmail,
  TEAM_ROLES,
  type Gender,
  type PortalRole,
  type TeamRole,
} from "@/lib/accounts/rules";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Cuentas del club: acceso, perfil, roles y fichas. Quien llame debe haber exigido rol admin. */

export type Account = {
  /** Id de la cuenta o, si aún no ha entrado nunca, su correo. */
  key: string;
  userId: string | null;
  email: string;
  name: string;
  gender: Gender | null;
  /** Rol en Team Manager (`users.role`). */
  teamRole: TeamRole | null;
  isActive: boolean;
  portalRole: PortalRole | null;
  /** El correo está en la lista de acceso del club. */
  hasAccess: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
  playerId: string | null;
  /** Nombre de la ficha vinculada, aunque sea de otra temporada. */
  playerName: string | null;
  coachId: string | null;
  /** Jugadores de los que es tutor. */
  children: { id: string; name: string }[];
};

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  values.includes(value as T) ? (value as T) : null;

/** Con varios roles manda el primero de esta lista, igual que al entrar en Portal. */
const PORTAL_ROLES_BY_PRIORITY: readonly PortalRole[] = ["admin", "manager", "coach", "parent"];

export async function listAccounts(): Promise<Account[]> {
  const db = createServiceRoleClient();
  const [auth, users, allowed, roles, players, coaches, guardians] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    db.from("users").select("id, user_name, gender, role, is_active"),
    db.from("allowed_emails").select("email, created_at"),
    db.from("user_app_roles").select("user_id, role").eq("app", "portal"),
    db.from("players").select("id, user_id, full_name").not("user_id", "is", null),
    db.from("coaches").select("id, user_id").not("user_id", "is", null),
    db.from("player_guardians").select("guardian_user_id, players(id, full_name)"),
  ]);
  const error =
    auth.error ??
    users.error ??
    allowed.error ??
    roles.error ??
    players.error ??
    coaches.error ??
    guardians.error;
  if (error) throw new Error(`No se pudieron cargar las cuentas: ${error.message}`);

  const invites = new Map(
    (allowed.data ?? []).map((row) => [
      normalizeEmail(String(row.email)),
      (row.created_at as string | null) ?? null,
    ]),
  );
  const profiles = new Map((users.data ?? []).map((row) => [row.id as string, row]));
  const registered = new Set<string>();

  const accounts: Account[] = (auth.data?.users ?? []).map((user) => {
    const email = normalizeEmail(user.email ?? "");
    registered.add(email);
    const profile = profiles.get(user.id);
    const player = players.data?.find((row) => row.user_id === user.id);
    const userRoles = (roles.data ?? []).filter((row) => row.user_id === user.id);
    return {
      key: user.id,
      userId: user.id,
      email,
      name: (profile?.user_name as string | null) || email || "Sin nombre",
      gender: oneOf(GENDERS, profile?.gender),
      teamRole: oneOf(TEAM_ROLES, profile?.role),
      isActive: profile?.is_active !== false,
      portalRole:
        PORTAL_ROLES_BY_PRIORITY.find((role) => userRoles.some((row) => row.role === role)) ??
        null,
      hasAccess: invites.has(email),
      createdAt: user.created_at ?? null,
      lastSignInAt: user.last_sign_in_at ?? null,
      playerId: (player?.id as string) ?? null,
      playerName: (player?.full_name as string) ?? null,
      coachId: (coaches.data?.find((row) => row.user_id === user.id)?.id as string) ?? null,
      children: (guardians.data ?? [])
        .filter((row) => row.guardian_user_id === user.id)
        .flatMap((row) => row.players ?? [])
        .map((child) => ({ id: child.id as string, name: child.full_name as string })),
    };
  });

  // Correos autorizados que todavía no han entrado.
  for (const [email, createdAt] of invites) {
    if (registered.has(email)) continue;
    accounts.push({
      key: email,
      userId: null,
      email,
      name: email,
      gender: null,
      teamRole: null,
      isActive: true,
      portalRole: null,
      hasAccess: true,
      createdAt,
      lastSignInAt: null,
      playerId: null,
      playerName: null,
      coachId: null,
      children: [],
    });
  }

  return accounts.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export async function addAllowedEmail(email: string): Promise<void> {
  const db = createServiceRoleClient();
  const { error } = await db.from("allowed_emails").insert({ email: normalizeEmail(email) });
  if (error) {
    throw new Error(error.code === "23505" ? "Ese correo ya tiene acceso" : error.message);
  }
}

export async function removeAllowedEmail(email: string): Promise<void> {
  const db = createServiceRoleClient();
  const { data, error } = await db.from("allowed_emails").select("email");
  if (error) throw new Error(error.message);
  // Se compara normalizado: la lista puede tener mayúsculas o espacios de altas antiguas.
  const matches = (data ?? [])
    .map((row) => String(row.email))
    .filter((value) => normalizeEmail(value) === normalizeEmail(email));
  if (matches.length === 0) return;
  const { error: deleteError } = await db.from("allowed_emails").delete().in("email", matches);
  if (deleteError) throw new Error(deleteError.message);
}

export type ProfilePatch = {
  user_name?: string;
  gender?: Gender;
  role?: TeamRole;
  is_active?: boolean;
};

export async function updateProfile(userId: string, patch: ProfilePatch): Promise<void> {
  if (Object.keys(patch).length === 0) return;
  const db = createServiceRoleClient();
  const { data, error } = await db.from("users").update(patch).eq("id", userId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Esta cuenta todavía no tiene perfil en Team Manager");
}

/** `null` quita el acceso a Portal. */
export async function setPortalRole(userId: string, role: PortalRole | null): Promise<void> {
  const db = createServiceRoleClient();
  // Primero se añade el nuevo, para no dejar la cuenta sin rol si algo falla a medias.
  if (role) {
    const { error } = await db
      .from("user_app_roles")
      .upsert(
        { user_id: userId, app: "portal", role },
        { onConflict: "user_id,app,role", ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
  }
  const remove = db.from("user_app_roles").delete().eq("user_id", userId).eq("app", "portal");
  const { error } = await (role ? remove.neq("role", role) : remove);
  if (error) throw new Error(error.message);
}

/**
 * Pone o quita la cuenta en una ficha. `players.user_id` es compartida con Team Manager y única
 * por cuenta: una ficha que ya es de otra cuenta no se sobrescribe.
 */
export async function setAccountRecord(
  table: "players" | "coaches",
  userId: string,
  recordId: string | null,
): Promise<void> {
  const db = createServiceRoleClient();
  const kind = table === "players" ? "jugador" : "entrenador";

  if (recordId) {
    const { data, error } = await db.from(table).select("user_id").eq("id", recordId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error(`No se encontró la ficha de ${kind}`);
    if (data.user_id && data.user_id !== userId) {
      throw new Error(`Esa ficha de ${kind} ya es de otra cuenta`);
    }
  }

  const unlink = db.from(table).update({ user_id: null }).eq("user_id", userId);
  const { error: unlinkError } = await (recordId ? unlink.neq("id", recordId) : unlink);
  if (unlinkError) throw new Error(unlinkError.message);

  if (recordId) {
    const { error } = await db.from(table).update({ user_id: userId }).eq("id", recordId);
    if (error) throw new Error(error.message);
  }
}
