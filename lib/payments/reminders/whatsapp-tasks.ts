import { CLUB_NAME } from "@/lib/brand/club";
import type { OwingPlayer } from "@/lib/payments/reminders/plan";
import { describeItems } from "@/lib/payments/reminders/whatsapp-list";

/** Tareas diarias del inicio: avisar por WhatsApp a quien acumula pagos vencidos. */

export const DAILY_WHATSAPP_TASKS = 3;
export const MIN_OVERDUE_PAYMENTS = 2;

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

/** Días sin volver a proponer a quien ya se avisó por WhatsApp. */
export const WHATSAPP_COOLDOWN_DAYS = 7;

/** YYYY-MM-DD en calendario local. */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function byUrgency(a: OwingPlayer, b: OwingPlayer): number {
  return (
    Number(b.hasLate) - Number(a.hasLate) ||
    b.items.length - a.items.length ||
    b.total - a.total ||
    a.playerName.localeCompare(b.playerName, "es")
  );
}

export type DailyWhatsappTasks = {
  /** Los de hoy: primero los ya avisados hoy, luego los que faltan. */
  tasks: OwingPlayer[];
  /** De `tasks`, los ya marcados como avisados hoy. */
  doneIds: Set<string>;
  /** Cuántos deben `minPayments` pagos o más (avisados o no). */
  eligible: number;
  /** De esos, cuántos se pueden avisar ya (fuera de la semana de margen). */
  available: number;
};

/**
 * Las tareas de hoy entre quienes deben `minPayments` pagos vencidos o más:
 *  - quien ya se avisó hoy se queda en la lista (marcado) y ocupa su hueco, para que no
 *    aparezcan otros al marcar;
 *  - quien se avisó hace menos de `cooldownDays` no sale;
 *  - del resto, primero quien nunca se ha avisado o hace más tiempo, y a igualdad, el más urgente
 *    (atrasados, más pagos, más importe).
 */
export function pickDailyWhatsappTasks(
  owing: readonly OwingPlayer[],
  today: Date,
  {
    lastContacted = new Map<string, string>(),
    count = DAILY_WHATSAPP_TASKS,
    minPayments = MIN_OVERDUE_PAYMENTS,
    cooldownDays = WHATSAPP_COOLDOWN_DAYS,
  }: {
    /** Último YYYY-MM-DD en que se avisó a cada jugador. */
    lastContacted?: ReadonlyMap<string, string>;
    count?: number;
    minPayments?: number;
    cooldownDays?: number;
  } = {},
): DailyWhatsappTasks {
  const todayKey = localDateKey(today);
  const todayNumber = dayNumber(todayKey);

  const doneToday = owing.filter((p) => lastContacted.get(p.playerId) === todayKey).sort(byUrgency);
  const contactedTodayCount = [...lastContacted.values()].filter((on) => on === todayKey).length;

  const eligible = owing.filter((p) => p.items.length >= minPayments);
  const pool = eligible
    .filter((p) => {
      const last = lastContacted.get(p.playerId);
      return last == null || todayNumber - dayNumber(last) >= cooldownDays;
    })
    .sort((a, b) => {
      const la = lastContacted.get(a.playerId);
      const lb = lastContacted.get(b.playerId);
      if (la !== lb) {
        if (la == null) return -1;
        if (lb == null) return 1;
        return la.localeCompare(lb);
      }
      return byUrgency(a, b);
    });

  const slots = Math.max(0, count - contactedTodayCount);
  return {
    tasks: [...doneToday.slice(0, count), ...pool.slice(0, slots)],
    doneIds: new Set(doneToday.map((p) => p.playerId)),
    eligible: eligible.length,
    available: pool.length,
  };
}

/** Mensaje formal y directo para WhatsApp: qué le falta y que sin comprobante no se anota. */
export function buildWhatsappReminder(player: OwingPlayer): string {
  return [
    `Hola, le escribimos del ${CLUB_NAME} porque hemos visto que a ${player.playerName} le quedan pendientes los siguientes pagos: ${describeItems(player.items)}, por un total de ${eur.format(player.total)}.`,
    "",
    "Le recordamos que, si ya los ha realizado por transferencia, no se podrán anotar como pagados hasta que nos envíe el comprobante.",
    "",
    "Muchas gracias.",
  ].join("\n");
}

/**
 * Teléfono en formato internacional sin `+` para wa.me, o null si no parece válido.
 * Un número de 9 cifras se toma como español (+34).
 */
export function normalizeWhatsappPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  digits = digits.replace(/\D/g, "");
  if (digits.length === 9) digits = `34${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
