"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge } from "@/components/club/Badge";
import {
  FacetSearchBar,
  type FacetChip,
  type FacetField,
} from "@/components/club/FacetSearchBar";
import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { AddCoachFromPlayerSheet } from "@/components/coaches/AddCoachFromPlayerSheet";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { PendingMark, PhotoThumb } from "@/components/roster/PlayerListCells";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { coachPhotoRoute, formatCoachLevel, type Coach } from "@/lib/coaches/constants";
import {
  COACH_LEVEL_FILTER_VALUES,
  COACH_LEVEL_NONE,
  COACH_PENDING_LABELS,
  COACH_PENDING_VALUES,
  coachPendingSteps,
  filterCoaches,
} from "@/lib/coaches/list-filter";
import { appRoutes } from "@/lib/constants";
import { isoToEsDate } from "@/lib/roster/dates";
import { phoneHref } from "@/lib/roster/phone-href";
import type { TaskPlayerOption } from "@/components/tasks/TaskFields";
import { cn } from "@/lib/utils";

const STEP_LABELS: Record<ReturnType<typeof coachPendingSteps>[number], string> = {
  foto: "Foto hecha",
  canaria: "Alta en la Canaria",
  espanola: "Alta en la Española",
};

const FACET_FIELDS: FacetField[] = [
  {
    key: "level",
    label: "Nivel",
    options: COACH_LEVEL_FILTER_VALUES.map((value) => ({
      value,
      label: formatCoachLevel(value === COACH_LEVEL_NONE ? null : value),
    })),
  },
  {
    key: "pending",
    label: "Alta",
    options: COACH_PENDING_VALUES.map((value) => ({ value, label: COACH_PENDING_LABELS[value] })),
  },
];

const fullName = (coach: Coach) => `${coach.first_name} ${coach.last_name}`;

const empty = <span className="text-muted-foreground">—</span>;

function CoachThumb({ coach }: { coach: Coach }) {
  return (
    <PhotoThumb
      src={coach.photo_path ? coachPhotoRoute(coach.id, { thumb: true }) : null}
      firstName={coach.first_name}
      lastName={coach.last_name}
    />
  );
}

export function CoachList({
  coaches,
  players,
}: {
  coaches: Coach[];
  /** Jugadores que se pueden dar de alta como entrenadores. */
  players: TaskPlayerOption[];
}) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [facets, setFacets] = useState<FacetChip[]>([]);
  const [showInactive, setShowInactive] = useState(false);

  const visible = useMemo(() => {
    const values = (key: string) => facets.filter((f) => f.key === key).map((f) => f.value);
    return filterCoaches(coaches, {
      query,
      levels: values("level"),
      pending: values("pending"),
      showInactive,
    });
  }, [coaches, query, facets, showInactive]);

  const inactiveCount = coaches.filter((coach) => !coach.is_active).length;
  const searching = query.trim().length > 0 || facets.length > 0;

  function toggleFacet(chip: FacetChip) {
    setFacets((prev) => {
      const rest = prev.filter((f) => f.key !== chip.key || f.value !== chip.value);
      return rest.length < prev.length ? rest : [...prev, chip];
    });
  }

  function clearFilters() {
    setQuery("");
    setFacets([]);
  }

  return (
    <DashboardPage
      actions={
        <div className="clothing-toolbar hidden md:flex">
          <Link href={appRoutes.coaches.new} className="btn-secondary">
            Nuevo desde cero
          </Link>
          <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
            Desde jugador
          </button>
        </div>
      }
    >
      <div className="clothing-page-with-sticky flex flex-col gap-3">
        <div
          className={inactiveCount > 0 ? "flex flex-col gap-3 md:flex-row md:items-start" : undefined}
        >
          <FacetSearchBar
            query={query}
            onQueryChange={setQuery}
            facets={facets}
            fields={FACET_FIELDS}
            onToggleFacet={toggleFacet}
            onRemoveGroup={(key) => setFacets((prev) => prev.filter((f) => f.key !== key))}
            onClear={clearFilters}
            placeholder="Buscar nombre, DNI, teléfono…"
            searchLabel="Buscar entrenadores"
            className="md:min-w-0 md:flex-1"
          />
          {inactiveCount > 0 ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 md:mt-1 md:min-h-8 md:shrink-0 md:px-1">
              <input
                type="checkbox"
                className="size-4 shrink-0 rounded border-[var(--club-border)] accent-brand"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              <span className="text-sm font-medium text-foreground">
                Mostrar bajas
                <span className="ml-1.5 tabular-nums text-muted-foreground">({inactiveCount})</span>
              </span>
            </label>
          ) : null}
        </div>

        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--club-border)] px-6 py-10 text-center">
            <p className="font-medium text-foreground">
              {coaches.length === 0 ? "Aún no hay entrenadores" : "Ningún entrenador coincide"}
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {coaches.length === 0
                ? "Da de alta al primero."
                : searching
                  ? "Prueba otra búsqueda o quita algún filtro."
                  : "Marca mostrar bajas para verlas."}
            </p>
            {coaches.length === 0 ? (
              <button type="button" className="btn-primary mt-5 min-h-11" onClick={() => setAdding(true)}>
                Añadir desde jugador
              </button>
            ) : searching ? (
              <button type="button" className="btn-secondary mt-5 min-h-11" onClick={clearFilters}>
                Limpiar filtros
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-[var(--club-border)] bg-[var(--club-surface)]/60 px-2.5 py-1.5">
              <p className="flex min-h-8 items-center text-[13px] font-medium tabular-nums text-foreground">
                {visible.length} entrenador{visible.length === 1 ? "" : "es"}
              </p>
            </div>

            <div className="club-table-wrap hidden md:block">
              <table className="club-table">
                <thead>
                  <tr>
                    <th className="w-12">
                      <span className="sr-only">Foto</span>
                    </th>
                    <th>Entrenador</th>
                    <th className="w-[7.5rem]">DNI</th>
                    <th className="w-[7.5rem]">Nacimiento</th>
                    <th className="w-[9.5rem]">Teléfono</th>
                    <th>Nivel</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((coach) => (
                    <tr key={coach.id} className={cn(!coach.is_active && "opacity-70")}>
                      <td>
                        <CoachThumb coach={coach} />
                      </td>
                      <td>
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Link
                            href={appRoutes.coaches.detail(coach.id)}
                            className="club-table__primary min-w-0 truncate hover:underline"
                          >
                            {fullName(coach)}
                          </Link>
                          <PendingMark
                            items={coachPendingSteps(coach).map((step) => STEP_LABELS[step])}
                          />
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {coach.email ?? "Sin correo"}
                          {coach.clothing_size
                            ? ` · ${formatClothingSize(coach.clothing_size)}`
                            : null}
                          {!coach.is_active ? " · Baja" : null}
                        </p>
                      </td>
                      <td className="text-sm tabular-nums">{coach.dni ?? empty}</td>
                      <td className="text-sm tabular-nums">
                        {isoToEsDate(coach.birth_date) || empty}
                      </td>
                      <td>
                        {coach.phone ? (
                          <a
                            href={phoneHref(coach.phone)}
                            className="text-sm font-medium text-brand tabular-nums hover:underline"
                          >
                            {coach.phone}
                          </a>
                        ) : (
                          <span className="text-sm">{empty}</span>
                        )}
                      </td>
                      <td className="text-sm">{coach.level ? formatCoachLevel(coach.level) : empty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="flex flex-col gap-1.5 md:hidden">
              {visible.map((coach) => {
                const steps = coachPendingSteps(coach);
                return (
                  <li key={coach.id} className="clothing-list-card !px-2.5 !py-2">
                    <div className="flex items-baseline gap-1.5">
                      <Link
                        href={appRoutes.coaches.detail(coach.id)}
                        className="min-w-0 truncate text-sm font-semibold leading-tight tracking-tight text-foreground hover:underline"
                      >
                        {fullName(coach)}
                      </Link>
                      <span className="min-w-0 truncate text-[11px] font-medium leading-tight text-muted-foreground">
                        · {formatCoachLevel(coach.level)}
                      </span>
                      {coach.is_active ? null : (
                        <Badge variant="secondary" className="ml-auto shrink-0 text-[10px]">
                          Baja
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] leading-snug text-[var(--club-fg-muted)]">
                      {coach.phone ? (
                        <a
                          href={phoneHref(coach.phone)}
                          className="font-medium tabular-nums text-brand"
                        >
                          {coach.phone}
                        </a>
                      ) : (
                        <span>—</span>
                      )}
                      {coach.clothing_size
                        ? ` · ${formatClothingSize(coach.clothing_size)}`
                        : null}
                    </p>
                    {steps.length > 0 ? (
                      <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Falta del alta">
                        {steps.map((step) => (
                          <li
                            key={step}
                            className="inline-flex min-h-6 items-center rounded-full bg-[var(--club-warning-muted)] px-2 text-[11px] font-semibold leading-none text-[var(--club-warning-strong)]"
                          >
                            Falta: {STEP_LABELS[step]}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <ClothingStickyActionBar
          layout="split"
          actions={[
            {
              type: "link",
              label: "Desde cero",
              href: appRoutes.coaches.new,
              variant: "secondary",
            },
            {
              type: "button",
              label: "Desde jugador",
              primacy: "primary",
              onClick: () => setAdding(true),
            },
          ]}
        />
      </div>
      {adding ? <AddCoachFromPlayerSheet players={players} onClose={() => setAdding(false)} /> : null}
    </DashboardPage>
  );
}
