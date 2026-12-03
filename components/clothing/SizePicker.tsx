"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

import {
  ClothingBottomSheet,
  ClothingSheetOption,
} from "@/components/clothing/ClothingBottomSheet";
import { Select } from "@/components/club/Select";
import { Label } from "@/components/club/Label";
import {
  CLOTHING_SIZE_GROUPS,
  CLOTHING_SIZE_LABELS,
} from "@/lib/clothing/constants";
import type { ClothingSize } from "@/lib/types/db";
import { cn } from "@/lib/utils";

export function SizePicker({
  value,
  onChange,
  id = "size",
  sizes,
  clearable = false,
  disabled = false,
  label = "Talla",
  labelClassName,
}: {
  value: ClothingSize | "";
  onChange: (size: ClothingSize | "") => void;
  id?: string;
  sizes?: ClothingSize[];
  clearable?: boolean;
  disabled?: boolean;
  /** Etiqueta sobre el selector (por defecto «Talla»). */
  label?: string;
  /** Clases de la fila de la etiqueta (p. ej. `sm:sr-only` en una tabla con cabecera común). */
  labelClassName?: string;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const labelText = value ? CLOTHING_SIZE_LABELS[value] : "Selecciona talla…";

  const groups = useMemo(() => {
    if (!sizes) return CLOTHING_SIZE_GROUPS;
    const allowed = new Set(sizes);
    return CLOTHING_SIZE_GROUPS.map((group) => ({
      ...group,
      sizes: group.sizes.filter((size) => allowed.has(size)),
    })).filter((group) => group.sizes.length > 0);
  }, [sizes]);

  const selectOptions = useMemo(
    () =>
      groups.map((group) => ({
        label: group.label,
        options: group.sizes.map((size) => ({
          value: size,
          label: CLOTHING_SIZE_LABELS[size],
        })),
      })),
    [groups],
  );

  function select(size: ClothingSize) {
    onChange(size);
    setSheetOpen(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className={cn("flex items-center justify-between gap-3", labelClassName)}>
        <Label id={`${id}-label`}>{label}</Label>
        {clearable && value && !disabled ? (
          <button
            type="button"
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            onClick={() => onChange("")}
          >
            Quitar
          </button>
        ) : null}
      </div>

      <button
        type="button"
        aria-labelledby={`${id}-label`}
        onClick={() => !disabled && groups.length > 0 && setSheetOpen(true)}
        disabled={disabled || groups.length === 0}
        className={cn(
          "form-input flex min-h-11 items-center justify-between gap-2 text-left md:hidden",
          !value && "text-muted-foreground",
          (disabled || groups.length === 0) && "cursor-not-allowed opacity-50",
        )}
      >
        <span className="truncate">
          {groups.length === 0 ? "Sin tallas en stock" : labelText}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      <div className="hidden md:block">
        <Select
          id={id}
          aria-label={label}
          value={value}
          onChange={(next) => onChange(next as ClothingSize)}
          options={selectOptions}
          placeholder={groups.length === 0 ? "Sin tallas en stock" : "Selecciona talla…"}
          disabled={disabled || groups.length === 0}
        />
      </div>

      <ClothingBottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Seleccionar talla"
        secondaryAction={{
          label: "Cerrar",
          onClick: () => setSheetOpen(false),
        }}
      >
        <div className="flex max-h-[55dvh] flex-col gap-4 overflow-y-auto">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay tallas con stock para esta prenda.</p>
          ) : (
            groups.map((group) => (
              <div key={group.id}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {group.sizes.map((size) => (
                    <ClothingSheetOption
                      key={size}
                      selected={value === size}
                      onSelect={() => select(size)}
                      className="min-h-11 justify-center px-2 py-2 text-center"
                    >
                      <span className="font-medium tabular-nums">{CLOTHING_SIZE_LABELS[size]}</span>
                    </ClothingSheetOption>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </ClothingBottomSheet>
    </div>
  );
}
