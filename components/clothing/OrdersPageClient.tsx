"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Input } from "@/components/club/Input";
import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import {
  matchesOrderFilter,
  OrderListView,
  type OrderListFilter,
} from "@/components/clothing/OrderListView";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { orderMatchesQuery } from "@/lib/clothing/formatOrderLines";
import { appRoutes } from "@/lib/constants";
import type { ClothingOrderWithLines } from "@/lib/types/db";

export function OrdersPageClient({
  orders,
  initialQuery = "",
}: {
  orders: ClothingOrderWithLines[];
  initialQuery?: string;
}) {
  const [filter, setFilter] = useState<OrderListFilter>("open");
  const [query, setQuery] = useState(initialQuery);

  const searchedOrders = useMemo(
    () => orders.filter((order) => orderMatchesQuery(order, query)),
    [orders, query],
  );
  const counts = useMemo<Record<OrderListFilter, number>>(
    () => ({
      open: searchedOrders.filter((order) => matchesOrderFilter(order, "open")).length,
      received: searchedOrders.filter((order) => matchesOrderFilter(order, "received")).length,
      all: searchedOrders.length,
    }),
    [searchedOrders],
  );

  return (
    <DashboardPage
      actions={
        <div className="clothing-toolbar hidden md:flex">
          <Link href={appRoutes.clothing.newOrder} className="btn-primary">
            Nuevo pedido
          </Link>
        </div>
      }
    >
      <div className="ropa-search mb-3">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar referencia, proveedor o prenda"
          aria-label="Buscar pedidos"
          className="min-h-11 border-0 bg-transparent shadow-none focus-visible:ring-0"
        />
      </div>

      <OrderListView
        orders={searchedOrders}
        filter={filter}
        onFilterChange={setFilter}
        counts={counts}
        query={query}
      />

      <ClothingStickyActionBar
        actions={[{ type: "link", label: "Nuevo pedido", href: appRoutes.clothing.newOrder }]}
      />
    </DashboardPage>
  );
}
