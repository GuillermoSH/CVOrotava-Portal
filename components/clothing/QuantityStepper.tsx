"use client";

import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Cantidad de una talla con −/+ y campo numérico (grande para el pulgar). `max` limita lo que se
 * puede poner; `over` marca en aviso una cantidad que supera lo esperado sin impedirla.
 */
export function QuantityStepper({
  label,
  hint,
  value,
  onChange,
  max = 9999,
  over = false,
  inputLabel,
}: {
  label: string;
  hint?: string;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
  max?: number;
  over?: boolean;
  /** Texto accesible del campo, p. ej. «Unidades de la talla M que han llegado». */
  inputLabel: string;
}) {
  const current = value ?? 0;
  const clamp = (next: number) => Math.max(0, Math.min(max, Math.trunc(next)));
  return (
    <div className={cn("ord-rcv-size", current > 0 && "ord-rcv-size--on", over && "ord-rcv-size--over")}>
      <div className="ord-rcv-size__head">
        <span className="ord-rcv-size__label">{label}</span>
        {hint ? <span className="ord-rcv-size__hint">{hint}</span> : null}
      </div>
      <div className="ord-rcv-size__control">
        <button
          type="button"
          className="ord-rcv-step"
          aria-label={`Quitar una de la talla ${label}`}
          disabled={current <= 0}
          onClick={() => onChange(current - 1 > 0 ? current - 1 : undefined)}
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={max}
          value={value ?? ""}
          placeholder="0"
          aria-label={inputLabel}
          className="ord-rcv-input"
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === "") return onChange(undefined);
            const next = clamp(Number(raw));
            onChange(Number.isFinite(next) && next > 0 ? next : undefined);
          }}
        />
        <button
          type="button"
          className="ord-rcv-step"
          aria-label={`Añadir una de la talla ${label}`}
          disabled={current >= max}
          onClick={() => onChange(clamp(current + 1))}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
