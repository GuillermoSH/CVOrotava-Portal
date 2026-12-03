"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { undoOrderReceiptAction } from "@/lib/actions/clothing/orders";
import { formatProductShort } from "@/lib/clothing/formatProduct";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { receiptUndoBlocker } from "@/lib/clothing/orderFlow";
import { appToast } from "@/lib/toast";
import type {
  ClothingInventoryLotWithDetails,
  ClothingOrderLineWithProduct,
  ClothingOrderReceipt,
} from "@/lib/types/db";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Las llegadas del pedido, de la más reciente a la primera: cuánto llegó, de qué, y la opción de
 * deshacer una mientras su stock siga sin tocar.
 */
export function OrderReceiptsPanel({
  orderId,
  receipts,
  lines,
  lots,
}: {
  orderId: string;
  receipts: ClothingOrderReceipt[];
  lines: ClothingOrderLineWithProduct[];
  lots: ClothingInventoryLotWithDetails[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [undoing, setUndoing] = useState<ClothingOrderReceipt | null>(null);
  const lineById = new Map(lines.map((line) => [line.id, line]));

  if (receipts.length === 0) {
    return (
      <p className="ord-empty">
        Aún no se ha registrado ninguna llegada. Cuando llegue algo del proveedor, usa «Registrar
        llegada» y esas prendas entrarán en stock al momento.
      </p>
    );
  }

  const blocker = undoing ? receiptUndoBlocker(undoing, lots) : null;
  const undoUnits = undoing ? undoing.lines.reduce((total, line) => total + line.quantity, 0) : 0;

  function runUndo() {
    if (!undoing) return;
    startTransition(async () => {
      const result = await undoOrderReceiptAction({ order_id: orderId, receipt_id: undoing.id });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Llegada deshecha");
      setUndoing(null);
      router.refresh();
    });
  }

  return (
    <>
      <ol className="ord-receipts">
        {receipts.map((receipt, index) => {
          const units = receipt.lines.reduce((total, line) => total + line.quantity, 0);
          const items = receipt.lines
            .map((item) => ({ item, line: lineById.get(item.line_id) }))
            .filter((entry): entry is { item: typeof entry.item; line: ClothingOrderLineWithProduct } =>
              Boolean(entry.line),
            )
            .sort(
              (a, b) =>
                formatProductShort(a.line.product).localeCompare(formatProductShort(b.line.product), "es") ||
                a.line.size.localeCompare(b.line.size),
            );
          const number = receipts.length - index;
          return (
            <li key={receipt.id} className="ord-receipt">
              <details>
                <summary className="ord-receipt__summary">
                  <span className="ord-receipt__num ropa-digit">{number}</span>
                  <span className="ord-receipt__main">
                    <span className="ord-receipt__title">
                      {receipt.is_backfill ? "Anotado antes del cambio" : `Llegada ${number}`}
                    </span>
                    <time className="ord-receipt__date" dateTime={receipt.received_at}>
                      {formatDateTime(receipt.received_at)}
                    </time>
                  </span>
                  <span className="ord-receipt__units">
                    <strong className="ropa-digit">{units}</strong> {units === 1 ? "ud" : "uds"}
                  </span>
                  <ChevronDown className="ord-receipt__chev size-4" aria-hidden />
                </summary>
                <div className="ord-receipt__body">
                  {receipt.notes ? <p className="ord-receipt__note">{receipt.notes}</p> : null}
                  <ul className="ord-receipt__items">
                    {items.map(({ item, line }) => (
                      <li key={item.line_id}>
                        <span>
                          {formatProductShort(line.product)} · {formatClothingSize(line.size)}
                        </span>
                        <span className="ropa-digit ropa-digit--sm">{item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="ord-receipt__undo"
                    onClick={() => setUndoing(receipt)}
                  >
                    Deshacer esta llegada
                  </button>
                </div>
              </details>
            </li>
          );
        })}
      </ol>

      <ConfirmDialog
        open={undoing !== null}
        onClose={() => {
          if (!pending) setUndoing(null);
        }}
        title={blocker ? "No se puede deshacer" : "Deshacer la llegada"}
        description={
          blocker ??
          (undoing?.is_backfill
            ? `Se quitarán del stock las ${undoUnits} unidades que se pasaron. Seguirán anotadas como recibidas.`
            : `Se quitarán del stock ${undoUnits} unidades y volverán a contar como pendientes de llegar.`)
        }
        confirmLabel={blocker ? "Entendido" : "Deshacer"}
        destructive={!blocker}
        pending={pending}
        onConfirm={() => {
          if (blocker) setUndoing(null);
          else runUndo();
        }}
      />
    </>
  );
}
