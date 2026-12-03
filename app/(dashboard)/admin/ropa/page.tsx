import Link from "next/link";

import { ClothingOrderCard } from "@/components/clothing/ClothingOrderCard";
import { FlowPipeline, type FlowStage } from "@/components/clothing/FlowPipeline";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { requireClothingReadAccess } from "@/lib/clothing/auth";
import { OPEN_ORDER_STATUSES } from "@/lib/clothing/constants";
import { unstockedByLine } from "@/lib/clothing/orderFlow";
import { getClothingDb } from "@/lib/clothing/repository/client";
import { listAllReceipts } from "@/lib/clothing/repository/receipts";
import { enrichInventory, enrichOrders } from "@/lib/clothing/snapshots";
import { isLotInClub } from "@/lib/clothing/stockSources";
import { appRoutes } from "@/lib/constants";
import { reveal } from "@/lib/ui/reveal";

const units = (list: { quantity: number }[]) => list.reduce((sum, item) => sum + item.quantity, 0);

/**
 * Inicio de ropa: el mapa del circuito con todos los pedidos juntos (dónde está cada unidad y qué
 * toca hacer en cada punto) y, debajo, los pedidos en curso.
 */
async function ClothingHubContent() {
  await requireClothingReadAccess();
  const db = await getClothingDb();
  const [orders, lots, receipts] = await Promise.all([enrichOrders(), enrichInventory(), listAllReceipts(db)]);

  const open = orders.filter((order) => OPEN_ORDER_STATUSES.includes(order.status));
  const sent = orders.filter((order) => order.status !== "draft");

  const missing = open
    .filter((order) => order.status !== "draft" && order.receiving_closed_at === null)
    .flatMap((order) => order.lines)
    .reduce((sum, line) => sum + Math.max(0, line.quantity_ordered - line.quantity_received), 0);
  const unstocked = sent.reduce((sum, order) => {
    const own = receipts.filter((receipt) => receipt.order_id === order.id);
    return sum + [...unstockedByLine(order.lines, own).values()].reduce((a, b) => a + b, 0);
  }, 0);

  const inClub = lots.filter(isLotInClub);
  const blank = units(inClub.filter((lot) => lot.stage === "blank"));
  const atSerigraphy = units(lots.filter((lot) => lot.stage === "at_serigraphy"));
  const readyToStore = units(inClub.filter((lot) => lot.stage === "ready" && lot.status === "pending_storage"));
  const inBoxes = units(inClub.filter((lot) => lot.stage === "ready" && lot.status === "stored"));

  const stages: FlowStage[] = [
    {
      key: "missing",
      label: "Por llegar",
      hint: "En el proveedor",
      value: missing,
      tone: "ord-flow--missing",
      action: { label: "Ver pedidos", href: appRoutes.clothing.orders },
    },
    ...(unstocked > 0
      ? [
          {
            key: "unstocked",
            label: "Anotadas sin stock",
            hint: "Del sistema anterior",
            value: unstocked,
            tone: "ord-flow--unstocked",
            action: { label: "Revisar", href: appRoutes.clothing.orders },
          },
        ]
      : []),
    {
      key: "blank",
      label: "Sin personalizar",
      hint: "En el club",
      value: blank,
      tone: "ord-flow--blank",
      action: { label: "Enviar a serigrafía", href: appRoutes.clothing.serigraphy },
    },
    {
      key: "seri",
      label: "En serigrafía",
      hint: "Fuera del club",
      value: atSerigraphy,
      tone: "ord-flow--seri",
      action: { label: "Ver envíos", href: appRoutes.clothing.serigraphy },
    },
    {
      key: "store",
      label: "Por ubicar",
      hint: "Listas, sin caja",
      value: readyToStore,
      tone: "ord-flow--blank",
      action: { label: "Ubicar", href: `${appRoutes.clothing.warehouse}?status=pending_storage` },
    },
    {
      key: "boxes",
      label: "En cajas",
      hint: "Listas para entregar",
      value: inBoxes,
      tone: "ord-flow--ready",
      action: { label: "Entregar", href: appRoutes.clothing.deliveries },
    },
  ];

  const inProgress = [...open].sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <div className="ropa-hub">
      <section className="ropa-circuit ord-panel reveal" style={reveal(0)} aria-labelledby="ropa-circuit-title">
        <header className="ropa-circuit__head">
          <div className="min-w-0">
            <h2 id="ropa-circuit-title" className="ropa-circuit__title">
              Circuito de la ropa
            </h2>
            <p className="ropa-circuit__hint">
              Dónde está cada prenda, de todos los pedidos: del proveedor a la caja, y de la caja al
              jugador.
            </p>
          </div>
          <Link
            href={appRoutes.clothing.newOrder}
            className="btn-primary hidden min-h-10 items-center px-5 md:inline-flex"
          >
            Nuevo pedido
          </Link>
        </header>
        <FlowPipeline stages={stages} ariaLabel="Circuito de la ropa" />
      </section>

      <section className="ropa-hub__orders reveal" style={reveal(1)} aria-labelledby="ropa-hub-orders">
        <div className="ropa-hub__orders-head">
          <h2 id="ropa-hub-orders" className="ropa-section-label">
            Pedidos en curso
          </h2>
          <Link href={appRoutes.clothing.orders} className="ord-step__go">
            Todos los pedidos
          </Link>
        </div>
        {inProgress.length === 0 ? (
          <p className="ord-empty">
            No hay pedidos en curso.{" "}
            <Link href={appRoutes.clothing.newOrder} className="font-semibold text-brand">
              Crear un pedido
            </Link>
          </p>
        ) : (
          <div className="ropa-hub__order-grid">
            {inProgress.map((order) => (
              <ClothingOrderCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function ClothingHubPage() {
  return (
    <RuntimePage kind="hub">
      <ClothingHubContent />
    </RuntimePage>
  );
}
