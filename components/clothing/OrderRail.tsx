import { Check, ChevronDown, Compass } from "lucide-react";
import Link from "next/link";

import { ORDER_HISTORY_LABELS } from "@/lib/clothing/constants";
import type { OrderNextStep } from "@/lib/clothing/orderNextStep";
import type {
  ClothingOrderReceipt,
  ClothingOrderStatus,
  ClothingPlannedDelivery,
  ClothingSupplierOrderStatusEvent,
} from "@/lib/types/db";
import { cn } from "@/lib/utils";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const PRENDA_FLOW: { label: string; tone: string; text: string }[] = [
  { label: "Por llegar", tone: "ord-flow--missing", text: "Pedida al proveedor. Entra al registrar la llegada." },
  {
    label: "Sin personalizar",
    tone: "ord-flow--blank",
    text: "Ya está en el club. Solo las prendas que pasan por serigrafía (se marca en Prendas).",
  },
  { label: "En serigrafía", tone: "ord-flow--seri", text: "Enviada desde la página Serigrafía. Vuelve al marcar su vuelta." },
  { label: "Lista", tone: "ord-flow--ready", text: "Se puede ubicar en una caja y entregar." },
  { label: "Entregada", tone: "ord-flow--out", text: "Registrada en Entregas a un jugador." },
];

/**
 * Guía del pedido: qué toca ahora y los pasos pendientes numerados, con dónde se hace cada uno.
 * Abajo, plegado, cómo avanza cada prenda (el pedido solo sigue la compra).
 */
export function OrderNextStepCard({ nextStep }: { nextStep: OrderNextStep }) {
  const { title, finding, steps } = nextStep;
  // Número de cada paso pendiente (los hechos llevan ✓ y no cuentan).
  const numbers = steps.map((_, i) => steps.slice(0, i + 1).filter((step) => !step.done).length);
  return (
    <section className="ord-next ord-panel" aria-label="Guía del pedido">
      <p className="ord-next__eyebrow">
        <Compass className="size-3.5" aria-hidden />
        Guía del pedido
      </p>
      <h2 className="ord-next__title">{title}</h2>
      <p
        className={cn(
          "ord-next__finding",
          finding.tone === "warn" && "ord-next__finding--warn",
          finding.tone === "ok" && "ord-next__finding--ok",
        )}
      >
        {finding.text}
      </p>

      {steps.length > 0 ? (
        <ol className="ord-steps" aria-label="Pasos">
          {steps.map((step, i) => {
            return (
              <li key={step.label} className={cn("ord-step", step.done && "ord-step--done")}>
                <span className="ord-step__num" aria-hidden>
                  {step.done ? <Check className="size-3.5" strokeWidth={3} /> : numbers[i]}
                </span>
                <span className="ord-step__label">
                  {step.label}
                  {step.optional ? " (opcional)" : ""}
                  <span className="sr-only">{step.done ? ": hecho" : ": pendiente"}</span>
                </span>
                {!step.done && step.href ? (
                  step.href.startsWith("#") ? (
                    <a href={step.href} className="ord-step__go">
                      {step.go ?? "Ir"}
                    </a>
                  ) : (
                    <Link href={step.href} className="ord-step__go">
                      {step.go ?? "Ir"}
                    </Link>
                  )
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      <details className="ord-howto">
        <summary>
          ¿Cómo avanza cada prenda?
          <ChevronDown className="ord-history__chev size-4" aria-hidden />
        </summary>
        <p className="ord-howto__intro">
          El pedido solo sigue la compra. Cada prenda avanza por su cuenta:
        </p>
        <ol className="ord-howto__list">
          {PRENDA_FLOW.map((stage) => (
            <li key={stage.label} className="ord-howto__item">
              <span className={cn("ord-flow__dot", stage.tone)} aria-hidden />
              <span>
                <strong>{stage.label}.</strong> {stage.text}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function Fact({
  label,
  value,
  tone,
  block = false,
}: {
  label: string;
  value: string;
  tone?: "warn" | "ok";
  block?: boolean;
}) {
  return (
    <div
      className={cn(
        "ord-fact",
        tone === "warn" && "ord-fact--warn",
        tone === "ok" && "ord-fact--ok",
        block && "ord-fact--block",
      )}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Los datos del pedido en filas, y su historial de estados plegado. */
export function OrderDetailsPanel({
  status,
  updatedAt,
  notes,
  events,
  linesCount,
  nextStep,
  receipts,
  planned,
}: {
  status: ClothingOrderStatus;
  updatedAt: string;
  notes?: string | null;
  events: ClothingSupplierOrderStatusEvent[];
  linesCount: number;
  nextStep: OrderNextStep;
  receipts: ClothingOrderReceipt[];
  planned: ClothingPlannedDelivery[];
}) {
  const { flow } = nextStep;
  const plannedPending = planned.filter((row) => row.delivered_at === null).length;
  const plannedDelivered = planned.length - plannedPending;
  const lastReceipt = receipts.find((receipt) => !receipt.is_backfill);
  const history = [...events].sort((a, b) => a.changed_at.localeCompare(b.changed_at));

  return (
    <section className="ord-details ord-panel" aria-label="Datos del pedido">
      <h2 className="ord-details__title">Datos del pedido</h2>
      <dl className="ord-facts">
        <Fact
          label="Pedidas"
          value={`${flow.ordered} uds · ${linesCount} ${linesCount === 1 ? "línea" : "líneas"}`}
        />
        {status !== "draft" ? (
          <Fact
            label="Han llegado"
            value={`${flow.received} de ${flow.ordered}`}
            tone={flow.missing === 0 ? "ok" : undefined}
          />
        ) : null}
        {receipts.length > 0 ? (
          <Fact
            label="Llegadas"
            value={
              lastReceipt
                ? `${receipts.length} · última ${formatDateTime(lastReceipt.received_at)}`
                : String(receipts.length)
            }
          />
        ) : null}
        {flow.toStore > 0 ? <Fact label="Por ubicar" value={`${flow.toStore} uds`} tone="warn" /> : null}
        {planned.length > 0 ? (
          <Fact
            label="Entregas previstas"
            value={
              plannedDelivered > 0
                ? `${plannedPending} pendientes · ${plannedDelivered} entregadas`
                : `${plannedPending} asignadas`
            }
          />
        ) : null}
        <Fact label="Actualizado" value={formatDateTime(updatedAt)} />
        {status !== "draft" && notes ? <Fact label="Notas" value={notes} block /> : null}
      </dl>

      {history.length > 0 ? (
        <details className="ord-history">
          <summary>
            Historial de estados
            <ChevronDown className="ord-history__chev size-4" aria-hidden />
          </summary>
          <ol className="ord-history__list">
            {history.map((event) => (
              <li key={`${event.status}-${event.changed_at}`} className="ord-history__item">
                <span>{ORDER_HISTORY_LABELS[event.status] ?? event.status}</span>
                <time dateTime={event.changed_at}>{formatDateTime(event.changed_at)}</time>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}
