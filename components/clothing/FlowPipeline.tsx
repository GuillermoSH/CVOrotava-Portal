import Link from "next/link";

import { cn } from "@/lib/utils";

export type FlowStage = {
  key: string;
  label: string;
  value: number;
  /** Clase del color de la fase (`ord-flow--*`, tokens en globals.css). */
  tone: string;
  /** Dónde está físicamente, en una línea (p. ej. «En el proveedor»). */
  hint?: string;
  /** Qué se hace con las unidades de esta fase (solo se muestra si hay alguna). */
  action?: { label: string; href: string };
};

/**
 * El circuito de la ropa en casillas, de izquierda a derecha y con flechas entre fases: cifra,
 * nombre, dónde está y la acción del siguiente paso. Lo usan la cabecera de un pedido y el
 * Resumen de ropa (todos los pedidos). Si no cabe, lista vertical sin flechas.
 */
export function FlowPipeline({
  stages,
  ariaLabel,
  className,
}: {
  stages: FlowStage[];
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div className="ord-pipe-wrap">
      <ol className={cn("ord-pipe", className)} aria-label={ariaLabel}>
        {stages.map((stage) => (
          <li key={stage.key} className={cn("ord-cell", stage.tone, stage.value === 0 && "ord-cell--zero")}>
            <span className="ord-cell__n ropa-digit">{stage.value}</span>
            <span className="ord-cell__label">{stage.label}</span>
            {stage.hint ? <span className="ord-cell__hint">{stage.hint}</span> : null}
            {stage.action && stage.value > 0 ? (
              stage.action.href.startsWith("#") ? (
                <a href={stage.action.href} className="ord-cell__go">
                  {stage.action.label}
                </a>
              ) : (
                <Link href={stage.action.href} className="ord-cell__go">
                  {stage.action.label}
                </Link>
              )
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
