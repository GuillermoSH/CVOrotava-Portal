"use server";

import { invalidatePayments } from "@/lib/cache/invalidate";
import { requirePaymentsWriteAccess } from "@/lib/payments/auth";
import { chargeCode, chargeIdOf, isChargeCode, sameChargeLabel } from "@/lib/payments/charges";
import { loadSeasonFeeData } from "@/lib/payments/load";
import { chargeDueDate, createCharge, deleteCharge } from "@/lib/payments/repository/charges";
import { createChargeSchema, deleteChargeSchema } from "@/lib/payments/schemas";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type ChargeActionResult = { ok: true } | { ok: false; error: string };

function failure(e: unknown): { ok: false; error: string } {
  return { ok: false, error: e instanceof Error ? e.message : "No autorizado" };
}

/** Apunta un cobro puntual a un grupo de jugadores: a cada uno le queda pendiente su importe. */
export async function createChargeAction(input: unknown): Promise<ChargeActionResult> {
  try {
    await requirePaymentsWriteAccess();
    const parsed = createChargeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
    }
    const { label, due_date, entries } = parsed.data;

    const { season, rows } = await loadSeasonFeeData(new Date());
    const chargeable = new Set(rows.filter((r) => !r.exempt && !r.inactive).map((r) => r.id));
    if (entries.some((entry) => !chargeable.has(entry.player_id))) {
      return { ok: false, error: "Hay jugadores de baja, exentos o de otra temporada" };
    }

    // Repetir concepto no abre otra columna: se añaden jugadores al cobro que ya existe.
    const existing = rows
      .flatMap((row) => row.obligations)
      .find((o) => isChargeCode(o.code) && sameChargeLabel(o.label, label));
    if (existing) {
      const repeated = rows.filter(
        (row) =>
          entries.some((entry) => entry.player_id === row.id) &&
          row.obligations.some((o) => o.code === existing.code),
      );
      if (repeated.length > 0) {
        return {
          ok: false,
          error: `Ya están en «${existing.label}»: ${repeated.map((r) => r.short_name).join(", ")}. Quítalos o usa otro concepto.`,
        };
      }
    }

    const { data } = await (await createClient()).auth.getUser();
    await createCharge(createServiceRoleClient(), {
      season,
      chargeId: existing ? chargeIdOf(existing.code) : crypto.randomUUID(),
      label: existing?.label ?? label,
      dueDate: existing ? await chargeDueDate(createServiceRoleClient(), chargeIdOf(existing.code)) : due_date,
      createdBy: data.user?.id ?? null,
      entries,
    });
    invalidatePayments();
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

/** Borra un cobro a grupo creado por error. Con pagos anotados no se puede. */
export async function deleteChargeAction(input: unknown): Promise<ChargeActionResult> {
  try {
    await requirePaymentsWriteAccess();
    const parsed = deleteChargeSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Cobro no válido" };

    const code = chargeCode(parsed.data.charge_id);
    const { rows } = await loadSeasonFeeData(new Date());
    if (rows.some((row) => row.payments.some((payment) => payment.fee_code === code))) {
      return { ok: false, error: "Ya tiene pagos anotados: anúlalos antes de borrarlo" };
    }

    await deleteCharge(createServiceRoleClient(), parsed.data.charge_id);
    invalidatePayments();
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}
