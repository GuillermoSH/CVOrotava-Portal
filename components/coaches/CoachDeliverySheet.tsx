"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { DeliveryAddItemSheet } from "@/components/clothing/DeliveryAddItemSheet";
import { Button } from "@/components/club/Button";
import { FormTextarea } from "@/components/club/forms";
import { deliverInventoryAction } from "@/lib/actions/clothing/inventory";
import { formatJerseyNumber } from "@/lib/clothing/formatJersey";
import { formatProductName } from "@/lib/clothing/formatProduct";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { buildStockPools, stockPoolKey, type StockPool } from "@/lib/clothing/stockSources";
import { appToast } from "@/lib/toast";
import type {
  ClothingInventoryLotWithDetails,
  ClothingStorageLocationNode,
} from "@/lib/types/db";

type Line = { pool: StockPool; quantity: number };

const keyOf = (pool: StockPool) =>
  stockPoolKey(pool.productId, pool.size, pool.storageLocationId, pool.jerseyNumber);

/** Entrega de ropa del almacén a un entrenador, desde su ficha. */
export function CoachDeliveryButton({
  coachId,
  coachName,
  lots,
  storageTree,
}: {
  coachId: string;
  coachName: string;
  lots: ClothingInventoryLotWithDetails[];
  storageTree: ClothingStorageLocationNode[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState("");
  const pools = useMemo(() => buildStockPools(lots, storageTree), [lots, storageTree]);

  const remaining = (pool: StockPool) =>
    pool.quantity - (lines.find((line) => keyOf(line.pool) === keyOf(pool))?.quantity ?? 0);

  function close() {
    setOpen(false);
    setPickOpen(false);
    setLines([]);
    setNotes("");
  }

  function add(pool: StockPool) {
    if (remaining(pool) <= 0) {
      appToast.error("Ya no queda de esa prenda");
      return;
    }
    setLines((prev) =>
      prev.some((line) => keyOf(line.pool) === keyOf(pool))
        ? prev.map((line) =>
            keyOf(line.pool) === keyOf(pool) ? { ...line, quantity: line.quantity + 1 } : line,
          )
        : [...prev, { pool, quantity: 1 }],
    );
  }

  function submit() {
    startTransition(async () => {
      const result = await deliverInventoryAction({
        coach_id: coachId,
        notes: notes.trim() || undefined,
        lines: lines.map(({ pool, quantity }) => ({
          product_id: pool.productId,
          size: pool.size,
          storage_location_id: pool.storageLocationId,
          quantity,
          jersey_number: pool.jerseyNumber,
        })),
      });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Entrega registrada");
      close();
      router.refresh();
    });
  }

  return (
    <>
      <Button className="min-h-11 md:min-h-10" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        Entregar ropa
      </Button>

      <ClothingBottomSheet
        open={open && !pickOpen}
        onClose={close}
        title="Entregar ropa"
        description={`${coachName} · sale del stock al registrar.`}
        primaryAction={{
          label: pending ? "Guardando…" : "Registrar entrega",
          pending,
          disabled: lines.length === 0,
          onClick: submit,
        }}
        secondaryAction={{ label: "Cancelar", onClick: close }}
      >
        <div className="flex flex-col gap-3">
          {lines.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {lines.map(({ pool, quantity }) => (
                <li
                  key={keyOf(pool)}
                  className="flex items-center gap-3 rounded-xl border border-[var(--club-border)] px-4 py-2"
                >
                  <p className="min-w-0 flex-1 text-sm text-foreground">
                    {formatProductName(pool.lots[0]!.product)} · {formatClothingSize(pool.size)}
                    {pool.jerseyNumber != null
                      ? ` · ${formatJerseyNumber(pool.jerseyNumber)}`
                      : ""}{" "}
                    <span className="text-muted-foreground">
                      ({quantity} {quantity === 1 ? "ud." : "uds."})
                    </span>
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11 text-muted-foreground"
                    aria-label="Quitar prenda"
                    onClick={() =>
                      setLines((prev) => prev.filter((line) => keyOf(line.pool) !== keyOf(pool)))
                    }
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          <Button variant="secondary" className="min-h-11 w-full" onClick={() => setPickOpen(true)}>
            <Plus className="size-4" aria-hidden />
            Añadir prenda del almacén
          </Button>
          <FormTextarea
            label="Notas (opcional)"
            name="coach-delivery-notes"
            id="coach-delivery-notes"
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </ClothingBottomSheet>

      <DeliveryAddItemSheet
        open={pickOpen}
        onClose={() => setPickOpen(false)}
        pools={pools}
        remainingOnPool={remaining}
        onPick={add}
      />
    </>
  );
}
