"use client";

import { useMemo, useState } from "react";

import { Input } from "@/components/club/Input";
import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { QuantityStepper } from "@/components/clothing/QuantityStepper";
import { formatProductShort } from "@/lib/clothing/formatProduct";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import {
  allocateBySize,
  chooseAll,
  type PlanGroup,
} from "@/lib/clothing/serigraphyPlan";
import type { ClothingInventoryLotWithDetails } from "@/lib/types/db";

type Chosen = Record<string, number | undefined>;

/**
 * Elegir cuántas unidades de cada prenda y talla (de un conjunto de lotes) entran en una operación:
 * enviar a serigrafía o registrar una vuelta parcial. Reparte lo elegido entre los lotes.
 */
export function LotQuantitySheet({
  open,
  onClose,
  title,
  description,
  groups,
  pending,
  allLabel,
  submitLabel,
  emptyLabel,
  withNotes = false,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  groups: PlanGroup<ClothingInventoryLotWithDetails>[];
  pending: boolean;
  /** Texto del atajo que lo elige todo, p. ej. «Enviar todo». */
  allLabel: string;
  /** Texto del botón con unidades elegidas, p. ej. (n) => `Enviar ${n} uds`. */
  submitLabel: (units: number) => string;
  emptyLabel: string;
  withNotes?: boolean;
  onSubmit: (
    items: { lot_id: string; quantity: number }[],
    notes: string | undefined,
    reset: () => void,
  ) => void;
}) {
  const [chosen, setChosen] = useState<Chosen>({});
  const [notes, setNotes] = useState("");

  const draft = useMemo(() => allocateBySize(groups, chosen), [groups, chosen]);
  const total = groups.reduce((sum, group) => sum + group.units, 0);

  function reset() {
    setChosen({});
    setNotes("");
  }

  function pick(next: Chosen) {
    setChosen((prev) => ({ ...prev, ...next }));
  }

  return (
    <ClothingBottomSheet
      open={open}
      onClose={onClose}
      height="full"
      title={title}
      description={description}
      primaryAction={{
        label: draft.units === 0 ? emptyLabel : submitLabel(draft.units),
        onClick: () => onSubmit(draft.items, notes.trim() || undefined, reset),
        disabled: draft.units === 0,
        pending,
      }}
      secondaryAction={{ label: "Cancelar", onClick: onClose, disabled: pending }}
    >
      <div className="ord-rcv">
        <div className="ord-rcv__tools">
          <div className="ord-rcv__toggles">
            <button
              type="button"
              className="ord-chip"
              disabled={total === 0}
              onClick={() => setChosen(chooseAll(groups))}
            >
              {allLabel} ({total})
            </button>
            {draft.units > 0 ? (
              <button type="button" className="ord-chip" onClick={() => setChosen({})}>
                Vaciar
              </button>
            ) : null}
          </div>
        </div>

        <div className="ord-rcv__list">
          {groups.map((group) => {
            const product = group.sizes[0]!.lots[0]!.product;
            const label = formatProductShort(product);
            const groupChosen = group.sizes.reduce((sum, row) => sum + (chosen[row.key] ?? 0), 0);
            return (
              <section key={group.productId} className="ord-rcv-group" aria-label={label}>
                <header className="ord-rcv-group__head">
                  <div className="min-w-0">
                    <h3 className="ord-rcv-group__title">{label}</h3>
                    <p className="ord-rcv-group__meta">
                      {group.units} {group.units === 1 ? "disponible" : "disponibles"}
                      {groupChosen > 0 ? ` · ${groupChosen} elegidas` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ord-step__go shrink-0"
                    onClick={() =>
                      pick(Object.fromEntries(group.sizes.map((row) => [row.key, row.units])))
                    }
                  >
                    Todas
                  </button>
                </header>
                <div className="ord-rcv-group__sizes">
                  {group.sizes.map((row) => (
                    <QuantityStepper
                      key={row.key}
                      label={formatClothingSize(row.size)}
                      hint={`hay ${row.units}`}
                      max={row.units}
                      inputLabel={`Unidades de la talla ${formatClothingSize(row.size)}`}
                      value={chosen[row.key]}
                      onChange={(value) => pick({ [row.key]: value })}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {withNotes ? (
          <div className="ord-rcv__foot">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Nota del envío (opcional)
              <Input
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={300}
                placeholder="Taller, nombres, fecha prevista…"
              />
            </label>
          </div>
        ) : null}
      </div>
    </ClothingBottomSheet>
  );
}
