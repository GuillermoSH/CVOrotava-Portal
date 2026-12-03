import { canReceive } from "@/lib/clothing/constants";
import { competitionNeedsJersey } from "@/lib/clothing/formatJersey";
import { summarizeOrderFlow, type FlowReceipt, type OrderFlow } from "@/lib/clothing/orderFlow";
import { appRoutes } from "@/lib/constants";
import type {
  ClothingInventoryLotWithDetails,
  ClothingOrderLineWithProduct,
  ClothingOrderStatus,
} from "@/lib/types/db";

/** Un paso pendiente o hecho, con el enlace al sitio donde se hace. */
export type NextStepItem = {
  label: string;
  done: boolean;
  optional?: boolean;
  /** Ancla de la misma página (`#...`) o ruta de otra sección. */
  href?: string;
  /** Verbo del enlace de la fila. */
  go?: string;
};

/**
 * La acción principal del pedido ahora mismo. `send`, `receive` y `backfill` actúan en la propia
 * página; `link` lleva a otra sección (serigrafía, almacén, entregas).
 */
export type OrderPrimaryAction =
  | { kind: "send"; label: string }
  | { kind: "receive"; label: string }
  | { kind: "backfill"; label: string }
  | { kind: "link"; label: string; href: string };

export type OrderNextStep = {
  title: string;
  /** Lo que más importa de hoy, en una frase. */
  finding: { text: string; tone?: "warn" | "ok" };
  steps: NextStepItem[];
  primary: OrderPrimaryAction | null;
  flow: OrderFlow;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const uds = (n: number) => plural(n, "ud", "uds");

export function buildOrderNextStep({
  orderId,
  status,
  lines,
  receipts,
  lots,
  plannedPending,
  receivingClosed = false,
}: {
  orderId: string;
  status: ClothingOrderStatus;
  lines: ClothingOrderLineWithProduct[];
  receipts: readonly FlowReceipt[];
  lots: ClothingInventoryLotWithDetails[];
  /** Entregas previstas del pedido aún sin entregar. */
  plannedPending: number;
  receivingClosed?: boolean;
}): OrderNextStep {
  const flow = summarizeOrderFlow(lines, receipts, lots);

  if (status === "draft") {
    return {
      title: "Confirmar y enviar el pedido",
      finding: {
        text:
          lines.length === 0
            ? "Aún sin líneas"
            : `${uds(flow.ordered)} en ${plural(lines.length, "línea", "líneas")}`,
      },
      steps: [
        { label: "Añadir las líneas del pedido", done: lines.length > 0 },
        {
          label: "Asignar prendas a jugadores",
          done: plannedPending > 0,
          optional: true,
          href: "#entregas-previstas",
          go: "Ir",
        },
      ],
      primary: lines.length > 0 ? { kind: "send", label: "Marcar como enviado" } : null,
      flow,
    };
  }

  const missingJersey = lots
    .filter((lot) => competitionNeedsJersey(lot.product, lot.jersey_number))
    .reduce((total, lot) => total + lot.quantity, 0);
  const serigraphyHref = `${appRoutes.clothing.serigraphy}?order=${orderId}`;
  const warehouseHref = `${appRoutes.clothing.warehouse}?order=${orderId}&status=pending_storage`;
  const jerseyHref = `${appRoutes.clothing.warehouse}?order=${orderId}&missingJersey=1`;
  const receiving = canReceive(status) && !receivingClosed;

  // Lo que queda por hacer con el stock que ya llegó, en el orden del flujo.
  const stockSteps: (NextStepItem & { lead: string; href: string })[] = [];
  if (flow.blank > 0) {
    stockSteps.push({
      label: `${uds(flow.blank)} sin personalizar`,
      done: false,
      href: serigraphyHref,
      go: "Enviar",
      lead: `Enviar a serigrafía (${flow.blank})`,
    });
  }
  if (missingJersey > 0) {
    stockSteps.push({
      label: `${plural(missingJersey, "camiseta", "camisetas")} sin dorsal`,
      done: false,
      href: jerseyHref,
      go: "Numerar",
      lead: `Numerar dorsales (${missingJersey})`,
    });
  }
  if (flow.toStore > 0) {
    stockSteps.push({
      label: `${uds(flow.toStore)} por ubicar`,
      done: false,
      href: warehouseHref,
      go: "Ubicar",
      lead: `Ubicar en el almacén (${flow.toStore})`,
    });
  }
  if (flow.atSerigraphy > 0) {
    stockSteps.push({
      label: `${uds(flow.atSerigraphy)} en serigrafía`,
      done: false,
      href: serigraphyHref,
      go: "Ver",
      lead: "Ver envíos a serigrafía",
    });
  }
  if (plannedPending > 0 && flow.ready > 0) {
    stockSteps.push({
      label: `${plural(plannedPending, "entrega prevista", "entregas previstas")} por hacer`,
      done: false,
      href: appRoutes.clothing.deliveries,
      go: "Entregar",
      lead: "Registrar entregas",
    });
  }

  const steps: NextStepItem[] = [];
  if (flow.unstocked > 0) {
    steps.push({
      label: `${uds(flow.unstocked)} anotadas antes de las llegadas: revisar si ya están en el almacén`,
      done: false,
      href: "#lineas",
      go: "Revisar",
    });
  }
  if (receiving || flow.missing > 0) {
    steps.push({
      label: flow.missing > 0 ? `Faltan ${uds(flow.missing)} por llegar` : "Ha llegado todo lo pedido",
      done: flow.missing === 0 || receivingClosed,
      href: receiving ? "#lineas" : undefined,
      go: "Ver",
    });
  }
  steps.push(...stockSteps.map((step) => ({ label: step.label, done: step.done, href: step.href, go: step.go })));

  // Lo anotado con el sistema anterior puede estar ya cargado a mano en el almacén: pasarlo al
  // stock es una revisión, no el siguiente paso por defecto (duplicaría unidades).
  let primary: OrderPrimaryAction | null = null;
  if (receiving) {
    primary = { kind: "receive", label: "Registrar llegada" };
  } else if (stockSteps[0]) {
    primary = { kind: "link", label: stockSteps[0].lead, href: stockSteps[0].href };
  }

  const shortClosed =
    receivingClosed && flow.missing > 0
      ? { text: `Dado por recibido · ${uds(flow.missing)} no llegaron`, tone: "warn" as const }
      : null;

  let title: string;
  let finding: OrderNextStep["finding"];
  if (receiving) {
    title = flow.received === 0 ? "Esperando la primera llegada" : "Recibiendo el pedido";
    finding =
      flow.received === 0
        ? { text: `${uds(flow.ordered)} pedidas, nada recibido aún` }
        : {
            text: `Han llegado ${flow.received} de ${flow.ordered} · faltan ${flow.missing}`,
            tone: "warn",
          };
  } else if (stockSteps.length > 0) {
    title = "Preparar lo recibido";
    finding = shortClosed ?? { text: "Ha llegado todo", tone: "ok" };
  } else {
    title = "Pedido al día";
    finding = shortClosed ?? { text: "Todo recibido y preparado", tone: "ok" };
  }

  return { title, finding, steps, primary, flow };
}
