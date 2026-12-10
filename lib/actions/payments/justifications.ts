"use server";

import { invalidatePayments } from "@/lib/cache/invalidate";
import { requirePaymentsWriteAccess } from "@/lib/payments/auth";
import { obligationKey } from "@/lib/payments/fees";
import { loadSeasonFeeData } from "@/lib/payments/load";
import { removeJustification, setJustification } from "@/lib/payments/repository/justifications";
import { justifySchema, removeWaiverSchema } from "@/lib/payments/schemas";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type JustifyActionResult = { ok: true } | { ok: false; error: string };

function failure(e: unknown): { ok: false; error: string } {
  return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
}

/** Explica lo cobrado de más en un concepto/mes: deja de figurar como sobrante. */
export async function justifyOverpaymentAction(input: unknown): Promise<JustifyActionResult> {
  try {
    await requirePaymentsWriteAccess();
    const parsed = justifySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }
    const { player_id, fee_code, billing_month, reason } = parsed.data;

    // El importe lo calcula el servidor: es justo lo que sobra ahora (más lo ya justificado).
    const { season, rows } = await loadSeasonFeeData(new Date());
    const obligation = rows
      .find((row) => row.id === player_id)
      ?.obligations.find(
        (o) => o.key === obligationKey(fee_code, billing_month === 0 ? null : billing_month),
      );
    const excess = obligation ? Math.round((obligation.paid - obligation.due) * 100) / 100 : 0;
    if (!obligation || excess <= 0) return { ok: false, error: "No sobra nada en ese concepto" };

    const { data } = await (await createClient()).auth.getUser();
    await setJustification(createServiceRoleClient(), {
      playerId: player_id,
      season,
      feeCode: fee_code,
      billingMonth: billing_month,
      amount: excess + (obligation.justified ?? 0),
      reason,
      createdBy: data.user?.id ?? null,
    });
    invalidatePayments();
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

/** Quita la justificación: vuelve a figurar como cobrado de más. */
export async function removeJustificationAction(input: unknown): Promise<JustifyActionResult> {
  try {
    await requirePaymentsWriteAccess();
    const parsed = removeWaiverSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Datos inválidos" };

    const { season } = await loadSeasonFeeData(new Date());
    await removeJustification(createServiceRoleClient(), {
      playerId: parsed.data.player_id,
      season,
      feeCode: parsed.data.fee_code,
      billingMonth: parsed.data.billing_month,
    });
    invalidatePayments();
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}
