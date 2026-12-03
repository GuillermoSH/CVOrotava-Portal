import Link from "next/link";

import { LOT_STAGE_LABELS, type LotStage } from "@/lib/clothing/constants";
import { competitionNeedsJersey, formatJerseyNumber } from "@/lib/clothing/formatJersey";
import { formatProductShort } from "@/lib/clothing/formatProduct";
import { formatClothingSize } from "@/lib/clothing/formatSize";
import { appRoutes } from "@/lib/constants";
import type { ClothingInventoryLotWithDetails } from "@/lib/types/db";
import { cn } from "@/lib/utils";

const STAGE_ORDER: LotStage[] = ["blank", "at_serigraphy", "ready"];

const STAGE_HINT: Record<LotStage, string> = {
  blank: "En el club, pendientes de enviar a serigrafía.",
  at_serigraphy: "En la serigrafía. Vuelven listas para entregar.",
  ready: "Listas para entregar a jugadores.",
};

const rowLinkClass = "btn-secondary btn-sm inline-flex min-h-11 items-center md:min-h-8";

/** Stock que generó el pedido, por fase: qué hay, dónde está y qué falta hacer con ello. */
export function OrderStockPanel({
  orderId,
  lots,
}: {
  orderId: string;
  lots: ClothingInventoryLotWithDetails[];
}) {
  if (lots.length === 0) {
    return (
      <p className="ord-empty">
        Este pedido aún no tiene prendas en stock. Entran al registrar cada llegada.
      </p>
    );
  }

  const serigraphy = `${appRoutes.clothing.serigraphy}?order=${orderId}`;
  const warehouse = `${appRoutes.clothing.warehouse}?order=${orderId}`;

  return (
    <div className="ord-stock">
      {STAGE_ORDER.map((stage) => {
        const stageLots = lots
          .filter((lot) => lot.stage === stage)
          .sort(
            (a, b) =>
              formatProductShort(a.product).localeCompare(formatProductShort(b.product), "es") ||
              formatClothingSize(a.size).localeCompare(formatClothingSize(b.size), "es") ||
              (a.jersey_number ?? -1) - (b.jersey_number ?? -1),
          );
        if (stageLots.length === 0) return null;
        const units = stageLots.reduce((total, lot) => total + lot.quantity, 0);

        return (
          <section key={stage} className="ord-stock__group" aria-label={LOT_STAGE_LABELS[stage]}>
            <header className="ord-stock__head">
              <div className="min-w-0">
                <h3 className="ord-stock__title">
                  <span className={cn("ord-flow__dot", `ord-flow--${stage === "at_serigraphy" ? "seri" : stage}`)} aria-hidden />
                  {LOT_STAGE_LABELS[stage]}
                  <span className="ropa-digit ropa-digit--sm">{units}</span>
                </h3>
                <p className="ord-stock__hint">{STAGE_HINT[stage]}</p>
              </div>
              {stage === "blank" ? (
                <Link href={serigraphy} className={rowLinkClass}>
                  Enviar a serigrafía
                </Link>
              ) : stage === "at_serigraphy" ? (
                <Link href={appRoutes.clothing.serigraphy} className={rowLinkClass}>
                  Ver envíos
                </Link>
              ) : null}
            </header>

            <ul className="ord-rows">
              {stageLots.map((lot) => {
                const needsJersey = competitionNeedsJersey(lot.product, lot.jersey_number);
                const inClub = lot.stage !== "at_serigraphy";
                const toStore = inClub && lot.status === "pending_storage";
                return (
                  <li key={lot.id} className="ord-row ord-row--stock">
                    <div className="ord-row__name">
                      <h3>{formatProductShort(lot.product)}</h3>
                      <p>
                        {formatClothingSize(lot.size)} · {lot.quantity} {lot.quantity === 1 ? "ud" : "uds"}
                        {lot.jersey_number != null ? ` · ${formatJerseyNumber(lot.jersey_number)}` : ""}
                      </p>
                    </div>
                    <p className={toStore ? "ord-row__where ord-row__where--warn" : "ord-row__where"}>
                      {!inClub ? "En la serigrafía" : toStore ? "Sin ubicar" : (lot.location_path ?? "En almacén")}
                      {needsJersey ? " · sin dorsal" : ""}
                    </p>
                    <div className="ord-row__action">
                      {needsJersey && inClub ? (
                        <Link href={`${warehouse}&missingJersey=1`} className={rowLinkClass}>
                          Numerar
                        </Link>
                      ) : toStore ? (
                        <Link href={`${warehouse}&status=pending_storage`} className={rowLinkClass}>
                          Ubicar
                        </Link>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <Link href={warehouse} className="ord-step__go w-fit">
        Abrir en el almacén
      </Link>
    </div>
  );
}
