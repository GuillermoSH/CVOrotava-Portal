"use client";

import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/club/Button";
import { Select } from "@/components/club/Select";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { FeeLineEditor } from "@/components/payments/FeeLineEditor";
import { copySeasonFeesAction } from "@/lib/actions/payments/fees";
import { appRoutes } from "@/lib/constants";
import {
  feeLineAmount,
  feeLineSchedule,
  feeLinesSeasonTotal,
  formatFeeEuros,
} from "@/lib/payments/fee-line-summary";
import { FEE_AUDIENCES, FEE_AUDIENCE_LABELS } from "@/lib/payments/fees";
import { buildSeasonId, formatSeasonShort, seasonStartYear } from "@/lib/season";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { FeeAudience, SeasonFeeLine } from "@/lib/types/db";

const NEW_LINE = "new";

function lineKey(line: SeasonFeeLine): string {
  return `${line.id}:${line.amount}:${line.amount_extended}:${line.months.join(",")}:${line.label}:${line.due_date ?? ""}`;
}

function audienceSummary(lines: readonly SeasonFeeLine[]): string {
  if (lines.length === 0) return "Sin líneas";
  const count = `${lines.length} línea${lines.length === 1 ? "" : "s"}`;
  const total = feeLinesSeasonTotal(lines);
  return total > 0 ? `${count} · ${formatFeeEuros(total)} por temporada` : count;
}

/** Fila de solo lectura de una línea; al pulsarla se abre su editor. */
function FeeLineRow({ line, onEdit }: { line: SeasonFeeLine; onEdit: () => void }) {
  const amount = feeLineAmount(line);
  return (
    <button
      type="button"
      onClick={onEdit}
      className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--club-surface-hover)] focus-visible:bg-[var(--club-surface-hover)] focus-visible:outline-none"
      aria-label={`Editar ${line.label}`}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-foreground">{line.label}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {feeLineSchedule(line)}
        </span>
      </span>
      <span className="text-right">
        <span
          className={cn(
            "block text-sm tabular-nums",
            line.amount == null ? "text-muted-foreground" : "font-medium text-foreground",
          )}
        >
          {amount.main}
        </span>
        {amount.sub ? (
          <span className="block text-xs tabular-nums text-muted-foreground">{amount.sub}</span>
        ) : null}
      </span>
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
    </button>
  );
}

function AudienceBlock({
  season,
  audience,
  lines,
}: {
  season: string;
  audience: FeeAudience;
  lines: SeasonFeeLine[];
}) {
  const [open, setOpen] = useState(true);
  /** Id de la línea en edición, NEW_LINE para la nueva, o null. Una a la vez por grupo. */
  const [editing, setEditing] = useState<string | null>(null);
  const takenCodes = useMemo(() => new Set(lines.map((l) => l.code)), [lines]);
  const headingId = `fees-${audience}`;
  const panelId = `fees-${audience}-panel`;

  function addLine() {
    setOpen(true);
    setEditing(NEW_LINE);
  }

  return (
    <section
      className="overflow-hidden rounded-xl border border-[var(--club-border)] bg-[var(--club-surface)]"
      aria-labelledby={headingId}
    >
      <div className="flex items-center gap-2 pr-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left"
        >
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              !open && "-rotate-90",
            )}
            aria-hidden
          />
          <span className="min-w-0">
            <span id={headingId} className="block truncate font-semibold text-foreground">
              {FEE_AUDIENCE_LABELS[audience]}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {audienceSummary(lines)}
            </span>
          </span>
        </button>
        {editing !== NEW_LINE ? (
          <Button type="button" variant="ghost" size="sm" onClick={addLine}>
            <Plus className="size-4" aria-hidden />
            Añadir línea
          </Button>
        ) : null}
      </div>

      {open ? (
        <div id={panelId} className="divide-y divide-[var(--club-border)] border-t border-[var(--club-border)]">
          {lines.length === 0 && editing !== NEW_LINE ? (
            <p className="px-3.5 py-3 text-sm text-muted-foreground">
              Sin líneas: esta categoría no genera cuotas en la temporada.
            </p>
          ) : null}
          {lines.map((line) =>
            editing === line.id ? (
              <FeeLineEditor
                key={lineKey(line)}
                season={season}
                audience={audience}
                line={line}
                takenCodes={takenCodes}
                onClose={() => setEditing(null)}
              />
            ) : (
              <FeeLineRow key={line.id} line={line} onEdit={() => setEditing(line.id)} />
            ),
          )}
          {editing === NEW_LINE ? (
            <FeeLineEditor
              season={season}
              audience={audience}
              line={null}
              takenCodes={takenCodes}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function FeeTariffsPageClient({
  season,
  currentSeason,
  seasonOptions,
  lines,
}: {
  season: string;
  currentSeason: string;
  seasonOptions: { value: string; label: string }[];
  lines: SeasonFeeLine[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const previousSeason = buildSeasonId(seasonStartYear(season) - 1);


  // Memorizado: el shell vuelve a fijar la cabecera cada vez que cambia esta referencia.
  const seasonPicker = useMemo(
    () => (
      <div className="flex items-center gap-2 text-sm">
        <label htmlFor="fees-season" className="text-muted-foreground">
          Temporada
        </label>
        <Select
          id="fees-season"
          aria-label="Temporada"
          size="compact"
          value={season}
          onChange={(next) =>
            router.push(
              next === currentSeason
                ? appRoutes.payments.fees
                : `${appRoutes.payments.fees}?season=${encodeURIComponent(next)}`,
            )
          }
          options={seasonOptions}
          className="w-32"
        />
      </div>
    ),
    [season, currentSeason, seasonOptions, router],
  );

  function copyPrevious() {
    startTransition(async () => {
      const result = await copySeasonFeesAction({
        from_season: previousSeason,
        to_season: season,
      });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      if (result.copied === 0) {
        appToast.error(`La temporada ${formatSeasonShort(previousSeason)} no tiene tarifa`);
        return;
      }
      appToast.success(`Tarifa copiada de ${formatSeasonShort(previousSeason)}`);
      router.refresh();
    });
  }

  return (
    <DashboardPage
      className="flex flex-col gap-4"
      actions={seasonPicker}
    >

      {lines.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-[var(--club-border)] px-5 py-6">
          <div>
            <p className="font-medium text-foreground">
              Esta temporada aún no tiene tarifa
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Cópiala de la temporada anterior y ajusta los importes, o añade las líneas a mano.
            </p>
          </div>
          <Button type="button" onClick={copyPrevious} disabled={pending}>
            Copiar de {formatSeasonShort(previousSeason)}
          </Button>
        </div>
      ) : null}

      {FEE_AUDIENCES.map((audience) => (
        <AudienceBlock
          key={audience}
          season={season}
          audience={audience}
          lines={lines.filter((line) => line.audience === audience)}
        />
      ))}
    </DashboardPage>
  );
}
