/** Textos y enlaces de una solicitud. Funciones puras, con la fecha de ahora como parámetro. */

import { CLUB_NAME } from "@/lib/brand/club";
import { normalizeWhatsappPhone, whatsappUrl } from "@/lib/payments/reminders/whatsapp-tasks";

const TIME_ZONE = "Atlantic/Canary";

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const shortDay = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", day: "numeric", month: "short" });
const moment = new Intl.DateTimeFormat("es-ES", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** YYYY-MM-DD del calendario de Canarias. */
export const canaryDateKey = (date: Date): string => dayKey.format(date);

/** «12 dic» a partir de YYYY-MM-DD. */
export const formatDateKey = (key: string): string => shortDay.format(new Date(`${key}T00:00:00Z`));

export const formatMoment = (iso: string): string => moment.format(new Date(iso));

/** Cuánto hace que llegó. Los días son de calendario, no tramos de 24 horas. */
export function timeAgo(iso: string, now: Date): string {
  const then = new Date(iso);
  const days = Math.round((Date.parse(canaryDateKey(now)) - Date.parse(canaryDateKey(then))) / 86_400_000);
  if (days === 1) return "ayer";
  if (days > 1) return `hace ${days} días`;
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return "ahora";
  return minutes < 60 ? `hace ${minutes} min` : `hace ${Math.floor(minutes / 60)} h`;
}

export function signupWhatsappUrl(phone: string | null, fullName: string): string | null {
  const normalized = normalizeWhatsappPhone(phone);
  if (!normalized) return null;
  return whatsappUrl(normalized, `Hola, te escribimos del ${CLUB_NAME} por la solicitud de inscripción de ${fullName}.`);
}
