import Link from "next/link";

import { OrderStatusBadge } from "@/components/clothing/OrderStatusBadge";
import { formatOrderLineSummary } from "@/lib/clothing/formatOrderLines";
import { appRoutes } from "@/lib/constants";
import type { ClothingOrderWithLines } from "@/lib/types/db";
import { cn } from "@/lib/utils";

export function formatOrderDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function orderUnits(order: ClothingOrderWithLines) {
  let ordered = 0;
  let received = 0;
  for (const line of order.lines) {
    ordered += line.quantity_ordered;
    received += line.quantity_received;
  }
  return { ordered, received };
}

/** Cuánto ha llegado del pedido: cifra y barra fina. En borrador, solo las unidades pedidas. */
export function OrderArrivalMeter({ order }: { order: ClothingOrderWithLines }) {
  const { ordered, received } = orderUnits(order);
  if (order.status === "draft") {
    return <span className="ord-arrival__text">{ordered} uds pedidas</span>;
  }
  const pct = ordered > 0 ? Math.min(100, Math.round((received / ordered) * 100)) : 0;
  const complete = received >= ordered;
  return (
    <span className="ord-arrival">
      <span className="ord-arrival__text">
        <strong className="ropa-digit ropa-digit--sm">{received}</strong>/{ordered} han llegado
      </span>
      <span
        className={cn("ord-meter ord-meter--thin", complete && "ord-meter--complete")}
        role="img"
        aria-label={`${received} de ${ordered} unidades han llegado`}
      >
        <span style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

export function ClothingOrderCard({ order }: { order: ClothingOrderWithLines }) {
  return (
    <Link href={appRoutes.clothing.orderDetail(order.id)} className="ropa-order-row">
      <div className="ropa-order-row__top">
        <p className="ropa-order-row__ref">{order.reference}</p>
        <OrderStatusBadge status={order.status} />
      </div>
      <p className="ropa-order-row__supplier">{order.supplier_name}</p>
      <OrderArrivalMeter order={order} />
      {order.lines.length > 0 ? (
        <p className="ropa-order-row__lines">
          {order.lines
            .slice(0, 3)
            .map((line) => formatOrderLineSummary(line))
            .join(" · ")}
          {order.lines.length > 3 ? ` · +${order.lines.length - 3}` : ""}
        </p>
      ) : null}
      <time className="ropa-order-row__date" dateTime={order.updated_at}>
        {formatOrderDate(order.updated_at)}
      </time>
    </Link>
  );
}
