import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { FeeWaiverLike } from "@/lib/payments/fees";
import { isMissingTableError } from "@/lib/payments/repository/exemptions";
import type { SeasonId } from "@/lib/season";

/** Justificaciones de cobros de más. Tabla cerrada a `authenticated`: solo service role. */

const MISSING_TABLE = "Falta aplicar la migración de justificaciones (payment_justifications).";

type Target = { playerId: string; season: SeasonId; feeCode: string; billingMonth: number };

/** Justificaciones de la temporada por jugador; sin la tabla, «ninguna». */
export async function listSeasonJustifications(
  db: SupabaseClient,
  season: SeasonId,
): Promise<Map<string, FeeWaiverLike[]>> {
  const { data, error } = await db
    .from("payment_justifications")
    .select("player_id, fee_code, billing_month, amount, reason")
    .eq("season", season);

  if (error) {
    if (isMissingTableError(error)) {
      console.warn("payment_justifications no existe todavía: aplica su migración.");
      return new Map();
    }
    throw new Error(`payment_justifications: ${error.message}`);
  }

  const byPlayer = new Map<string, FeeWaiverLike[]>();
  for (const row of data ?? []) {
    const playerId = row.player_id as string;
    const list = byPlayer.get(playerId) ?? [];
    list.push({
      fee_code: row.fee_code as string,
      billing_month: Number(row.billing_month ?? 0),
      amount: Number(row.amount),
      reason: row.reason as string,
    });
    byPlayer.set(playerId, list);
  }
  return byPlayer;
}

export async function setJustification(
  db: SupabaseClient,
  opts: Target & { amount: number; reason: string; createdBy: string | null },
): Promise<void> {
  const { error } = await db.from("payment_justifications").upsert(
    {
      player_id: opts.playerId,
      season: opts.season,
      fee_code: opts.feeCode,
      billing_month: opts.billingMonth,
      amount: opts.amount,
      reason: opts.reason,
      created_by: opts.createdBy,
    },
    { onConflict: "player_id,season,fee_code,billing_month" },
  );
  if (error) throw new Error(isMissingTableError(error) ? MISSING_TABLE : error.message);
}

export async function removeJustification(db: SupabaseClient, opts: Target): Promise<void> {
  const { error } = await db
    .from("payment_justifications")
    .delete()
    .eq("player_id", opts.playerId)
    .eq("season", opts.season)
    .eq("fee_code", opts.feeCode)
    .eq("billing_month", opts.billingMonth);
  if (error) throw new Error(isMissingTableError(error) ? MISSING_TABLE : error.message);
}
