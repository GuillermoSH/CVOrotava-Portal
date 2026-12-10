/**
 * Club season helpers.
 *
 * Today the active season is derived from the calendar (1 September rollover).
 * Each Supabase row (teams, players, clothing_*) still stores its own `season`
 * text for history and filtering — there is no single `portal_settings` row yet.
 *
 * Future: read override from Supabase when a club config table exists.
 */

/** Canonical season id stored in DB, e.g. `"2026-27"`. */
export type SeasonId = string;

/** European club convention: new season on 1 September. */
const SEASON_START_MONTH = 8; // September (0-indexed)

/**
 * Returns the active club season for a given date.
 * Before 1 Sep → previous academic year; from 1 Sep → current pair.
 *
 * @example
 * getCurrentSeason(new Date("2026-08-31")) // "2025-26"
 * getCurrentSeason(new Date("2026-09-01")) // "2026-27"
 */
export function getCurrentSeason(referenceDate: Date = new Date()): SeasonId {
  const year = referenceDate.getFullYear();
  const seasonStartYear =
    referenceDate.getMonth() >= SEASON_START_MONTH ? year : year - 1;
  const endShort = (seasonStartYear + 1) % 100;
  return `${seasonStartYear}-${String(endShort).padStart(2, "0")}`;
}

/** Display helper: `"2026-27"` → `"26/27"`. */
export function formatSeasonShort(season: SeasonId): string {
  const [start, end] = season.split("-");
  if (!start || !end) return season;
  return `${start.slice(-2)}/${end}`;
}

/** Parse start year from season id for references like PED-2026-01. */
export function seasonStartYear(season: SeasonId): number {
  const year = Number(season.split("-")[0]);
  return Number.isFinite(year) ? year : new Date().getFullYear();
}

export function buildSeasonId(startYear: number): SeasonId {
  const endShort = (startYear + 1) % 100;
  return `${startYear}-${String(endShort).padStart(2, "0")}`;
}

/**
 * Prenda elegible al apuntar stock en una temporada de almacén:
 * misma temporada o anteriores (hasta `pastCount` años), nunca futuras.
 */
export function isProductEligibleForWarehouseSeason(
  productSeason: SeasonId,
  warehouseSeason: SeasonId,
  pastCount = 4,
): boolean {
  const productYear = seasonStartYear(productSeason);
  const warehouseYear = seasonStartYear(warehouseSeason);
  return productYear <= warehouseYear && productYear >= warehouseYear - pastCount;
}

export type SeasonSelectOption = {
  value: SeasonId;
  label: string;
};

/** Temporadas seleccionables (pasadas + actual + futuras). */
export function getSeasonSelectOptions(
  extraSeasons: SeasonId[] = [],
  config?: {
    referenceDate?: Date;
    pastCount?: number;
    futureCount?: number;
  },
): SeasonSelectOption[] {
  const { referenceDate = new Date(), pastCount = 2, futureCount = 1 } = config ?? {};
  const currentStart = seasonStartYear(getCurrentSeason(referenceDate));
  const ids = new Set<SeasonId>();

  for (let year = currentStart - pastCount; year <= currentStart + futureCount; year += 1) {
    ids.add(buildSeasonId(year));
  }

  for (const season of extraSeasons) {
    if (season.trim()) ids.add(season.trim());
  }

  return [...ids]
    .sort((a, b) => b.localeCompare(a, "es"))
    .map((value) => ({
      value,
      label: formatSeasonShort(value),
    }));
}

/**
 * Temporada con la que abre un listado filtrable: la actual si tiene algo; si no (recién
 * cambiada), todas, para no mostrar una pantalla vacía.
 */
export function defaultSeasonFilter(
  seasons: readonly SeasonId[],
  current: SeasonId = getCurrentSeason(),
): SeasonId | "all" {
  return seasons.includes(current) ? current : "all";
}

/**
 * Temporada en la que ocurrió algo (una entrega, una devolución), por su fecha. Una prenda de
 * una temporada anterior entregada hoy cuenta en la actual.
 */
export function seasonOfDate(iso: string): SeasonId {
  return getCurrentSeason(new Date(iso));
}
