"use client";

import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/club/Button";
import { ConfirmDialog } from "@/components/club/ConfirmDialog";
import { ClothingStickyActionBar } from "@/components/clothing/ClothingStickyActionBar";
import { LotQuantitySheet } from "@/components/clothing/LotQuantitySheet";
import { DashboardPage } from "@/components/layout/DashboardPage";
import { returnFromSerigraphyAction, sendToSerigraphyAction } from "@/lib/actions/clothing/serigraphy";
import { formatProductShort } from "@/lib/clothing/formatProduct";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { groupLotsBySize, summarizeBatches, type PlanGroup } from "@/lib/clothing/serigraphyPlan";
import { appRoutes } from "@/lib/constants";
import { appToast } from "@/lib/toast";
import type { ClothingInventoryLotWithDetails, ClothingSerigraphyBatch } from "@/lib/types/db";

type Lot = ClothingInventoryLotWithDetails;

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

function units(n: number) {
  return `${n} ${n === 1 ? "ud" : "uds"}`;
}

/** Prendas por talla en una línea: «M ×3 · L ×2». */
function SizeLine({ group }: { group: PlanGroup<Lot> }) {
  return (
    <p className="ser-sizes">
      {group.sizes.map((row) => (
        <span key={row.key} className="ser-size">
          {formatClothingSize(row.size)}
          <span className="ser-size__n">×{row.units}</span>
        </span>
      ))}
    </p>
  );
}

function GroupList({ groups }: { groups: PlanGroup<Lot>[] }) {
  return (
    <ul className="ser-groups">
      {groups.map((group) => (
        <li key={group.productId} className="ser-group">
          <div className="min-w-0">
            <h3 className="ser-group__title">{formatProductShort(group.sizes[0]!.lots[0]!.product)}</h3>
            <SizeLine group={group} />
          </div>
          <span className="ropa-digit ropa-digit--sm shrink-0">{group.units}</span>
        </li>
      ))}
    </ul>
  );
}

function OrderChips({ ids, orderRefs }: { ids: string[]; orderRefs: Record<string, string> }) {
  if (ids.length === 0) return null;
  return (
    <span className="ser-orders">
      {ids.map((id) =>
        orderRefs[id] ? (
          <Link key={id} href={appRoutes.clothing.orderDetail(id)} className="ser-order">
            {orderRefs[id]}
          </Link>
        ) : null,
      )}
    </span>
  );
}

type Dialog =
  | { kind: "send" }
  | { kind: "partial"; batchId: string }
  | { kind: "return-all"; batchId: string }
  | null;

/**
 * Serigrafía: lo que está en el club sin personalizar, los envíos que están fuera (de uno o varios
 * pedidos) y lo que ha vuelto. Lo que vuelve queda listo para entregar y pendiente de ubicar.
 */
export function SerigraphyPageClient({
  blankLots,
  batchLots,
  batches,
  orderRefs,
  orderFilter,
}: {
  blankLots: Lot[];
  batchLots: Lot[];
  batches: ClothingSerigraphyBatch[];
  orderRefs: Record<string, string>;
  orderFilter: { id: string; reference: string } | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(null);

  const toSend = useMemo(
    () => groupLotsBySize(orderFilter ? blankLots.filter((lot) => lot.source_order_id === orderFilter.id) : blankLots),
    [blankLots, orderFilter],
  );
  const toSendUnits = toSend.reduce((sum, group) => sum + group.units, 0);
  const allBlankUnits = blankLots.reduce((sum, lot) => sum + lot.quantity, 0);

  const contents = useMemo(() => summarizeBatches(batchLots), [batchLots]);
  const openBatches = batches.filter((batch) => batch.status === "sent");
  const doneBatches = batches.filter((batch) => batch.status === "returned");
  const outUnits = openBatches.reduce((sum, batch) => sum + (contents.get(batch.id)?.out ?? 0), 0);

  const partialBatch = dialog?.kind === "partial" ? dialog.batchId : null;
  const partialGroups = useMemo(
    () => (partialBatch ? groupLotsBySize(contents.get(partialBatch)?.outLots ?? []) : []),
    [partialBatch, contents],
  );
  const returnAllBatch = dialog?.kind === "return-all" ? batches.find((b) => b.id === dialog.batchId) : null;

  const close = () => {
    if (!pending) setDialog(null);
  };

  function send(items: { lot_id: string; quantity: number }[], notes: string | undefined, reset: () => void) {
    const total = items.reduce((sum, item) => sum + item.quantity, 0);
    startTransition(async () => {
      const result = await sendToSerigraphyAction({ items, notes });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(`${units(total)} enviadas a serigrafía`);
      reset();
      setDialog(null);
      router.refresh();
    });
  }

  function giveBack(batchId: string, items: { lot_id: string; quantity: number }[] | null, reset?: () => void) {
    startTransition(async () => {
      const result = await returnFromSerigraphyAction(items ? { batch_id: batchId, items } : { batch_id: batchId });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(`${units(result.units ?? 0)} de vuelta, listas para entregar`);
      reset?.();
      setDialog(null);
      router.refresh();
    });
  }

  return (
    <DashboardPage className="ser-page">
      <dl className="ser-kpis" aria-label="Resumen de serigrafía">
        <div className="ser-kpi">
          <dt>Sin personalizar</dt>
          <dd className="ropa-digit">{allBlankUnits}</dd>
        </div>
        <div className="ser-kpi">
          <dt>En serigrafía</dt>
          <dd className="ropa-digit">{outUnits}</dd>
        </div>
        <div className="ser-kpi">
          <dt>Envíos fuera</dt>
          <dd className="ropa-digit">{openBatches.length}</dd>
        </div>
      </dl>

      <div className="ser-grid">
        <section className="ser-panel ord-panel" aria-labelledby="ser-send-title">
          <header className="ser-panel__head">
            <div className="min-w-0">
              <h2 id="ser-send-title" className="ser-panel__title">
                <span className="ord-flow__dot ord-flow--blank" aria-hidden />
                Por enviar
                <span className="ropa-digit ropa-digit--sm">{toSendUnits}</span>
              </h2>
              <p className="ser-panel__hint">En el club, sin personalizar. Se pueden juntar prendas de varios pedidos.</p>
            </div>
            <Button
              type="button"
              className="hidden min-h-10 px-5 md:inline-flex"
              disabled={toSendUnits === 0 || pending}
              onClick={() => setDialog({ kind: "send" })}
            >
              Preparar envío
            </Button>
          </header>

          {orderFilter ? (
            <p className="ser-filter">
              Solo del pedido <strong>{orderFilter.reference}</strong>
              <Link href={appRoutes.clothing.serigraphy} className="ser-filter__clear" aria-label="Ver todos los pedidos">
                <X className="size-3.5" aria-hidden />
                Ver todo ({allBlankUnits})
              </Link>
            </p>
          ) : null}

          {toSend.length === 0 ? (
            <p className="ord-empty">
              {orderFilter
                ? "Este pedido no tiene prendas sin personalizar en el club."
                : "No hay prendas pendientes de serigrafía. Las que lo necesitan aparecen aquí al registrar su llegada."}
            </p>
          ) : (
            <GroupList groups={toSend} />
          )}
        </section>

        <section className="ser-panel ord-panel" aria-labelledby="ser-out-title">
          <header className="ser-panel__head">
            <div className="min-w-0">
              <h2 id="ser-out-title" className="ser-panel__title">
                <span className="ord-flow__dot ord-flow--seri" aria-hidden />
                En serigrafía
                <span className="ropa-digit ropa-digit--sm">{outUnits}</span>
              </h2>
              <p className="ser-panel__hint">Marca lo que vuelve: queda listo para entregar y pendiente de ubicar.</p>
            </div>
          </header>

          {openBatches.length === 0 ? (
            <p className="ord-empty">No hay nada en la serigrafía ahora mismo.</p>
          ) : (
            <ul className="ser-batches">
              {openBatches.map((batch) => {
                const info = contents.get(batch.id);
                const groups = groupLotsBySize(info?.outLots ?? []);
                return (
                  <li key={batch.id} className="ser-batch">
                    <header className="ser-batch__head">
                      <div className="min-w-0">
                        <p className="ser-batch__ref">{batch.reference}</p>
                        <p className="ser-batch__meta">
                          Enviado el {formatDay(batch.sent_at)} · {units(info?.out ?? 0)} fuera
                          {info && info.back > 0 ? ` · ${info.back} ya han vuelto` : ""}
                        </p>
                        <OrderChips ids={info?.orderIds ?? []} orderRefs={orderRefs} />
                      </div>
                    </header>
                    {batch.notes ? <p className="ser-batch__note">{batch.notes}</p> : null}
                    <GroupList groups={groups} />
                    <div className="ser-batch__actions">
                      <Button
                        type="button"
                        className="min-h-11 md:min-h-9"
                        disabled={pending || (info?.out ?? 0) === 0}
                        onClick={() => setDialog({ kind: "return-all", batchId: batch.id })}
                      >
                        Ha vuelto todo
                      </Button>
                      <button
                        type="button"
                        className="btn-secondary inline-flex min-h-11 items-center md:min-h-9"
                        disabled={pending || (info?.out ?? 0) === 0}
                        onClick={() => setDialog({ kind: "partial", batchId: batch.id })}
                      >
                        Solo una parte
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {doneBatches.length > 0 ? (
        <details className="ser-history ord-panel">
          <summary>
            Envíos que ya han vuelto ({doneBatches.length})
            <ChevronDown className="ord-history__chev size-4" aria-hidden />
          </summary>
          <ul className="ser-history__list">
            {doneBatches.map((batch) => {
              const info = contents.get(batch.id);
              return (
                <li key={batch.id} className="ser-history__item">
                  <span className="ser-batch__ref">{batch.reference}</span>
                  <span className="ser-batch__meta">
                    {formatDay(batch.sent_at)} → {batch.returned_at ? formatDay(batch.returned_at) : "—"}
                  </span>
                  <OrderChips ids={info?.orderIds ?? []} orderRefs={orderRefs} />
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}

      {toSendUnits > 0 ? (
        <ClothingStickyActionBar
          actions={[
            {
              type: "button",
              label: `Preparar envío (${toSendUnits})`,
              pending,
              onClick: () => setDialog({ kind: "send" }),
            },
          ]}
        />
      ) : null}

      <LotQuantitySheet
        open={dialog?.kind === "send"}
        onClose={close}
        title="Enviar a serigrafía"
        description="Elige qué sale hoy hacia la serigrafía. Puedes juntar prendas de varios pedidos en el mismo envío."
        groups={toSend}
        pending={pending}
        allLabel="Enviar todo"
        emptyLabel="Elige lo que sale"
        submitLabel={(n) => `Enviar ${units(n)}`}
        withNotes
        onSubmit={send}
      />

      <LotQuantitySheet
        key={partialBatch ?? "none"}
        open={partialBatch !== null}
        onClose={close}
        title="Ha vuelto una parte"
        description="Indica lo que ha vuelto. El resto sigue en la serigrafía."
        groups={partialGroups}
        pending={pending}
        allLabel="Ha vuelto todo"
        emptyLabel="Indica lo que ha vuelto"
        submitLabel={(n) => `Registrar ${units(n)} de vuelta`}
        onSubmit={(items, _notes, reset) => partialBatch && giveBack(partialBatch, items, reset)}
      />

      <ConfirmDialog
        open={returnAllBatch != null}
        onClose={close}
        title={`Ha vuelto ${returnAllBatch?.reference ?? "el envío"}`}
        description={`${units(returnAllBatch ? (contents.get(returnAllBatch.id)?.out ?? 0) : 0)} quedan listas para entregar y pendientes de ubicar en el almacén.`}
        confirmLabel="Registrar vuelta"
        pending={pending}
        onConfirm={() => returnAllBatch && giveBack(returnAllBatch.id, null)}
      />
    </DashboardPage>
  );
}
