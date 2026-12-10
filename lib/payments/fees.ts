import { seasonStartYear, type SeasonId } from "@/lib/season";
import type { FeeAudience, FeeLineKind, SeasonFeeLine } from "@/lib/types/db";

/**
 * Lógica pura de tarifas: qué debe un jugador y cuánto le queda. No toca la base
 * de datos: las deudas no se insertan en `payments` (tabla compartida con Team
 * Manager), se calculan como tarifa de la temporada menos lo anotado.
 */

/** Meses naturales en el orden de la temporada (arranca en septiembre, como getCurrentSeason). */
export const SEASON_MONTH_ORDER = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8] as const;

const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const MONTH_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

export const FEE_AUDIENCES: FeeAudience[] = ["base", "senior", "aficionados"];

export const FEE_AUDIENCE_LABELS: Record<FeeAudience, string> = {
  base: "Base (minivoley–júnior)",
  senior: "Sénior",
  aficionados: "Aficionados",
};

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? String(month);
}

export function monthShort(month: number): string {
  return MONTH_SHORT[month - 1] ?? String(month);
}

/** Posición del mes dentro de la temporada (septiembre = 0). */
export function seasonMonthIndex(month: number): number {
  return SEASON_MONTH_ORDER.indexOf(month as (typeof SEASON_MONTH_ORDER)[number]);
}

export function sortSeasonMonths(months: readonly number[]): number[] {
  return [...months].sort((a, b) => seasonMonthIndex(a) - seasonMonthIndex(b));
}

/** Audiencia de cobro según la categoría del equipo; sin equipo no genera cuotas. */
export function audienceForCategory(category: string | null | undefined): FeeAudience | null {
  if (!category) return null;
  if (category === "senior") return "senior";
  if (category === "aficionados") return "aficionados";
  return "base";
}

/** Año natural en que cae un mes de la temporada (sep–dic = año de inicio; ene–ago = siguiente). */
export function seasonMonthYear(season: SeasonId, month: number): number {
  const start = seasonStartYear(season);
  return month >= 9 ? start : start + 1;
}

/** Día del mes (incluido) a partir del cual una mensualidad se considera vencida. */
export const MONTHLY_DUE_DAY = 10;

/** Mensualidad vencida (aviso) desde el día `MONTHLY_DUE_DAY` de su mes. */
export function isSeasonMonthDue(season: SeasonId, month: number, today: Date): boolean {
  const year = seasonMonthYear(season, month);
  const dueDate = new Date(year, month - 1, MONTHLY_DUE_DAY);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return todayStart >= dueDate;
}

/** Mensualidad atrasada (crítica) cuando su mes ya ha terminado. */
export function isSeasonMonthLate(season: SeasonId, month: number, today: Date): boolean {
  const year = seasonMonthYear(season, month);
  const todayKey = today.getFullYear() * 12 + today.getMonth();
  const monthKey = year * 12 + (month - 1);
  return todayKey > monthKey;
}

/** YYYY-MM-DD en calendario local (evita desfaces UTC al comparar con `due_date`). */
export function localDateKey(today: Date): string {
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Pago único vencido (aviso): desde el día `MONTHLY_DUE_DAY` del mes de `due_date`
 * (solo cuenta el mes, no el día). Sin `due_date` → vencido (comportamiento histórico).
 */
export function isOnceFeeOverdue(dueDate: string | null | undefined, today: Date): boolean {
  if (!dueDate) return true;
  const [year, month] = dueDate.split("-").map(Number);
  const dueFrom = new Date(year, month - 1, MONTHLY_DUE_DAY);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return todayStart >= dueFrom;
}

/** Pago único atrasado (crítico) cuando el mes de `due_date` ha terminado; sin fecha → atrasado. */
export function isOnceFeeLate(dueDate: string | null | undefined, today: Date): boolean {
  if (!dueDate) return true;
  const [year, month] = dueDate.split("-").map(Number);
  return today.getFullYear() * 12 + today.getMonth() > year * 12 + (month - 1);
}

/** Importe unitario de una línea para un jugador; null si todavía no tiene importe. */
export function lineAmountFor(
  line: Pick<SeasonFeeLine, "amount" | "amount_extended" | "kind">,
  audience: FeeAudience,
  paysExtendedMonthly: boolean,
): number | null {
  if (
    line.kind === "monthly" &&
    audience === "base" &&
    paysExtendedMonthly &&
    line.amount_extended != null
  ) {
    return line.amount_extended;
  }
  return line.amount;
}

export type FeePaymentLike = {
  amount: number;
  status: string;
  fee_code: string | null;
  billing_month: number | null;
};

/**
 * Anulación de lo pendiente de un concepto (`payment_waivers`): el club decide no cobrar ese
 * importe (ausencias, cambio de cuota…). Es aditiva: no toca ningún cobro anotado.
 * `billing_month` 0 = concepto único (sin mes).
 */
export type FeeWaiverLike = {
  fee_code: string;
  billing_month: number;
  amount: number;
  reason?: string | null;
};

/** Cobro puntual a este jugador (`payment_charges`): se comporta como un concepto único. */
export type FeeChargeLike = {
  code: string;
  label: string;
  amount: number;
  due_date: string | null;
};

export type FeeObligation = {
  /** `code` para únicos, `code:mes` para mensualidades. */
  key: string;
  code: string;
  label: string;
  kind: FeeLineKind;
  month: number | null;
  /** Lo que hay que cobrar ya descontada la anulación (`waived`); `due + waived` es la tarifa. */
  due: number;
  paid: number;
  remaining: number;
  /** Importe que el club ha decidido no cobrar de este concepto (0 si no hay anulación). */
  waived: number;
  /** Motivo de la anulación, si lo hay. */
  waivedReason: string | null;
  /** Cobrado de más que se ha justificado; ya va sumado en `due`. */
  justified?: number;
  justifiedReason?: string | null;
  /**
   * Vencido: únicos desde el día 10 del mes de `due_date` (o siempre si no hay fecha);
   * mensualidades desde el día 10 de su mes.
   */
  overdue: boolean;
  /**
   * Atrasado (crítico): cuando el mes natural (de `due_date` en únicos, o el de la
   * mensualidad) ya ha terminado; únicos sin fecha → siempre.
   */
  late: boolean;
};

export function obligationKey(code: string, month: number | null): string {
  return month == null ? code : `${code}:${month}`;
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function sumPaid(
  payments: readonly FeePaymentLike[],
  code: string,
  month: number | null,
): number {
  let total = 0;
  for (const payment of payments) {
    if (payment.status !== "paid") continue;
    if (payment.fee_code !== code) continue;
    if (month != null && payment.billing_month !== month) continue;
    total += payment.amount;
  }
  return roundCents(total);
}

/** Anulación aplicable a una obligación: no puede pasar de la tarifa. */
function waiverFor(
  waivers: readonly FeeWaiverLike[],
  code: string,
  month: number | null,
  amount: number,
): { waived: number; reason: string | null } {
  const waiver = waivers.find((w) => w.fee_code === code && w.billing_month === (month ?? 0));
  if (!waiver) return { waived: 0, reason: null };
  return {
    waived: Math.min(roundCents(waiver.amount), amount),
    reason: waiver.reason ?? null,
  };
}

/**
 * Suma a la cuota lo justificado, solo hasta lo realmente cobrado de más: si luego se anula el
 * cobro, la justificación no crea deuda.
 */
function applyJustification(
  obligation: FeeObligation,
  justifications: readonly FeeWaiverLike[],
): FeeObligation {
  const found = justifications.find(
    (j) => j.fee_code === obligation.code && j.billing_month === (obligation.month ?? 0),
  );
  if (!found) return obligation;
  const justified = Math.min(
    roundCents(found.amount),
    Math.max(0, roundCents(obligation.paid - obligation.due)),
  );
  if (justified === 0) return obligation;
  return {
    ...obligation,
    due: roundCents(obligation.due + justified),
    justified,
    justifiedReason: found.reason ?? null,
  };
}

/** Todo lo que cubre la tarifa del jugador, con lo ya cobrado y el resto por concepto/mes. */
export function computeObligations({
  season,
  audience,
  paysExtendedMonthly,
  lines,
  payments,
  today,
  waivers = [],
  charges = [],
  justifications = [],
}: {
  season: SeasonId;
  audience: FeeAudience | null;
  paysExtendedMonthly: boolean;
  lines: readonly SeasonFeeLine[];
  payments: readonly FeePaymentLike[];
  today: Date;
  /** Anulaciones del jugador en la temporada (lo anulado se resta de lo que debe). */
  waivers?: readonly FeeWaiverLike[];
  /** Cobros a grupos que incluyen al jugador; se deben aunque no tenga tarifa. */
  charges?: readonly FeeChargeLike[];
  /** Cobros de más justificados (`payment_justifications`). */
  justifications?: readonly FeeWaiverLike[];
}): FeeObligation[] {
  const out: FeeObligation[] = [];
  const audienceLines = lines
    .filter((line) => audience != null && line.audience === audience)
    .sort((a, b) => a.sort_order - b.sort_order);

  for (const line of audienceLines) {
    const amount = lineAmountFor(line, audience!, paysExtendedMonthly);
    if (amount == null) continue;

    if (line.kind === "once") {
      const paid = sumPaid(payments, line.code, null);
      const { waived, reason } = waiverFor(waivers, line.code, null, amount);
      const due = roundCents(amount - waived);
      out.push({
        key: obligationKey(line.code, null),
        code: line.code,
        label: line.label,
        kind: "once",
        month: null,
        due,
        paid,
        remaining: Math.max(0, roundCents(due - paid)),
        waived,
        waivedReason: reason,
        overdue: isOnceFeeOverdue(line.due_date, today),
        late: isOnceFeeLate(line.due_date, today),
      });
      continue;
    }

    for (const month of sortSeasonMonths(line.months)) {
      const paid = sumPaid(payments, line.code, month);
      const { waived, reason } = waiverFor(waivers, line.code, month, amount);
      const due = roundCents(amount - waived);
      out.push({
        key: obligationKey(line.code, month),
        code: line.code,
        label: line.label,
        kind: "monthly",
        month,
        due,
        paid,
        remaining: Math.max(0, roundCents(due - paid)),
        waived,
        waivedReason: reason,
        overdue: isSeasonMonthDue(season, month, today),
        late: isSeasonMonthLate(season, month, today),
      });
    }
  }

  for (const charge of charges) {
    const paid = sumPaid(payments, charge.code, null);
    const { waived, reason } = waiverFor(waivers, charge.code, null, charge.amount);
    const due = roundCents(charge.amount - waived);
    out.push({
      key: obligationKey(charge.code, null),
      code: charge.code,
      label: charge.label,
      kind: "once",
      month: null,
      due,
      paid,
      remaining: Math.max(0, roundCents(due - paid)),
      waived,
      waivedReason: reason,
      overdue: isOnceFeeOverdue(charge.due_date, today),
      late: isOnceFeeLate(charge.due_date, today),
    });
  }

  return out.map((obligation) => applyJustification(obligation, justifications));
}

export function openObligations(obligations: readonly FeeObligation[]): FeeObligation[] {
  return obligations.filter((o) => o.remaining > 0);
}

/** Pendientes ordenados: lo vencido primero, luego los meses por llegar. */
export function sortOpenObligations(obligations: readonly FeeObligation[]): FeeObligation[] {
  const open = openObligations(obligations);
  return [...open.filter((o) => o.overdue), ...open.filter((o) => !o.overdue)];
}

/**
 * Cobros pagados que no cierran ninguna línea: sin fee_code, o mensualidad antigua
 * sin mes (no se adivina el mes). El listado los muestra aparte.
 */
export function isUnassignedPayment(
  payment: FeePaymentLike,
  monthlyCodes: ReadonlySet<string>,
): boolean {
  if (payment.status !== "paid") return false;
  return (
    payment.fee_code == null || (monthlyCodes.has(payment.fee_code) && payment.billing_month == null)
  );
}

export function monthlyFeeCodes(lines: readonly SeasonFeeLine[]): Set<string> {
  return new Set(lines.filter((l) => l.kind === "monthly").map((l) => l.code));
}

export function unassignedPaidPayments(
  payments: readonly FeePaymentLike[],
  lines: readonly SeasonFeeLine[],
): { count: number; total: number } {
  const monthlyCodes = monthlyFeeCodes(lines);
  let count = 0;
  let total = 0;
  for (const payment of payments) {
    if (!isUnassignedPayment(payment, monthlyCodes)) continue;
    count += 1;
    total += payment.amount;
  }
  return { count, total: roundCents(total) };
}

export type MonthlyGroup = {
  code: string;
  label: string;
  months: number[];
  remaining: number;
};

export type PendingSummary = {
  overdueOnce: FeeObligation[];
  overdueMonthly: MonthlyGroup[];
  upcomingMonthly: MonthlyGroup[];
  hasOverdue: boolean;
  hasUpcoming: boolean;
};

function groupMonthly(obligations: readonly FeeObligation[]): MonthlyGroup[] {
  const byCode = new Map<string, MonthlyGroup>();
  for (const o of obligations) {
    if (o.kind !== "monthly" || o.month == null) continue;
    const group = byCode.get(o.code) ?? {
      code: o.code,
      label: o.label,
      months: [],
      remaining: 0,
    };
    group.months.push(o.month);
    group.remaining = roundCents(group.remaining + o.remaining);
    byCode.set(o.code, group);
  }
  return [...byCode.values()].map((g) => ({ ...g, months: sortSeasonMonths(g.months) }));
}

export function summarizeObligations(obligations: readonly FeeObligation[]): PendingSummary {
  const open = openObligations(obligations);
  const overdue = open.filter((o) => o.overdue);
  const upcoming = open.filter((o) => !o.overdue);
  const overdueMonthly = groupMonthly(overdue);
  const upcomingMonthly = groupMonthly(upcoming);
  return {
    overdueOnce: overdue.filter((o) => o.kind === "once"),
    overdueMonthly,
    upcomingMonthly,
    hasOverdue: overdue.length > 0,
    hasUpcoming: upcoming.length > 0,
  };
}

/** `Oct–Jun · 9`, `Oct, Nov · 2` o `Mar`: rachas consecutivas de la temporada y el total. */
export function formatMonthGroup(months: readonly number[]): string {
  const ordered = sortSeasonMonths(months);
  if (ordered.length === 0) return "";

  const runs: number[][] = [];
  for (const month of ordered) {
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    if (run && last != null && seasonMonthIndex(month) === seasonMonthIndex(last) + 1) {
      run.push(month);
    } else {
      runs.push([month]);
    }
  }

  const label = runs
    .map((run) =>
      run.length >= 3
        ? `${monthShort(run[0])}–${monthShort(run[run.length - 1])}`
        : run.map(monthShort).join(", "),
    )
    .join(", ");

  return ordered.length > 1 ? `${label} · ${ordered.length}` : label;
}

/** Texto del concepto que se anota en `payments.concept`: `Cuota mensual — octubre`. */
export function obligationConcept(obligation: Pick<FeeObligation, "label" | "month">): string {
  return obligation.month == null
    ? obligation.label
    : `${obligation.label} — ${monthName(obligation.month)}`;
}
