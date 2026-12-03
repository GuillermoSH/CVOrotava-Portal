"use client";

import { Shirt } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/club/Table";
import { TableRowInteractive } from "@/components/club/TableRowInteractive";
import { ClothingFilterChips } from "@/components/clothing/ClothingFilterChips";
import {
  ClothingOrderCard,
  formatOrderDate,
  OrderArrivalMeter,
} from "@/components/clothing/ClothingOrderCard";
import { OrderStatusBadge } from "@/components/clothing/OrderStatusBadge";
import { OPEN_ORDER_STATUSES } from "@/lib/clothing/constants";
import { appRoutes } from "@/lib/constants";
import type { ClothingOrderWithLines } from "@/lib/types/db";

export type OrderListFilter = "open" | "received" | "all";

export function matchesOrderFilter(order: ClothingOrderWithLines, filter: OrderListFilter) {
  if (filter === "all") return true;
  if (filter === "open") return OPEN_ORDER_STATUSES.includes(order.status);
  return order.status === "received";
}

function OrdersEmptyState({
  filter,
  searching,
  onReset,
}: {
  filter: OrderListFilter;
  searching: boolean;
  onReset: () => void;
}) {
  const filtered = filter !== "open" || searching;
  return (
    <div className="ropa-empty">
      <Shirt className="ropa-empty__icon" aria-hidden />
      <p className="ropa-empty__title">
        {searching
          ? "Ningún pedido coincide"
          : filter === "received"
            ? "Aún no hay pedidos recibidos"
            : "No hay pedidos abiertos"}
      </p>
      <p className="ropa-empty__body">
        {searching
          ? "Prueba otra referencia, proveedor o prenda."
          : filtered
            ? "Prueba con otro filtro."
            : "Crea un pedido a proveedor; cada llegada entrará en stock en cuanto la registres."}
      </p>
      <div className="clothing-toolbar mt-5 hidden md:flex md:justify-center">
        {filtered ? (
          <button type="button" onClick={onReset} className="btn-secondary">
            Ver abiertos
          </button>
        ) : (
          <Link href={appRoutes.clothing.newOrder} className="btn-primary">
            Nuevo pedido
          </Link>
        )}
      </div>
    </div>
  );
}

/** Pedidos: tarjetas en móvil y tabla en escritorio, con cuánto ha llegado de cada uno. */
export function OrderListView({
  orders,
  filter,
  onFilterChange,
  counts,
  query = "",
}: {
  orders: ClothingOrderWithLines[];
  filter: OrderListFilter;
  onFilterChange: (value: OrderListFilter) => void;
  counts: Record<OrderListFilter, number>;
  query?: string;
}) {
  const router = useRouter();
  const searching = query.trim().length > 0;
  const filtered = orders.filter((order) => matchesOrderFilter(order, filter));

  return (
    <div className="flex flex-col gap-3">
      <ClothingFilterChips
        options={[
          { value: "open", label: "Abiertos", count: counts.open },
          { value: "received", label: "Recibidos", count: counts.received },
          { value: "all", label: "Todos", count: counts.all },
        ]}
        value={filter}
        onChange={onFilterChange}
        ariaLabel="Filtrar pedidos"
      />

      {filtered.length === 0 ? (
        <OrdersEmptyState filter={filter} searching={searching} onReset={() => onFilterChange("open")} />
      ) : (
        <>
          <div className="reveal-children flex flex-col gap-2.5 md:hidden">
            {filtered.map((order) => (
              <ClothingOrderCard key={order.id} order={order} />
            ))}
          </div>

          <div className="hidden md:block">
            <div className="glass-panel overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Referencia</TableHead>
                    <TableHead>Proveedor</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="w-[30%]">Llegada</TableHead>
                    <TableHead>Prendas</TableHead>
                    <TableHead>Actualizado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="reveal-children">
                  {filtered.map((order) => {
                    const products = new Set(order.lines.map((line) => line.product_id)).size;
                    return (
                      <TableRowInteractive
                        key={order.id}
                        onActivate={() => router.push(appRoutes.clothing.orderDetail(order.id))}
                      >
                        <TableCell className="club-table__primary text-brand">{order.reference}</TableCell>
                        <TableCell>{order.supplier_name}</TableCell>
                        <TableCell>
                          <OrderStatusBadge status={order.status} />
                        </TableCell>
                        <TableCell>
                          <OrderArrivalMeter order={order} />
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {products} {products === 1 ? "prenda" : "prendas"} · {order.lines.length}{" "}
                          {order.lines.length === 1 ? "talla" : "tallas"}
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {formatOrderDate(order.updated_at)}
                        </TableCell>
                      </TableRowInteractive>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
