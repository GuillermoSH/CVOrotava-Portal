import { notFound } from "next/navigation";

import { OrderFlowBar } from "@/components/clothing/OrderFlowBar";
import { OrderForm } from "@/components/clothing/OrderForm";
import { OrderJourney } from "@/components/clothing/OrderJourney";
import { OrderLinesPanel } from "@/components/clothing/OrderLinesPanel";
import { OrderPlannedDeliveriesPanel } from "@/components/clothing/OrderPlannedDeliveriesPanel";
import { OrderDetailsPanel, OrderNextStepCard } from "@/components/clothing/OrderRail";
import { OrderReceiptSheet } from "@/components/clothing/OrderReceiptSheet";
import { OrderReceiptsPanel } from "@/components/clothing/OrderReceiptsPanel";
import { OrderStatusActions } from "@/components/clothing/OrderStatusActions";
import { OrderStatusBadge } from "@/components/clothing/OrderStatusBadge";
import { OrderStockPanel } from "@/components/clothing/OrderStockPanel";
import { OrderTabs, type OrderTab } from "@/components/clothing/OrderTabs";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { requireClothingReadAccess } from "@/lib/clothing/auth";
import { canReceive } from "@/lib/clothing/constants";
import { buildOrderNextStep } from "@/lib/clothing/orderNextStep";
import { getClothingDb } from "@/lib/clothing/repository/client";
import { listPlannedByOrder } from "@/lib/clothing/repository/plannedDeliveries";
import { listReceiptsByOrder } from "@/lib/clothing/repository/receipts";
import {
  enrichInventory,
  getOrderById,
  getProductsSnapshot,
  getRosterSnapshot,
} from "@/lib/clothing/snapshots";

async function ClothingOrderDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireClothingReadAccess();
  const { id } = await params;
  const db = await getClothingDb();
  const [order, allLots, products, players, planned, receipts] = await Promise.all([
    getOrderById(id),
    enrichInventory(),
    getProductsSnapshot(),
    getRosterSnapshot(),
    listPlannedByOrder(db, id),
    listReceiptsByOrder(db, id),
  ]);
  if (!order) notFound();

  const isDraft = order.status === "draft";
  const receivingClosed = order.receiving_closed_at !== null;
  const orderLots = allLots.filter((lot) => lot.source_order_id === order.id);
  const plannedPending = planned.filter((row) => row.delivered_at === null).length;
  const nextStep = buildOrderNextStep({
    orderId: order.id,
    status: order.status,
    lines: order.lines,
    receipts,
    lots: orderLots,
    plannedPending,
    receivingClosed,
  });
  const canRegister = canReceive(order.status) && !receivingClosed;

  const tabs: OrderTab[] = [
    {
      id: "lineas",
      label: "Líneas",
      count: order.lines.length,
      content: (
        <OrderLinesPanel
          orderId={order.id}
          lines={order.lines}
          unstocked={nextStep.flow.unstocked}
        />
      ),
    },
    {
      id: "llegadas",
      label: "Llegadas",
      count: receipts.length,
      content: (
        <OrderReceiptsPanel orderId={order.id} receipts={receipts} lines={order.lines} lots={orderLots} />
      ),
    },
    {
      id: "stock",
      label: "Stock",
      count: orderLots.reduce((total, lot) => total + lot.quantity, 0),
      content: <OrderStockPanel orderId={order.id} lots={orderLots} />,
    },
    {
      id: "entregas-previstas",
      label: "Entregas previstas",
      count: plannedPending,
      content: (
        <OrderPlannedDeliveriesPanel
          orderId={order.id}
          lines={order.lines}
          planned={planned}
          players={players}
          editable
        />
      ),
    },
  ];
  // Mientras se recibe, lo primero son las líneas; con todo recibido, el stock.
  const defaultTab = order.status === "received" && orderLots.length > 0 ? "stock" : "lineas";

  return (
    <DashboardPage
      title={order.reference}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            {order.supplier_name} · Temporada {order.season}
          </span>
          <OrderStatusBadge status={order.status} />
        </span>
      }
      className="ord-page"
    >
      <section className="ord-hero ord-panel" aria-label="Estado y acciones del pedido">
        <div className="ord-hero__top">
          <OrderJourney status={order.status} events={order.status_events} />
          <div className="ord-hero__actions">
            <OrderStatusActions
              orderId={order.id}
              reference={order.reference}
              status={order.status}
              primary={nextStep.primary}
              receivingClosed={receivingClosed}
              hasReceipts={receipts.length > 0}
              missingUnits={nextStep.flow.missing}
              unstockedUnits={nextStep.flow.unstocked}
            />
          </div>
        </div>
        {isDraft ? null : <OrderFlowBar orderId={order.id} flow={nextStep.flow} />}
      </section>

      <div className="ord-rail">
        <OrderNextStepCard nextStep={nextStep} />
        <OrderDetailsPanel
          status={order.status}
          updatedAt={order.updated_at}
          notes={order.notes}
          events={order.status_events}
          linesCount={order.lines.length}
          nextStep={nextStep}
          receipts={receipts}
          planned={planned}
        />
      </div>

      <div className="ord-main ord-panel">
        {isDraft ? (
          <div className="ord-main__body">
            <OrderForm products={products} order={order} players={players} planned={planned} />
          </div>
        ) : (
          <OrderTabs key={order.status} tabs={tabs} defaultTab={defaultTab} />
        )}
      </div>

      {canRegister ? <OrderReceiptSheet orderId={order.id} lines={order.lines} /> : null}
    </DashboardPage>
  );
}

export default function ClothingOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <RuntimePage kind="order-detail">
      <ClothingOrderDetailContent params={params} />
    </RuntimePage>
  );
}
