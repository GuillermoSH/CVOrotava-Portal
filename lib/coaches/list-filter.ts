/** Búsqueda y filtros del listado de entrenadores (son pocos: se filtra en el navegador). */

import { COACH_LEVELS, type Coach } from "@/lib/coaches/constants";
import { searchIncludes } from "@/lib/text/search";

export const COACH_LEVEL_NONE = "sin_indicar";

export const COACH_PENDING_VALUES = ["alta", "foto", "canaria", "espanola"] as const;

type CoachPending = (typeof COACH_PENDING_VALUES)[number];

export const COACH_PENDING_LABELS: Record<CoachPending, string> = {
  alta: "Alta incompleta",
  foto: "Sin foto hecha",
  canaria: "Sin alta en la Canaria",
  espanola: "Sin alta en la Española",
};

/** Pasos del alta que faltan, en el orden de la ficha. */
export function coachPendingSteps(coach: Coach): Exclude<CoachPending, "alta">[] {
  const steps: Exclude<CoachPending, "alta">[] = [];
  if (!coach.photo_taken) steps.push("foto");
  if (!coach.license_completed) steps.push("canaria");
  if (!coach.spanish_license_completed) steps.push("espanola");
  return steps;
}

export type CoachListFilter = {
  query: string;
  /** Valores de `COACH_LEVELS` o `COACH_LEVEL_NONE`; varios suman. */
  levels: string[];
  /** Valores de `COACH_PENDING_VALUES`; varios suman. */
  pending: string[];
  showInactive: boolean;
};

function matchesQuery(coach: Coach, query: string): boolean {
  const name = `${coach.first_name} ${coach.last_name}`;
  const text = [name, coach.dni, coach.email, coach.phone].filter(Boolean).join(" ");
  if (searchIncludes(text, query)) return true;
  // El teléfono se encuentra aunque se escriba con otros espacios.
  const digits = query.replace(/\s/g, "");
  return /^\+?\d{3,}$/.test(digits) && (coach.phone ?? "").replace(/\s/g, "").includes(digits);
}

function matchesPending(coach: Coach, values: string[]): boolean {
  const steps: string[] = coachPendingSteps(coach);
  return values.some((value) => (value === "alta" ? steps.length > 0 : steps.includes(value)));
}

export function filterCoaches(coaches: Coach[], filter: CoachListFilter): Coach[] {
  return coaches.filter(
    (coach) =>
      (filter.showInactive || coach.is_active) &&
      (filter.levels.length === 0 || filter.levels.includes(coach.level ?? COACH_LEVEL_NONE)) &&
      (filter.pending.length === 0 || matchesPending(coach, filter.pending)) &&
      matchesQuery(coach, filter.query),
  );
}

export const COACH_LEVEL_FILTER_VALUES = [...COACH_LEVELS, COACH_LEVEL_NONE] as const;
