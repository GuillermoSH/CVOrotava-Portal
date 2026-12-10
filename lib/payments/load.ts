import "server-only";

import { getCachedSeasonFeeLines } from "@/lib/payments/cached-fees";
import {
  getCachedExemptPlayerIds,
  getCachedSeasonCharges,
  getCachedSeasonJustifications,
  getCachedPaymentPlayers,
  getCachedSeasonPaymentFacts,
  getCachedSeasonWaivers,
} from "@/lib/payments/cached-payments";
import { buildPaymentsDashboard } from "@/lib/payments/dashboard-stats";
import { buildEconomicControl, type PaymentDetail } from "@/lib/payments/economic-control";
import { buildPlayerFeeRows } from "@/lib/payments/player-fee-rows";
import { getPaymentsDb } from "@/lib/payments/repository/client";
import { listPaymentDetails } from "@/lib/payments/repository/payments";
import { listOwing, type OwingPlayer } from "@/lib/payments/reminders/plan";
import { listContactPhones, type ContactPhone } from "@/lib/payments/reminders/repository";
import {
  WHATSAPP_COOLDOWN_DAYS,
  buildWhatsappReminder,
  localDateKey,
  normalizeWhatsappPhone,
  pickDailyWhatsappTasks,
  whatsappUrl,
} from "@/lib/payments/reminders/whatsapp-tasks";
import { listLastWhatsappContacts } from "@/lib/payments/repository/whatsapp-contacts";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getCurrentSeason } from "@/lib/season";

/** Tarifa de la temporada − cobros anotados, por jugador: la base de todo el control económico. */
export async function loadSeasonFeeData(today: Date) {
  const season = getCurrentSeason(today);
  const [players, lines, paymentEntries, exemptIds, waiverEntries, chargeEntries, justified] =
    await Promise.all([
    getCachedPaymentPlayers(season),
    getCachedSeasonFeeLines(season),
    getCachedSeasonPaymentFacts(season),
    getCachedExemptPlayerIds(season),
    getCachedSeasonWaivers(season),
    getCachedSeasonCharges(season),
    getCachedSeasonJustifications(season),
  ]);

  const rows = buildPlayerFeeRows({
    players,
    lines,
    paymentsByPlayer: new Map(paymentEntries),
    season,
    today,
    exemptPlayerIds: new Set(exemptIds),
    waiversByPlayer: new Map(waiverEntries),
    chargesByPlayer: new Map(chargeEntries),
    justificationsByPlayer: new Map(justified),
  });
  return { season, lines, rows };
}

export async function loadPaymentsDashboard(today: Date) {
  const { lines, rows } = await loadSeasonFeeData(today);
  return buildPaymentsDashboard({ rows, lines, today });
}

/** Panel + detalle del control económico: lo calculado de la temporada y el dashboard de cifras. */
export async function loadEconomicControl(today: Date) {
  const { lines, rows } = await loadSeasonFeeData(today);
  return {
    control: buildEconomicControl({ rows, lines }),
    payments: buildPaymentsDashboard({ rows, lines, today }),
  };
}

/** Concepto escrito, notas y fecha de alta de los cobros indicados, por id. */
export async function loadPaymentDetailMap(ids: readonly string[]): Promise<Map<string, PaymentDetail>> {
  const details = await listPaymentDetails(await getPaymentsDb(), ids);
  return new Map(details.map((d) => [d.id, d]));
}

export type WhatsappTask = {
  player: OwingPlayer;
  contact: ContactPhone | null;
  /** Mensaje ya redactado (qué debe y que sin comprobante no se anota). */
  message: string;
  /** Enlace wa.me con el mensaje; null si no hay teléfono válido. */
  whatsappHref: string | null;
  /** Ya marcado como avisado hoy. */
  done: boolean;
};

export type DailyWhatsappTasksView = {
  tasks: WhatsappTask[];
  /** Deben 2+ pagos en total. */
  eligible: number;
  /** De ellos, cuántos se pueden avisar ya (no avisados en la última semana). */
  available: number;
};

/**
 * Tareas del inicio: hasta 3 jugadores con 2+ pagos vencidos para avisar por WhatsApp, sin
 * repetir a quien se avisó en los últimos 7 días.
 */
export async function loadDailyWhatsappTasks(today: Date): Promise<DailyWhatsappTasksView> {
  const since = new Date(today);
  since.setDate(since.getDate() - WHATSAPP_COOLDOWN_DAYS);

  const [{ rows }, lastContacted] = await Promise.all([
    loadSeasonFeeData(today),
    listLastWhatsappContacts(createServiceRoleClient(), localDateKey(since)),
  ]);
  const picked = pickDailyWhatsappTasks(listOwing({ rows }), today, { lastContacted });
  const contacts = await listContactPhones(await getPaymentsDb(), picked.tasks.map((p) => p.playerId));

  const tasks = picked.tasks.map((player) => {
    const contact = contacts.get(player.playerId) ?? null;
    const message = buildWhatsappReminder(player);
    const phone = normalizeWhatsappPhone(contact?.phone);
    return {
      player,
      contact,
      message,
      whatsappHref: phone ? whatsappUrl(phone, message) : null,
      done: picked.doneIds.has(player.playerId),
    };
  });
  return { tasks, eligible: picked.eligible, available: picked.available };
}
