"use server";

import { requirePaymentsWriteAccess } from "@/lib/payments/auth";
import { loadSeasonFeeData } from "@/lib/payments/load";
import { listOwing } from "@/lib/payments/reminders/plan";
import { localDateKey } from "@/lib/payments/reminders/whatsapp-tasks";
import { getPaymentsDb } from "@/lib/payments/repository/client";
import {
  deleteWhatsappContact,
  insertWhatsappContact,
} from "@/lib/payments/repository/whatsapp-contacts";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type WhatsappContactResult = { ok: true } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Marca (o desmarca) que hoy se ha avisado por WhatsApp a un jugador. Se guarda lo que debía
 * en ese momento, calculado en el servidor. Durante 7 días no vuelve a salir en las tareas.
 */
export async function setWhatsappContactedAction(input: {
  playerId: unknown;
  done: unknown;
}): Promise<WhatsappContactResult> {
  try {
    await requirePaymentsWriteAccess();
    const playerId = typeof input.playerId === "string" ? input.playerId : "";
    if (!UUID_RE.test(playerId)) return { ok: false, error: "Jugador no válido" };

    const today = new Date();
    const contactedOn = localDateKey(today);
    const db = createServiceRoleClient();

    if (input.done !== true) {
      await deleteWhatsappContact(db, playerId, contactedOn);
      return { ok: true };
    }

    const { rows } = await loadSeasonFeeData(today);
    const owing = listOwing({ rows }).find((p) => p.playerId === playerId);
    const { data: authData } = await (await getPaymentsDb()).auth.getUser();
    await insertWhatsappContact(db, {
      player_id: playerId,
      contacted_on: contactedOn,
      items: owing?.items ?? [],
      total: owing?.total ?? 0,
      created_by: authData.user?.id ?? null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo guardar el aviso" };
  }
}
