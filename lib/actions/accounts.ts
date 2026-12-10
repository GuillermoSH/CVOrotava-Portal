"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  addAllowedEmail,
  listAccounts,
  removeAllowedEmail,
  setAccountRecord,
  setPortalRole,
  updateProfile,
} from "@/lib/accounts/repository";
import {
  accountChangeError,
  GENDERS,
  normalizeEmail,
  PORTAL_ROLES,
  TEAM_ROLES,
} from "@/lib/accounts/rules";
import { appRoutes } from "@/lib/constants";
import { requireRosterAdminAccess } from "@/lib/roster/auth";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const recordSchema = z.union([z.uuid(), z.literal("")]);

const accountSchema = z.object({
  userId: z.uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  gender: z.enum(GENDERS).optional(),
  teamRole: z.enum(TEAM_ROLES).optional(),
  isActive: z.boolean().optional(),
  portalRole: z.enum(PORTAL_ROLES).nullable().optional(),
  playerId: recordSchema.optional(),
  coachId: recordSchema.optional(),
});

export type AccountChanges = z.input<typeof accountSchema>;

async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return {
    id: data?.claims?.sub ?? null,
    email: normalizeEmail(String(data?.claims?.email ?? "")),
  };
}

async function run(task: () => Promise<void>): Promise<Result> {
  try {
    await task();
    revalidatePath(appRoutes.accounts);
    revalidatePath(appRoutes.players.list, "layout");
    revalidatePath(appRoutes.coaches.list, "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo guardar" };
  }
}

/** Autoriza un correo: la cuenta se crea sola la primera vez que entre con Google. */
export async function inviteAccountAction(email: string): Promise<Result> {
  await requireRosterAdminAccess();
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: "Ese correo no es válido" };
  return run(() => addAllowedEmail(parsed.data));
}

/** Guarda solo lo que se envía: lo demás se queda como está. */
export async function saveAccountAction(input: AccountChanges): Promise<Result> {
  await requireRosterAdminAccess();
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos no válidos" };
  const { userId, name, gender, teamRole, isActive, portalRole, playerId, coachId } = parsed.data;

  return run(async () => {
    const [accounts, me] = await Promise.all([listAccounts(), currentUser()]);
    const account = accounts.find((a) => a.userId === userId);
    if (!account) throw new Error("No se encontró la cuenta");
    if (portalRole === "coach" && account.portalRole !== "coach") {
      throw new Error("El rol de entrenador en Portal todavía no se asigna");
    }
    const blocked = accountChangeError(
      { isSelf: me.id === userId, teamRole: account.teamRole, portalRole: account.portalRole },
      { isActive, teamRole, portalRole },
    );
    if (blocked) throw new Error(blocked);

    await updateProfile(userId, {
      ...(name !== undefined ? { user_name: name } : {}),
      ...(gender !== undefined ? { gender } : {}),
      ...(teamRole !== undefined ? { role: teamRole } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
    });
    if (portalRole !== undefined) await setPortalRole(userId, portalRole);
    if (playerId !== undefined) await setAccountRecord("players", userId, playerId || null);
    if (coachId !== undefined) await setAccountRecord("coaches", userId, coachId || null);
  });
}

/**
 * Quita el acceso a las dos aplicaciones sin borrar la cuenta ni su historial: se puede volver a
 * dar cuando se quiera. El rol de Portal se retira también para que el corte sea inmediato.
 */
export async function removeAccessAction(email: string): Promise<Result> {
  await requireRosterAdminAccess();
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: "Ese correo no es válido" };

  return run(async () => {
    const [accounts, me] = await Promise.all([listAccounts(), currentUser()]);
    const account = accounts.find((a) => a.email === parsed.data);
    if (me.email === parsed.data || (account?.userId && account.userId === me.id)) {
      throw new Error("No puedes quitarte el acceso a ti mismo");
    }
    await removeAllowedEmail(parsed.data);
    if (account?.userId) await setPortalRole(account.userId, null);
  });
}
