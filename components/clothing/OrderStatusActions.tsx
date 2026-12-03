"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/club/DropdownMenu";
import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { openOrderReceiptSheet } from "@/components/clothing/OrderReceiptSheet";
import {
  deleteOrderAction,
  setOrderReceivingClosedAction,
  stockOrderBackfillAction,
  updateOrderStatus,
} from "@/lib/actions/clothing/orders";
import { canReceive } from "@/lib/clothing/constants";
import type { OrderPrimaryAction } from "@/lib/clothing/orderNextStep";
import { appRoutes } from "@/lib/constants";
import { appToast } from "@/lib/toast";
import type { ClothingOrderStatus } from "@/lib/types/db";

type Dialog =
  | { kind: "close-receiving" }
  | { kind: "reopen-receiving" }
  | { kind: "backfill" }
  | { kind: "draft" }
  | { kind: "delete" }
  | null;

const HAS_RECEIPTS =
  "Este pedido ya tiene llegadas registradas. Deshazlas antes desde la pestaña «Llegadas».";

export function OrderStatusActions({
  orderId,
  reference,
  status,
  primary,
  receivingClosed,
  hasReceipts,
  missingUnits,
  unstockedUnits,
}: {
  orderId: string;
  /** Referencia del pedido: hay que escribirla para volver a borrador o eliminar. */
  reference: string;
  status: ClothingOrderStatus;
  primary: OrderPrimaryAction | null;
  receivingClosed: boolean;
  hasReceipts: boolean;
  missingUnits: number;
  unstockedUnits: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(null);

  const receiving = canReceive(status) && !receivingClosed;
  const canGoDraft = status === "ordered" || status === "partially_received";

  function run(task: () => Promise<{ ok: true } | { ok: false; error: string }>, message: string) {
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(message);
      setDialog(null);
      router.refresh();
    });
  }

  function runPrimary() {
    if (!primary) return;
    if (primary.kind === "send") {
      run(() => updateOrderStatus({ order_id: orderId, status: "ordered" }), "Pedido marcado como enviado");
    } else if (primary.kind === "receive") {
      openOrderReceiptSheet();
    } else if (primary.kind === "backfill") {
      setDialog({ kind: "backfill" });
    }
  }

  function runDelete() {
    startTransition(async () => {
      const result = await deleteOrderAction({ order_id: orderId });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Pedido eliminado");
      setDialog(null);
      router.push(appRoutes.clothing.orders);
      router.refresh();
    });
  }

  const closeDialog = () => {
    if (!pending) setDialog(null);
  };

  const primaryButton = primary ? (
    primary.kind === "link" ? (
      <Link href={primary.href} className="btn-primary hidden min-h-10 items-center px-5 md:inline-flex">
        {primary.label}
      </Link>
    ) : (
      <Button
        type="button"
        className="hidden min-h-10 px-5 md:inline-flex"
        disabled={pending}
        onClick={runPrimary}
      >
        {pending && primary.kind === "send" ? "Guardando…" : primary.label}
      </Button>
    )
  ) : null;

  const blockedDraft = dialog?.kind === "draft" && hasReceipts;
  const blockedDelete = dialog?.kind === "delete" && hasReceipts;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {primaryButton}

        <DropdownMenu>
          <DropdownMenuTrigger
            className="btn-secondary inline-flex min-h-11 items-center gap-1.5 md:min-h-10"
            aria-label="Más opciones del pedido"
            disabled={pending}
          >
            <MoreHorizontal className="size-4" aria-hidden />
            <span className="sr-only md:not-sr-only">Más opciones</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-64">
            {receiving && primary?.kind !== "receive" ? (
              <DropdownMenuItem onClick={openOrderReceiptSheet}>Registrar llegada</DropdownMenuItem>
            ) : null}
            {unstockedUnits > 0 ? (
              <DropdownMenuItem onClick={() => setDialog({ kind: "backfill" })}>
                Pasar al stock lo anotado ({unstockedUnits})
              </DropdownMenuItem>
            ) : null}
            {receiving && hasReceipts && missingUnits > 0 ? (
              <DropdownMenuItem onClick={() => setDialog({ kind: "close-receiving" })}>
                Dar por recibido (no llegará más)
              </DropdownMenuItem>
            ) : null}
            {receivingClosed ? (
              <DropdownMenuItem onClick={() => setDialog({ kind: "reopen-receiving" })}>
                Reabrir la recepción
              </DropdownMenuItem>
            ) : null}
            {canGoDraft ? (
              <DropdownMenuItem onClick={() => setDialog({ kind: "draft" })}>
                Volver a borrador
              </DropdownMenuItem>
            ) : null}
            {status !== "draft" ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem variant="destructive" onClick={() => setDialog({ kind: "delete" })}>
              Eliminar pedido
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {primary ? (
        <div className="md:hidden">
          <ClothingStickyActionBar
            actions={[
              primary.kind === "link"
                ? { type: "link", label: primary.label, href: primary.href }
                : { type: "button", label: primary.label, pending, onClick: runPrimary },
            ]}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={dialog?.kind === "backfill"}
        onClose={closeDialog}
        title="Pasar al stock lo anotado"
        description={`Se crearán ${unstockedUnits} unidades nuevas en stock, pendientes de ubicar. Si estas prendas ya están cargadas a mano en el almacén, no lo hagas: se duplicarían. Las que pasan por serigrafía quedarán «sin personalizar». Se puede deshacer desde «Llegadas».`}
        confirmLabel="Pasar al stock"
        pending={pending}
        onConfirm={() =>
          run(() => stockOrderBackfillAction({ order_id: orderId }), `${unstockedUnits} unidades pasadas al stock`)
        }
      />

      <ConfirmDialog
        open={dialog?.kind === "close-receiving"}
        onClose={closeDialog}
        title="Dar por recibido"
        description={`Faltan ${missingUnits} uds. El pedido pasará a «Recibido» y no se registrarán más llegadas, salvo que reabras la recepción. Lo que ya está en stock no cambia.`}
        confirmLabel="Dar por recibido"
        pending={pending}
        onConfirm={() =>
          run(
            () => setOrderReceivingClosedAction({ order_id: orderId, closed: true }),
            "Pedido dado por recibido",
          )
        }
      />

      <ConfirmDialog
        open={dialog?.kind === "reopen-receiving"}
        onClose={closeDialog}
        title="Reabrir la recepción"
        description="El pedido vuelve a esperar lo que falta y podrás registrar más llegadas."
        confirmLabel="Reabrir"
        pending={pending}
        onConfirm={() =>
          run(
            () => setOrderReceivingClosedAction({ order_id: orderId, closed: false }),
            "Recepción reabierta",
          )
        }
      />

      <ConfirmDialog
        open={dialog?.kind === "draft"}
        onClose={closeDialog}
        title={blockedDraft ? "No se puede volver a borrador" : "Volver a borrador"}
        description={
          blockedDraft
            ? HAS_RECEIPTS
            : "El pedido dejará de estar enviado y podrás editar su contenido. Lo anotado como recibido se pondrá a cero."
        }
        confirmLabel={blockedDraft ? "Entendido" : "Volver a borrador"}
        destructive={!blockedDraft}
        requireText={blockedDraft ? undefined : reference}
        pending={pending}
        onConfirm={() => {
          if (blockedDraft) setDialog(null);
          else run(() => updateOrderStatus({ order_id: orderId, status: "draft" }), "Pedido vuelto a borrador");
        }}
      />

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onClose={closeDialog}
        title={blockedDelete ? "No se puede eliminar" : "Eliminar pedido"}
        description={
          blockedDelete
            ? HAS_RECEIPTS
            : "Se borrará el pedido con sus líneas y entregas previstas. Esta acción no se puede deshacer."
        }
        confirmLabel={blockedDelete ? "Entendido" : "Eliminar"}
        destructive={!blockedDelete}
        requireText={blockedDelete ? undefined : reference}
        pending={pending}
        onConfirm={() => {
          if (blockedDelete) setDialog(null);
          else runDelete();
        }}
      />
    </>
  );
}
