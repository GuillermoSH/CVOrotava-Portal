"use client";

import { Check, Trash2, X } from "lucide-react";
import { useState } from "react";

import { Select } from "@/components/club/Select";
import { MobileStickyActionBar } from "@/components/layout/MobileStickyActionBar";
import {
  PLAYER_BULK_FIELD_LABELS,
  PLAYER_BULK_FIELDS,
  type PlayerBulkField,
} from "@/lib/roster/onboarding";
import { cn } from "@/lib/utils";

export type PlayerBulkFeeMode = "standard" | "extended" | "senior";

export const PLAYER_BULK_FEE_LABELS: Record<PlayerBulkFeeMode, string> = {
  standard: "Cuota normal",
  extended: "Cuota ampliada (30 €)",
  senior: "Paga como sénior",
};

const FIELD_OPTIONS = PLAYER_BULK_FIELDS.map((field) => ({
  value: field,
  label: PLAYER_BULK_FIELD_LABELS[field],
}));

const FEE_OPTIONS = (Object.keys(PLAYER_BULK_FEE_LABELS) as PlayerBulkFeeMode[]).map((mode) => ({
  value: mode,
  label: PLAYER_BULK_FEE_LABELS[mode],
}));

/**
 * Cambios de datos en lote: un campo del checklist (marcar / desmarcar) y la cuota. Se usa en
 * la barra de escritorio (en fila) y en la hoja «Más acciones» del móvil (apilado).
 */
export function PlayersBulkTools({
  layout,
  pending,
  onRequestBulk,
  onRequestFee,
}: {
  layout: "inline" | "stacked";
  pending: boolean;
  onRequestBulk: (field: PlayerBulkField, mark: boolean) => void;
  onRequestFee: (mode: PlayerBulkFeeMode) => void;
}) {
  const [field, setField] = useState<PlayerBulkField>("docs_delivered_to_family");
  const [feeMode, setFeeMode] = useState<PlayerBulkFeeMode>("extended");
  const stacked = layout === "stacked";

  const groupClass = cn(
    "flex gap-2 rounded-xl border border-[var(--club-border)] bg-[var(--club-surface)]",
    stacked ? "flex-col p-3" : "items-center py-1.5 pl-3 pr-1.5",
  );
  const labelClass = "shrink-0 text-xs font-semibold text-[var(--club-fg-muted)]";
  const controlsClass = cn("flex gap-1.5", stacked ? "flex-col" : "items-center");
  const selectClass = stacked ? "w-full" : "w-48";
  const buttonClass = cn("btn-secondary min-h-9 gap-1.5 text-xs", stacked && "min-h-11 flex-1 text-sm");

  return (
    <div className={cn("flex gap-2", stacked ? "flex-col" : "flex-wrap items-stretch")}>
      <div className={groupClass} role="group" aria-label="Checklist en la selección">
        <span className={labelClass}>Checklist</span>
        <div className={controlsClass}>
          <Select
            size="compact"
            className={selectClass}
            value={field}
            onChange={(value) => setField(value as PlayerBulkField)}
            options={FIELD_OPTIONS}
            aria-label="Campo a marcar o desmarcar"
            disabled={pending}
          />
          <div className="flex gap-1.5">
            <button
              type="button"
              className={buttonClass}
              disabled={pending}
              onClick={() => onRequestBulk(field, true)}
            >
              <Check className="size-3.5" aria-hidden />
              Marcar
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={pending}
              onClick={() => onRequestBulk(field, false)}
            >
              <X className="size-3.5" aria-hidden />
              Desmarcar
            </button>
          </div>
        </div>
      </div>

      <div className={groupClass} role="group" aria-label="Cuota de la selección">
        <span className={labelClass}>Cuota</span>
        <div className={controlsClass}>
          <Select
            size="compact"
            className={selectClass}
            value={feeMode}
            onChange={(value) => setFeeMode(value as PlayerBulkFeeMode)}
            options={FEE_OPTIONS}
            aria-label="Cuota a aplicar"
            disabled={pending}
          />
          <button
            type="button"
            className={buttonClass}
            disabled={pending}
            onClick={() => onRequestFee(feeMode)}
          >
            Aplicar
          </button>
        </div>
      </div>
    </div>
  );
}

type PlayersBulkBarProps = {
  variant: "desktop" | "mobile";
  selectedCount: number;
  selectedActiveCount: number;
  selectedInactiveCount: number;
  pending: boolean;
  canDelete: boolean;
  onClearSelection: () => void;
  onDeactivate: () => void;
  onReactivate: () => void;
  onMove: () => void;
  onDelete: () => void;
  onExport?: () => void;
  onRequestBulk: (field: PlayerBulkField, mark: boolean) => void;
  onRequestFee: (mode: PlayerBulkFeeMode) => void;
  onMoreActions?: () => void;
};

export function PlayersBulkBar({
  variant,
  selectedCount,
  selectedActiveCount,
  selectedInactiveCount,
  pending,
  canDelete,
  onClearSelection,
  onDeactivate,
  onReactivate,
  onMove,
  onDelete,
  onExport,
  onRequestBulk,
  onRequestFee,
  onMoreActions,
}: PlayersBulkBarProps) {
  if (variant === "desktop") {
    return (
      <div className="mt-2.5 hidden flex-col gap-2.5 border-t border-[color-mix(in_srgb,var(--club-brand)_16%,transparent)] pt-2.5 md:flex">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-secondary min-h-9 text-xs"
            disabled={pending}
            onClick={onMove}
          >
            Mover a equipo
          </button>
          {onExport ? (
            <button
              type="button"
              className="btn-secondary min-h-9 text-xs"
              disabled={pending}
              onClick={onExport}
            >
              Exportar CSV
            </button>
          ) : null}
          {selectedActiveCount > 0 ? (
            <button
              type="button"
              className="btn-secondary min-h-9 text-xs"
              disabled={pending}
              onClick={onDeactivate}
            >
              Dar de baja ({selectedActiveCount})
            </button>
          ) : null}
          {selectedInactiveCount > 0 ? (
            <button
              type="button"
              className="btn-secondary min-h-9 text-xs"
              disabled={pending}
              onClick={onReactivate}
            >
              Reactivar ({selectedInactiveCount})
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              className="ml-auto inline-flex min-h-9 cursor-pointer touch-manipulation items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-60"
              disabled={pending}
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" aria-hidden />
              Eliminar ({selectedCount})
            </button>
          ) : null}
        </div>
        <PlayersBulkTools
          layout="inline"
          pending={pending}
          onRequestBulk={onRequestBulk}
          onRequestFee={onRequestFee}
        />
      </div>
    );
  }

  return (
    <MobileStickyActionBar>
      <div className="clothing-sticky-bar__inner clothing-sticky-bar__inner--bulk gap-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <p className="text-sm font-semibold tabular-nums text-foreground">
            {selectedCount} seleccionado{selectedCount === 1 ? "" : "s"}
          </p>
          <button
            type="button"
            className="min-h-8 cursor-pointer touch-manipulation rounded-lg px-2 text-xs font-medium text-[var(--club-fg-muted)]"
            onClick={onClearSelection}
          >
            Quitar selección
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedActiveCount > 0 ? (
            <button
              type="button"
              className="inline-flex min-h-8 cursor-pointer touch-manipulation items-center rounded-full border border-[var(--club-border)] bg-[var(--club-surface-2)] px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--club-surface-hover)] disabled:opacity-60"
              disabled={pending}
              onClick={onDeactivate}
            >
              Baja
            </button>
          ) : null}
          {selectedInactiveCount > 0 ? (
            <button
              type="button"
              className="inline-flex min-h-8 cursor-pointer touch-manipulation items-center rounded-full border border-[var(--club-border)] bg-[var(--club-surface-2)] px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--club-surface-hover)] disabled:opacity-60"
              disabled={pending}
              onClick={onReactivate}
            >
              Reactivar
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex min-h-8 cursor-pointer touch-manipulation items-center rounded-full border border-[var(--club-border)] bg-[var(--club-surface-2)] px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--club-surface-hover)] disabled:opacity-60"
            disabled={pending}
            onClick={onMove}
          >
            Mover
          </button>
          {onExport ? (
            <button
              type="button"
              className="inline-flex min-h-8 cursor-pointer touch-manipulation items-center rounded-full border border-[var(--club-border)] bg-[var(--club-surface-2)] px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--club-surface-hover)] disabled:opacity-60"
              disabled={pending}
              onClick={onExport}
            >
              CSV
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              className="inline-flex min-h-8 cursor-pointer touch-manipulation items-center rounded-full border border-[color-mix(in_srgb,var(--club-danger)_35%,var(--club-border))] bg-[var(--club-surface-2)] px-2.5 text-[11px] font-semibold text-[var(--club-danger)] transition-colors hover:bg-[var(--club-surface-hover)] disabled:opacity-60"
              disabled={pending}
              onClick={onDelete}
            >
              Eliminar
            </button>
          ) : null}
          {onMoreActions ? (
            <button
              type="button"
              className="ml-auto inline-flex min-h-8 cursor-pointer touch-manipulation items-center rounded-full px-2.5 text-[11px] font-semibold text-brand transition-colors hover:bg-[var(--club-brand-soft)] disabled:opacity-60"
              disabled={pending}
              onClick={onMoreActions}
            >
              Más acciones
            </button>
          ) : null}
        </div>
      </div>
    </MobileStickyActionBar>
  );
}
