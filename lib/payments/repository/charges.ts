import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { chargeCode } from "@/lib/payments/charges";
import type { FeeChargeLike } from "@/lib/payments/fees";
import { isMissingTableError } from "@/lib/payments/repository/exemptions";
import type { SeasonId } from "@/lib/season";

/** Tabla cerrada a `authenticated`: solo se lee y escribe con service role. */

const MISSING_TABLE = "Falta aplicar la migración de cobros a grupos (payment_charges).";

/** Cobros a grupos de la temporada por jugador; sin la tabla, «ninguno». */
export async function listSeasonCharges(
  db: SupabaseClient,
  season: SeasonId,
): Promise<Map<string, FeeChargeLike[]>> {
  const { data, error } = await db
    .from("payment_charges")
    .select("charge_id, player_id, label, amount, due_date")
    .eq("season", season)
    .order("created_at", { ascending: true });

  if (error) {
    if (isMissingTableError(error)) {
      console.warn("payment_charges no existe todavía: aplica la migración de cobros a grupos.");
      return new Map();
    }
    throw new Error(`payment_charges: ${error.message}`);
  }

  const byPlayer = new Map<string, FeeChargeLike[]>();
  for (const row of data ?? []) {
    const playerId = row.player_id as string;
    const list = byPlayer.get(playerId) ?? [];
    list.push({
      code: chargeCode(row.charge_id as string),
      label: row.label as string,
      amount: Number(row.amount),
      due_date: (row.due_date as string | null) ?? null,
    });
    byPlayer.set(playerId, list);
  }
  return byPlayer;
}

export async function createCharge(
  db: SupabaseClient,
  opts: {
    /** Nuevo, o el de un cobro existente al que se añaden jugadores. */
    chargeId: string;
    season: SeasonId;
    label: string;
    dueDate: string | null;
    createdBy: string | null;
    entries: readonly { player_id: string; amount: number }[];
  },
): Promise<void> {
  const { error } = await db.from("payment_charges").insert(
    opts.entries.map((entry) => ({
      charge_id: opts.chargeId,
      season: opts.season,
      player_id: entry.player_id,
      label: opts.label,
      amount: entry.amount,
      due_date: opts.dueDate,
      created_by: opts.createdBy,
    })),
  );
  if (error) throw new Error(isMissingTableError(error) ? MISSING_TABLE : error.message);
}

export async function chargeDueDate(db: SupabaseClient, chargeId: string): Promise<string | null> {
  const { data, error } = await db
    .from("payment_charges")
    .select("due_date")
    .eq("charge_id", chargeId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.due_date as string | null) ?? null;
}

/** Borra el cobro entero. Quien llame comprueba antes que no tenga pagos anotados. */
export async function deleteCharge(db: SupabaseClient, chargeId: string): Promise<void> {
  const { error } = await db.from("payment_charges").delete().eq("charge_id", chargeId);
  if (error) throw new Error(isMissingTableError(error) ? MISSING_TABLE : error.message);
}
