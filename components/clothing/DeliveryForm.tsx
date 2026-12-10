"use client";

import Link from "next/link";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/club/Button";
import { FormTextarea } from "@/components/club/forms";
import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { DeliveryAddItemSheet } from "@/components/clothing/DeliveryAddItemSheet";
import { PlayerPicker } from "@/components/clothing/PlayerPicker";
import { ProductColorBadge } from "@/components/clothing/ProductColorBadge";
import { deliverInventoryAction } from "@/lib/actions/clothing/inventory";
import { matchPlannedToStock } from "@/lib/clothing/plannedDeliveries";
import { isSockSize } from "@/lib/clothing/constants";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { formatJerseyNumber } from "@/lib/clothing/formatJersey";
import { formatProductName, formatProductShort } from "@/lib/clothing/formatProduct";
import type { DeliveryCoach } from "@/lib/coaches/delivery";
import {
  buildStockPools,
  formatPoolSource,
  stockPoolKey,
  type StockPool,
} from "@/lib/clothing/stockSources";
import { formatSeasonShort } from "@/lib/season";
import { appRoutes } from "@/lib/constants";
import type {
  ClothingInventoryLotWithDetails,
  ClothingPlannedDelivery,
  ClothingPossessionItem,
  ClothingProduct,
  ClothingSize,
  ClothingStorageLocationNode,
  PlayerWithTeam,
} from "@/lib/types/db";
import { appToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type DeliveryLine = {
  sourceKey: string;
  productId: string;
  size: ClothingSize;
  storageLocationId: string | null;
  jerseyNumber: number | null;
  quantity: number;
};

export function DeliveryForm({
  lots,
  products,
  storageTree,
  players,
  coaches,
  possession,
  planned = [],
}: {
  /** Entregas previstas pendientes de todos los jugadores. */
  planned?: ClothingPlannedDelivery[];
  lots: ClothingInventoryLotWithDetails[];
  products: ClothingProduct[];
  storageTree: ClothingStorageLocationNode[];
  players: PlayerWithTeam[];
  coaches: DeliveryCoach[];
  possession: ClothingPossessionItem[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  /** Ficha elegida: de jugador o de entrenador. */
  const [playerId, setPlayerId] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DeliveryLine[]>([]);
  const [addOpen, setAddOpen] = useState(false);

  const pools = useMemo(() => buildStockPools(lots, storageTree), [lots, storageTree]);
  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const recipients = useMemo(
    () => [
      ...players,
      ...coaches.map((coach) => ({ ...coach, team: { name: "Entrenadores" } })),
    ],
    [players, coaches],
  );
  const player = useMemo(
    () => recipients.find((item) => item.id === playerId) ?? null,
    [recipients, playerId],
  );
  const isCoach = coaches.some((coach) => coach.id === playerId);
  const allPossession = useMemo(
    () => possession.filter((item) => item.player_id === playerId),
    [possession, playerId],
  );
  const playerPossession = allPossession.slice(0, 8);
  const possessionCount = allPossession.reduce((sum, item) => sum + item.quantity, 0);

  // Lo previsto para el jugador elegido y dónde está en stock cada prenda.
  const plannedMatches = useMemo(
    () =>
      matchPlannedToStock(
        planned.filter((item) => item.player_id === playerId),
        pools,
      ),
    [planned, playerId, pools],
  );
  const plannedInStock = plannedMatches.filter((match) => match.pool !== null);

  const remainingOnPool = useCallback(
    (pool: StockPool) => {
      const key = stockPoolKey(
        pool.productId,
        pool.size,
        pool.storageLocationId,
        pool.jerseyNumber,
      );
      const used = lines.reduce((sum, line) => {
        if (line.sourceKey !== key) return sum;
        return sum + line.quantity;
      }, 0);
      return Math.max(0, pool.quantity - used);
    },
    [lines],
  );

  function addFromPool(pool: StockPool) {
    const left = remainingOnPool(pool);
    if (left <= 0) {
      appToast.error("Ya no queda de esa prenda");
      return;
    }
    const key = stockPoolKey(
      pool.productId,
      pool.size,
      pool.storageLocationId,
      pool.jerseyNumber,
    );
    setLines((prev) => {
      const existing = prev.find((line) => line.sourceKey === key);
      if (existing) {
        if (pool.jerseyNumber != null) return prev;
        return prev.map((line) =>
          line.sourceKey === key ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [
        ...prev,
        {
          sourceKey: key,
          productId: pool.productId,
          size: pool.size,
          storageLocationId: pool.storageLocationId,
          jerseyNumber: pool.jerseyNumber,
          quantity: 1,
        },
      ];
    });
  }

  /**
   * Añade al formulario lo previsto que hay en stock. Pulsarlo otra vez no duplica: deja cada
   * prenda en las unidades previstas (o las que ya hubiera, si son más).
   */
  function addPlannedFromStock() {
    if (plannedInStock.length === 0) return;
    const needed = new Map<string, { pool: StockPool; count: number }>();
    for (const match of plannedInStock) {
      const pool = match.pool!;
      const key = stockPoolKey(pool.productId, pool.size, pool.storageLocationId, pool.jerseyNumber);
      const entry = needed.get(key);
      if (entry) entry.count += 1;
      else needed.set(key, { pool, count: 1 });
    }
    setLines((prev) => {
      const next = [...prev];
      for (const [key, { pool, count }] of needed) {
        const index = next.findIndex((line) => line.sourceKey === key);
        if (index >= 0) {
          if (pool.jerseyNumber == null && next[index]!.quantity < count) {
            next[index] = { ...next[index]!, quantity: count };
          }
          continue;
        }
        next.push({
          sourceKey: key,
          productId: pool.productId,
          size: pool.size,
          storageLocationId: pool.storageLocationId,
          jerseyNumber: pool.jerseyNumber,
          quantity: pool.jerseyNumber != null ? 1 : count,
        });
      }
      return next;
    });
    appToast.success(
      plannedInStock.length === 1
        ? "Añadida 1 prenda prevista"
        : `Añadidas ${plannedInStock.length} prendas previstas`,
    );
  }

  function setLineQuantity(sourceKey: string, quantity: number) {
    setLines((prev) =>
      prev.map((line) => {
        if (line.sourceKey !== sourceKey) return line;
        return { ...line, quantity: Math.max(1, quantity) };
      }),
    );
  }

  function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!playerId) {
      appToast.error("Selecciona a quién se entrega");
      return;
    }
    if (lines.length === 0) {
      appToast.error("Añade al menos una prenda");
      return;
    }

    for (const line of lines) {
      const pool = pools.find(
        (item) =>
          stockPoolKey(item.productId, item.size, item.storageLocationId, item.jerseyNumber) ===
          line.sourceKey,
      );
      if (!pool) {
        appToast.error("Hay una prenda que ya no está en stock");
        return;
      }
      const max = remainingOnPool(pool) + line.quantity;
      if (line.quantity > max) {
        appToast.error(`Solo quedan ${max} uds. de una de las prendas`);
        return;
      }
    }

    startTransition(async () => {
      const result = await deliverInventoryAction({
        ...(isCoach ? { coach_id: playerId } : { player_id: playerId }),
        notes: notes.trim() || undefined,
        lines: lines.map((line) => ({
          product_id: line.productId,
          size: line.size,
          storage_location_id: line.storageLocationId,
          quantity: line.quantity,
          jersey_number: line.jerseyNumber,
        })),
      });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success("Entrega registrada");
      setLines([]);
      setNotes("");
      setPlayerId("");
      router.refresh();
    });
  }

  if (recipients.length === 0) {
    return (
      <div className="ropa-empty">
        <p className="ropa-empty__title">No hay a quién entregar</p>
        <p className="ropa-empty__body">
          La entrega se registra a un jugador o entrenador. Cuando haya plantilla, vuelve aquí.
        </p>
      </div>
    );
  }

  if (pools.length === 0) {
    return (
      <div className="ropa-empty">
        <p className="ropa-empty__title">No hay stock para entregar</p>
        <p className="ropa-empty__body">
          Añade o ubica prendas en el inventario antes de registrar una entrega.
        </p>
        <Link href={appRoutes.clothing.warehouse} className="btn-primary mt-5 inline-flex min-h-11">
          Ir a inventario
        </Link>
      </div>
    );
  }

  const lineUnits = lines.reduce((sum, line) => sum + line.quantity, 0);
  const firstName = player?.full_name.split(" ")[0] ?? "";

  return (
    <>
      <form onSubmit={handleSubmit} className="dlv" aria-label="Nueva entrega">
        <ol className="dlv-steps">
          {/* 1 · A quién */}
          <li className={cn("dlv-step", player && "dlv-step--done")}>
            <span className="dlv-step__num" aria-hidden>
              {player ? <Check className="size-3.5" /> : 1}
            </span>
            <div className="dlv-step__main">
              <h2 className="dlv-step__title">¿A quién se entrega?</h2>
              <PlayerPicker
                players={recipients}
                noun="persona"
                value={playerId}
                onChange={setPlayerId}
                label="Persona que recibe la ropa"
                hideLabel
              />
              {player ? (
                <div className="dlv-player">
                  <span className="dlv-chip">
                    Talla en ficha{" "}
                    <strong>
                      {player.clothing_size ? formatClothingSize(player.clothing_size) : "sin indicar"}
                    </strong>
                  </span>
                  {possessionCount > 0 ? (
                    <details className="dlv-have">
                      <summary className="dlv-chip dlv-chip--button">
                        Ya tiene {possessionCount} {possessionCount === 1 ? "prenda" : "prendas"}
                      </summary>
                      <ul className="dlv-have__list">
                        {playerPossession.map((item) => (
                          <li key={item.delivery_id}>
                            {formatProductShort(item.product)} · {formatClothingSize(item.size)}
                            {item.jersey_number != null
                              ? ` · ${formatJerseyNumber(item.jersey_number)}`
                              : ""}{" "}
                            <span className="text-muted-foreground">
                              ({item.quantity} · {formatSeasonShort(item.product.season)})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <span className="dlv-chip dlv-chip--quiet">Aún no tiene ropa entregada</span>
                  )}
                </div>
              ) : null}
            </div>
          </li>

          {/* 2 · Qué se lleva */}
          <li className={cn("dlv-step", !player && "dlv-step--locked", lines.length > 0 && "dlv-step--done")}>
            <span className="dlv-step__num" aria-hidden>
              {lines.length > 0 ? <Check className="size-3.5" /> : 2}
            </span>
            <div className="dlv-step__main">
              <div className="dlv-step__row">
                <h2 className="dlv-step__title">
                  ¿Qué se lleva{firstName ? ` ${firstName}` : ""}?
                </h2>
                {lineUnits > 0 ? (
                  <span className="dlv-count">
                    {lineUnits} {lineUnits === 1 ? "ud." : "uds."}
                  </span>
                ) : null}
              </div>

              {!player ? (
                <p className="dlv-step__hint">
                  Elige primero a quién: verás lo que tiene previsto y su talla.
                </p>
              ) : (
                <>
                  {plannedMatches.length > 0 ? (
                    <div className="dlv-planned">
                      <div className="dlv-step__row">
                        <p className="dlv-planned__title">Previsto para {firstName}</p>
                        {plannedInStock.length > 0 ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="min-h-10 shrink-0"
                            onClick={addPlannedFromStock}
                          >
                            <Plus className="size-4" aria-hidden />
                            Añadir lo previsto ({plannedInStock.length})
                          </Button>
                        ) : null}
                      </div>
                      <ul className="dlv-planned__list">
                        {plannedMatches.map(({ planned: item, pool }) => {
                          const product =
                            productById.get(item.product_id) ??
                            lots.find((lot) => lot.product_id === item.product_id)?.product;
                          return (
                            <li key={item.id}>
                              <span className="min-w-0">
                                {product ? formatProductShort(product) : "Prenda"} ·{" "}
                                {formatClothingSize(item.size)}
                                {item.jersey_number != null
                                  ? ` · ${formatJerseyNumber(item.jersey_number)}`
                                  : ""}
                              </span>
                              <span className={pool ? "dlv-planned__ok" : "dlv-planned__no"}>
                                {pool ? `En stock · ${formatPoolSource(pool)}` : "Aún no hay en stock"}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}

                  {lines.length > 0 ? (
                    <ul className="dlv-lines">
                      {lines.map((line) => {
                        const product =
                          productById.get(line.productId) ??
                          lots.find((lot) => lot.product_id === line.productId)?.product;
                        const pool = pools.find(
                          (item) =>
                            stockPoolKey(
                              item.productId,
                              item.size,
                              item.storageLocationId,
                              item.jerseyNumber,
                            ) === line.sourceKey,
                        );
                        const max = pool ? remainingOnPool(pool) + line.quantity : line.quantity;
                        // La talla de la ficha es de ropa: no se compara con la de calcetines.
                        const offSize =
                          player.clothing_size != null &&
                          !isSockSize(line.size) &&
                          line.size !== player.clothing_size;
                        return (
                          <li key={line.sourceKey} className="dlv-line">
                            <div className="min-w-0 flex-1">
                              <p className="flex min-w-0 items-center gap-2">
                                <span className="truncate font-medium tracking-tight text-foreground">
                                  {product ? formatProductName(product) : "Prenda"}
                                </span>
                                {product ? (
                                  <ProductColorBadge color={product.color} className="shrink-0" />
                                ) : null}
                              </p>
                              <p className="clothing-sheet-option__meta mt-1">
                                <span className="clothing-sheet-option__size">
                                  {formatClothingSize(line.size)}
                                </span>
                                {line.jerseyNumber != null ? (
                                  <span className="clothing-sheet-option__jersey">
                                    {formatJerseyNumber(line.jerseyNumber)}
                                  </span>
                                ) : null}
                                {pool ? (
                                  <span className="clothing-sheet-option__src">{formatPoolSource(pool)}</span>
                                ) : null}
                                {offSize ? (
                                  <span className="dlv-line__warn">
                                    Su talla es {formatClothingSize(player.clothing_size!)}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            {line.jerseyNumber == null ? (
                              <div className="clothing-qty-stepper dlv-line__qty">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon"
                                  className="min-h-10 min-w-10"
                                  disabled={line.quantity <= 1}
                                  onClick={() => setLineQuantity(line.sourceKey, line.quantity - 1)}
                                  aria-label="Quitar una"
                                >
                                  <Minus className="size-4" aria-hidden />
                                </Button>
                                <span className="clothing-qty-stepper__value">{line.quantity}</span>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon"
                                  className="min-h-10 min-w-10"
                                  disabled={line.quantity >= max}
                                  onClick={() => setLineQuantity(line.sourceKey, line.quantity + 1)}
                                  aria-label="Añadir una"
                                >
                                  <Plus className="size-4" aria-hidden />
                                </Button>
                              </div>
                            ) : null}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-10 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((item) => item.sourceKey !== line.sourceKey),
                                )
                              }
                              aria-label="Quitar prenda"
                            >
                              <Trash2 className="size-4" aria-hidden />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}

                  <button type="button" onClick={() => setAddOpen(true)} className="dlv-add">
                    <Plus className="size-4" aria-hidden />
                    {lines.length === 0 ? "Añadir prenda del almacén" : "Añadir otra prenda"}
                  </button>
                </>
              )}
            </div>
          </li>

          {/* 3 · Registrar */}
          <li className={cn("dlv-step", lines.length === 0 && "dlv-step--locked")}>
            <span className="dlv-step__num" aria-hidden>
              3
            </span>
            <div className="dlv-step__main">
              <h2 className="dlv-step__title">Registrar</h2>
              <details className="dlv-note" open={notes.length > 0 || undefined}>
                <summary>{notes ? "Nota" : "Añadir una nota (opcional)"}</summary>
                <FormTextarea
                  label="Nota de la entrega"
                  name="delivery-notes"
                  id="delivery-notes"
                  rows={2}
                  maxLength={500}
                  placeholder="Ej. Equipación infantil 26/27"
                  className="min-h-[4.5rem] resize-none"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </details>
              <div className="dlv-submit">
                <p className="dlv-step__hint">
                  {!player
                    ? "Falta a quién se entrega."
                    : lines.length === 0
                      ? "Falta añadir alguna prenda."
                      : `${lineUnits} ${lineUnits === 1 ? "prenda" : "prendas"} para ${player.full_name}. Salen del stock al registrar.`}
                </p>
                <div className="hidden sm:block">
                  <Button
                    type="submit"
                    className="min-h-11"
                    disabled={pending || !player || lines.length === 0}
                  >
                    {pending ? "Guardando…" : "Registrar entrega"}
                  </Button>
                </div>
              </div>
            </div>
          </li>
        </ol>
      </form>

      <DeliveryAddItemSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        pools={pools}
        remainingOnPool={remainingOnPool}
        onPick={addFromPool}
      />

      <ClothingStickyActionBar
        actions={[
          {
            type: "button",
            label: "Añadir prenda",
            variant: "secondary",
            disabled: !player,
            onClick: () => setAddOpen(true),
          },
          {
            type: "button",
            label: "Registrar entrega",
            pending,
            disabled: !player || lines.length === 0,
            onClick: () => handleSubmit(),
          },
        ]}
      />
    </>
  );
}
