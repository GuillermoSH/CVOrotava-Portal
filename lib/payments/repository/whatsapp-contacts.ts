import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { OwingItem } from "@/lib/payments/reminders/plan";
import { isMissingTableError } from "@/lib/payments/repository/exemptions";

/**
 * Avisos por WhatsApp marcados como hechos en el inicio (`payment_whatsapp_contacts`).
 * Tabla cerrada a `authenticated`: solo service role. Sin la migración aplicada se trata como
 * «nadie avisado» para no romper el inicio.
 */

const TABLE = "payment_whatsapp_contacts";

/** Último día (YYYY-MM-DD) en que se avisó a cada jugador, desde `since` incluido. */
export async function listLastWhatsappContacts(
  db: SupabaseClient,
  since: string,
): Promise<Map<string, string>> {
  const { data, error } = await db
    .from(TABLE)
    .select("player_id, contacted_on")
    .gte("contacted_on", since)
    .order("contacted_on", { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`${TABLE} no existe todavía: aplica la migración de avisos por WhatsApp.`);
      return new Map();
    }
    throw new Error(`${TABLE}: ${error.message}`);
  }

  const last = new Map<string, string>();
  for (const row of data ?? []) {
    const playerId = row.player_id as string;
    if (!last.has(playerId)) last.set(playerId, row.contacted_on as string);
  }
  return last;
}

export async function insertWhatsappContact(
  db: SupabaseClient,
  record: { player_id: string; contacted_on: string; items: OwingItem[]; total: number; created_by: string | null },
): Promise<void> {
  const { error } = await db.from(TABLE).upsert(record, { onConflict: "player_id,contacted_on" });
  if (error) {
    if (isMissingTableError(error)) throw new Error("Falta aplicar la migración de avisos por WhatsApp");
    throw new Error(`${TABLE}: ${error.message}`);
  }
}

export async function deleteWhatsappContact(
  db: SupabaseClient,
  playerId: string,
  contactedOn: string,
): Promise<void> {
  const { error } = await db.from(TABLE).delete().eq("player_id", playerId).eq("contacted_on", contactedOn);
  if (error && !isMissingTableError(error)) throw new Error(`${TABLE}: ${error.message}`);
}

export type PlayerReminderEntry =
  | { channel: "whatsapp"; on: string; at: string; total: number }
  | {
      channel: "email";
      on: string;
      at: string;
      total: number;
      kind: string;
      status: "sent" | "failed";
      deliveryStatus: string | null;
    };

/** Historial de avisos de pago de un jugador (correo + WhatsApp), del más reciente al más antiguo. */
export async function listPlayerReminderHistory(
  db: SupabaseClient,
  playerId: string,
  limit = 12,
): Promise<PlayerReminderEntry[]> {
  const [whatsapp, email] = await Promise.all([
    db
      .from(TABLE)
      .select("contacted_on, total, created_at")
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .limit(limit),
    db
      .from("payment_reminders")
      .select("sent_on, total, kind, status, delivery_status, created_at")
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .limit(limit),
  ]);

  const entries: PlayerReminderEntry[] = [];
  if (whatsapp.error && !isMissingTableError(whatsapp.error)) throw new Error(`${TABLE}: ${whatsapp.error.message}`);
  for (const row of whatsapp.data ?? []) {
    entries.push({
      channel: "whatsapp",
      on: row.contacted_on as string,
      at: row.created_at as string,
      total: Number(row.total ?? 0),
    });
  }
  // Sin la columna de entregas (migración antigua) se lista igual, sin ese dato.
  if (email.error && !isMissingTableError(email.error) && email.error.code !== "42703") {
    throw new Error(`payment_reminders: ${email.error.message}`);
  }
  for (const row of email.data ?? []) {
    entries.push({
      channel: "email",
      on: row.sent_on as string,
      at: row.created_at as string,
      total: Number(row.total ?? 0),
      kind: row.kind as string,
      status: row.status as "sent" | "failed",
      deliveryStatus: (row.delivery_status as string | null) ?? null,
    });
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
