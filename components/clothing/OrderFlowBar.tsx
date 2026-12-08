import { FlowPipeline, type FlowStage } from "@/components/clothing/FlowPipeline";
import type { OrderFlow } from "@/lib/clothing/orderFlow";
import { appRoutes } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Stage = FlowStage & {
  /** Solo se muestra si tiene unidades (fases que no siempre existen). */
  optional?: boolean;
};

/**
 * Marcador del pedido: cuánto ha llegado (cifra grande) y el recorrido de las prendas, de izquierda
 * a derecha: por llegar → sin personalizar → en serigrafía → listas → entregadas. Cada casilla
 * lleva a donde se hace el siguiente paso. Si no caben, las casillas van en lista.
 */
export function OrderFlowBar({ orderId, flow }: { orderId: string; flow: OrderFlow }) {
  const serigraphy = appRoutes.clothing.serigraphy;
  const stages: Stage[] = [
    { key: "missing", label: "Por llegar", value: flow.missing, tone: "ord-flow--missing" },
    {
      key: "unstocked",
      label: "Anotadas sin stock",
      value: flow.unstocked,
      tone: "ord-flow--unstocked",
      action: { label: "Revisar", href: "#lineas" },
      optional: true,
    },
    {
      key: "blank",
      label: "Sin personalizar",
      value: flow.blank,
      tone: "ord-flow--blank",
      action: { label: "Enviar a serigrafía", href: `${serigraphy}?order=${orderId}` },
    },
    {
      key: "seri",
      label: "En serigrafía",
      value: flow.atSerigraphy,
      tone: "ord-flow--seri",
      action: { label: "Ver envíos", href: serigraphy },
    },
    {
      key: "ready",
      label: "Listas",
      value: flow.ready,
      tone: "ord-flow--ready",
      action: { label: "Entregar", href: appRoutes.clothing.deliveries },
    },
    { key: "out", label: "Entregadas", value: flow.out, tone: "ord-flow--out" },
  ];
  const shown = stages.filter((stage) => !stage.optional || stage.value > 0);
  const pct = flow.ordered > 0 ? Math.min(100, Math.round((flow.received / flow.ordered) * 100)) : 0;

  return (
    <div className="ord-score-wrap">
      <section className="ord-score" aria-label="Llegada y recorrido de las prendas">
        <div className="ord-score__lead">
          <p className="ord-score__label">Han llegado</p>
          <p className="ord-score__figure">
            <span className="ropa-digit ord-score__big">{flow.received}</span>
            <span className="ord-score__of">/ {flow.ordered}</span>
          </p>
          <div
            className={cn("ord-meter ord-meter--thin", flow.missing === 0 && "ord-meter--complete")}
            role="img"
            aria-label={`${pct}% ha llegado`}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className={cn("ord-score__sub", flow.missing === 0 && "ord-score__sub--ok")}>
            {flow.missing > 0 ? `Faltan ${flow.missing} · ${pct}%` : "Ha llegado todo"}
            {flow.excess > 0 ? ` · ${flow.excess} de más` : ""}
          </p>
        </div>

        <FlowPipeline stages={shown} ariaLabel="Recorrido de las prendas del pedido" />
      </section>
    </div>
  );
}
