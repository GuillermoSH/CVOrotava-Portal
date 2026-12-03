"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";

import { Input } from "@/components/club/Input";
import { ClothingBottomSheet } from "@/components/clothing/ClothingBottomSheet";
import { QuantityStepper } from "@/components/clothing/QuantityStepper";
import { registerOrderReceiptAction } from "@/lib/actions/clothing/orders";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { buildReceiptLines } from "@/lib/clothing/orderFlow";
import { summarizeOrderReceiving } from "@/lib/clothing/orderReceiving";
import { appToast } from "@/lib/toast";
import type { ClothingOrderLineWithProduct } from "@/lib/types/db";

const OPEN_EVENT = "ord:open-receipt";

/** Abre la hoja de «Registrar llegada» montada en la página del pedido. */
export function openOrderReceiptSheet() {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

type Typed = Record<string, number | undefined>;

/**
 * Registrar lo que ha llegado hoy de un pedido, por prenda y talla. Lo que se confirma entra en
 * stock al momento; lo que falte queda pendiente de la siguiente llegada. En móvil es una hoja a
 * pantalla completa; en escritorio, un panel lateral.
 */
export function OrderReceiptSheet({
  orderId,
  lines,
}: {
  orderId: string;
  lines: ClothingOrderLineWithProduct[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<Typed>({});
  const [notes, setNotes] = useState("");
  const [query, setQuery] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const close = useCallback(() => {
    if (!pending) setOpen(false);
  }, [pending]);

  const summary = useMemo(() => summarizeOrderReceiving(lines), [lines]);
  const draft = useMemo(() => buildReceiptLines(lines, typed), [lines, typed]);

  const groups = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("es");
    return summary.groups
      .map((group) => ({
        ...group,
        lines: group.lines.filter(
          (view) => !onlyMissing || view.missing > 0 || (typed[view.line.id] ?? 0) > 0,
        ),
      }))
      .filter((group) => group.lines.length > 0)
      .filter((group) => !q || group.productLabel.toLocaleLowerCase("es").includes(q));
  }, [summary.groups, query, onlyMissing, typed]);

  function setLine(lineId: string, value: number | undefined) {
    setTyped((prev) => ({ ...prev, [lineId]: value }));
  }

  function fillMissing(lineIds: { id: string; missing: number }[]) {
    setTyped((prev) => {
      const next = { ...prev };
      for (const { id, missing } of lineIds) if (missing > 0) next[id] = missing;
      return next;
    });
  }

  function submit() {
    if (draft.items.length === 0) return;
    startTransition(async () => {
      const result = await registerOrderReceiptAction({
        order_id: orderId,
        lines: draft.items,
        notes: notes.trim() || undefined,
      });
      if (!result.ok) {
        appToast.error(result.error);
        return;
      }
      appToast.success(
        `Llegada registrada: ${draft.units} ${draft.units === 1 ? "unidad entra" : "unidades entran"} en stock`,
      );
      setTyped({});
      setNotes("");
      setOpen(false);
      router.refresh();
    });
  }

  const allMissing = summary.groups.flatMap((group) =>
    group.lines.map((view) => ({ id: view.line.id, missing: view.missing })),
  );

  return (
    <ClothingBottomSheet
      open={open}
      onClose={close}
      height="full"
      title="Registrar llegada"
      description="Anota lo que ha llegado. Entra en stock al momento y lo que falte sigue pendiente."
      primaryAction={{
        label:
          draft.units === 0
            ? "Indica lo que ha llegado"
            : `Registrar ${draft.units} ${draft.units === 1 ? "unidad" : "unidades"}`,
        onClick: submit,
        disabled: draft.units === 0,
        pending,
      }}
      secondaryAction={{ label: "Cancelar", onClick: close, disabled: pending }}
    >
      <div className="ord-rcv">
        <div className="ord-rcv__tools">
          {summary.groups.length > 5 ? (
            <label className="ord-rcv__search">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar prenda"
                aria-label="Buscar prenda"
                className="ord-rcv__search-input"
              />
            </label>
          ) : null}
          <div className="ord-rcv__toggles">
            <button
              type="button"
              className="ord-chip"
              aria-pressed={onlyMissing}
              onClick={() => setOnlyMissing((value) => !value)}
            >
              Solo lo que falta
            </button>
            <button
              type="button"
              className="ord-chip"
              disabled={summary.missingUnits === 0}
              onClick={() => fillMissing(allMissing)}
            >
              Ha llegado todo ({summary.missingUnits})
            </button>
          </div>
        </div>

        <div className="ord-rcv__list">
          {groups.length === 0 ? (
            <p className="ord-empty">
              {query ? "Ninguna prenda coincide." : "No falta nada por llegar en este pedido."}
            </p>
          ) : (
            groups.map((group) => {
              const groupUnits = group.lines.reduce(
                (total, view) => total + (typed[view.line.id] ?? 0),
                0,
              );
              return (
                <section key={group.productId} className="ord-rcv-group" aria-label={group.productLabel}>
                  <header className="ord-rcv-group__head">
                    <div className="min-w-0">
                      <h3 className="ord-rcv-group__title">{group.productLabel}</h3>
                      <p className="ord-rcv-group__meta">
                        {group.receivedUnits} de {group.orderedUnits} recibidas
                        {groupUnits > 0 ? ` · +${groupUnits} ahora` : ""}
                      </p>
                    </div>
                    {group.missingUnits > 0 ? (
                      <button
                        type="button"
                        className="ord-step__go shrink-0"
                        onClick={() =>
                          fillMissing(group.lines.map((view) => ({ id: view.line.id, missing: view.missing })))
                        }
                      >
                        Todo lo que falta
                      </button>
                    ) : null}
                  </header>
                  <div className="ord-rcv-group__sizes">
                    {group.lines.map((view) => (
                      <QuantityStepper
                        key={view.line.id}
                        label={formatClothingSize(view.line.size)}
                        hint={view.missing > 0 ? `faltan ${view.missing}` : "completa"}
                        over={(typed[view.line.id] ?? 0) > view.missing}
                        inputLabel={`Unidades de la talla ${formatClothingSize(view.line.size)} que han llegado`}
                        value={typed[view.line.id]}
                        onChange={(value) => setLine(view.line.id, value)}
                      />
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>

        <div className="ord-rcv__foot">
          {draft.overLines > 0 ? (
            <p className="ord-rcv__warn" role="status">
              {draft.overLines === 1 ? "Una talla supera" : `${draft.overLines} tallas superan`} lo
              pedido. Se registrará igualmente.
            </p>
          ) : null}
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Nota opcional (albarán, caja…)"
            aria-label="Nota de la llegada"
            maxLength={300}
            className="min-h-10"
          />
        </div>
      </div>
    </ClothingBottomSheet>
  );
}
