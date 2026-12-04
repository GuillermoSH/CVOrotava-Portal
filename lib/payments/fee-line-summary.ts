import { SEASON_MONTH_ORDER, monthShort, seasonMonthIndex, sortSeasonMonths } from "@/lib/payments/fees";
import { seasonStartYear } from "@/lib/season";
import type { SeasonFeeLine } from "@/lib/types/db";

export function formatFeeEuros(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(2).replace(".", ",")} €`;
}

/** Mes natural (1–12) de un `due_date` YYYY-MM-DD, o null. */
export function dueDateMonth(dueDate: string | null | undefined): number | null {
  if (!dueDate) return null;
  const month = Number(dueDate.slice(5, 7));
  return month >= 1 && month <= 12 ? month : null;
}

/** Fecha (día 1) del mes dentro de la temporada: sep–dic del año de inicio, ene–ago del siguiente. */
export function seasonMonthToDueDate(season: string, month: number): string {
  const start = seasonStartYear(season);
  const year = month >= SEASON_MONTH_ORDER[0] ? start : start + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

/** "sep–jun" si los meses son consecutivos en la temporada; si no, la lista abreviada. */
export function formatMonthSpan(months: readonly number[]): string {
  const sorted = sortSeasonMonths(months);
  if (sorted.length === 0) return "sin meses";
  if (sorted.length === 1) return monthShort(sorted[0]).toLowerCase();
  const consecutive = sorted.every(
    (m, i) => i === 0 || seasonMonthIndex(m) === seasonMonthIndex(sorted[i - 1]) + 1,
  );
  if (consecutive) {
    return `${monthShort(sorted[0]).toLowerCase()}–${monthShort(sorted[sorted.length - 1]).toLowerCase()}`;
  }
  return sorted.map((m) => monthShort(m).toLowerCase()).join(", ");
}

/** Cuándo se cobra la línea, en una frase corta. */
export function feeLineSchedule(line: Pick<SeasonFeeLine, "kind" | "months" | "due_date">): string {
  if (line.kind === "monthly") {
    const n = line.months.length;
    return `Mensual · ${formatMonthSpan(line.months)}${n > 1 ? ` (${n} meses)` : ""}`;
  }
  const month = dueDateMonth(line.due_date);
  return month == null ? "Pago único · sin plazo" : `Pago único · ${monthShort(month).toLowerCase()}`;
}

/** Importe de la línea; en mensualidades, por mes. */
export function feeLineAmount(line: Pick<SeasonFeeLine, "kind" | "amount" | "amount_extended">): {
  main: string;
  sub: string | null;
} {
  if (line.amount == null) return { main: "Sin fijar", sub: null };
  const suffix = line.kind === "monthly" ? "/mes" : "";
  return {
    main: `${formatFeeEuros(line.amount)}${suffix}`,
    sub:
      line.amount_extended != null && line.amount_extended !== line.amount
        ? `ampliado ${formatFeeEuros(line.amount_extended)}`
        : null,
  };
}

/** Total de la temporada por jugador (importe habitual): únicos + mensualidad × meses. */
export function feeLinesSeasonTotal(lines: readonly SeasonFeeLine[]): number {
  return lines.reduce((sum, line) => {
    if (line.amount == null) return sum;
    return sum + (line.kind === "monthly" ? line.amount * line.months.length : line.amount);
  }, 0);
}
