"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { stockOrderBackfillAction } from "@/lib/actions/clothing/orders";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import {
  summarizeOrderReceiving,
  type LineReceivingState,
  type ReceivingProductGroup,
} from "@/lib/clothing/orderReceiving";
import { appToast } from "@/lib/toast";
import type { ClothingOrderLineWithProduct } from "@/lib/types/db";
import { cn } from "@/lib/utils";

type Filter = "all" | "short" | "done";

function stateLabel(state: LineReceivingState, missing: number, excess: number): string {
  if (state === "complete") return "Completa";
  if (state === "excess") return `Llegaron ${excess} de más`;
  if (state === "short") return `Faltan ${missing}`;
  return "Sin recibir";
}

function chipStateClass(state: LineReceivingState): string {
  if (state === "complete") return "ropa-verify-chip--complete";
  if (state === "excess") return "ropa-verify-chip--excess";
  if (state === "short") return "ropa-verify-chip--short";
  return "ropa-verify-chip--empty";
}

function groupMeta(group: ReceivingProductGroup): string {
  if (group.missingUnits > 0) {
    return `${group.receivedUnits} de ${group.orderedUnits} · faltan ${group.missingUnits}`;
  }
  if (group.excessUnits > 0) {
    return `${group.receivedUnits} de ${group.orderedUnits} · ${group.excessUnits} de más`;
  }
  return `${group.receivedUnits} de ${group.orderedUnits}`;
}

/**
 * Lo pedido y lo llegado, por prenda y talla (solo lectura). Lo que llega se anota con
 * «Registrar llegada», que mete las unidades en stock al momento.
 */
export function OrderLinesPanel({
  orderId,
  lines,
  unstocked = 0,
}: {
  orderId: string;
  lines: ClothingOrderLineWithProduct[];
  /** Unidades anotadas con el sistema anterior que aún no están en stock. */
  unstocked?: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<Filter>("all");
  const [confirmBackfill, setConfirmBackfill] = useState(false);
  const summary = summarizeOrderReceiving(lines);

  const counts = useMemo(
    () => ({
      all: summary.groups.length,
      short: summary.groups.filter((g) => g.missingUnits > 0).length,
      done: summary.groups.filter((g) => g.missingUnits === 0).length,
    }),
    [summary.groups],
  );
  const groups = summary.groups.filter((g) =>
    filter === "all" ? true : filter === "short" ? g.missingUnits > 0 : g.missingUnits === 0,
  );

  function runBackfill() {
    startTransition(async () => {
      const result = await stockOrderBackfillAction({ order_id: orderId });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(`${unstocked} unidades pasadas al stock`);
      setConfirmBackfill(false);
      router.refresh();
    });
  }

  if (lines.length === 0) {
    return <p className="ord-empty">Este pedido no tiene líneas.</p>;
  }

  const showFilters = summary.groups.length > 4;

  return (
    <div className="ord-lines">
      {unstocked > 0 ? (
        <div className="ord-callout" role="status">
          <div className="min-w-0">
            <p className="ord-callout__title">
              {unstocked} {unstocked === 1 ? "unidad anotada" : "unidades anotadas"} sin pasar al stock
            </p>
            <p className="ord-callout__body">
              Se anotaron como recibidas antes de que existieran las llegadas. Si ya las cargaste a
              mano en el almacén, déjalas así. Si no, pásalas al stock para poder enviarlas a
              serigrafía, ubicarlas y entregarlas.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary inline-flex min-h-11 shrink-0 items-center md:min-h-9"
            disabled={pending}
            onClick={() => setConfirmBackfill(true)}
          >
            Pasar al stock
          </button>
        </div>
      ) : null}

      {showFilters ? (
        <div className="ord-chips" role="group" aria-label="Filtrar prendas">
          {(
            [
              ["all", "Todas"],
              ["short", "Con faltantes"],
              ["done", "Completas"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="ord-chip"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label} <span className="ord-chip__count">{counts[key]}</span>
            </button>
          ))}
        </div>
      ) : null}

      {groups.length === 0 ? (
        <p className="ord-empty">
          {filter === "short" ? "No falta nada por llegar." : "Ninguna prenda completa todavía."}
        </p>
      ) : (
        <ul className="ord-rows">
          {groups.map((group) => (
            <li key={group.productId} className="ord-row">
              <div className="ord-row__name">
                <h3>{group.productLabel}</h3>
                <p className={cn(group.missingUnits === 0 && "text-success")}>{groupMeta(group)}</p>
              </div>
              <ul className="ord-row__sizes" aria-label={`Tallas de ${group.productLabel}`}>
                {group.lines.map(({ line, state, missing: lineMissing, excess }) => {
                  const sizeLabel = formatClothingSize(line.size);
                  return (
                    <li
                      key={line.id}
                      className={cn("ropa-verify-chip", chipStateClass(state))}
                      title={`${sizeLabel}: ${stateLabel(state, lineMissing, excess)}`}
                    >
                      <span className="ropa-verify-chip__size">{sizeLabel}</span>
                      <span className="ropa-digit ropa-digit--sm">{line.quantity_received}</span>
                      <span className="ropa-verify-chip__denom">/{line.quantity_ordered}</span>
                      <span className="sr-only">{stateLabel(state, lineMissing, excess)}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="ord-row__action">
                {group.missingUnits === 0 ? (
                  <span className="ord-row__done">
                    <Check className="size-3.5" aria-hidden />
                    Completa
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirmBackfill}
        onClose={() => {
          if (!pending) setConfirmBackfill(false);
        }}
        title="Pasar al stock lo anotado"
        description={`Se crearán ${unstocked} unidades nuevas en stock, pendientes de ubicar. Si estas prendas ya están cargadas a mano en el almacén, no lo hagas: se duplicarían. Las que pasan por serigrafía quedarán «sin personalizar». Se puede deshacer desde «Llegadas».`}
        confirmLabel="Pasar al stock"
        pending={pending}
        onConfirm={runBackfill}
      />
    </div>
  );
}
