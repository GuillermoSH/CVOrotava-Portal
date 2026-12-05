import { SerigraphyPageClient } from "@/components/clothing/SerigraphyPageClient";
import { RuntimePage } from "@/components/shared/RuntimePage";
import { requireClothingReadAccess } from "@/lib/clothing/auth";
import { getClothingDb } from "@/lib/clothing/repository/client";
import { listSerigraphyBatches } from "@/lib/clothing/repository/serigraphy";
import { enrichInventory, enrichOrders } from "@/lib/clothing/snapshots";

async function ClothingSerigraphyContent({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  await requireClothingReadAccess();
  const db = await getClothingDb();
  const [params, lots, orders, batches] = await Promise.all([
    searchParams,
    enrichInventory(),
    enrichOrders(),
    listSerigraphyBatches(db),
  ]);

  const orderRefs = Object.fromEntries(orders.map((order) => [order.id, order.reference]));
  const orderId = params.order?.trim() || null;
  const orderFilter = orderId && orderRefs[orderId] ? { id: orderId, reference: orderRefs[orderId] } : null;

  return (
    <SerigraphyPageClient
      blankLots={lots.filter((lot) => lot.stage === "blank" && lot.quantity > 0)}
      batchLots={lots.filter((lot) => lot.serigraphy_batch_id !== null)}
      batches={batches}
      orderRefs={orderRefs}
      orderFilter={orderFilter}
    />
  );
}

export default function ClothingSerigraphyPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  return (
    <RuntimePage kind="serigraphy">
      <ClothingSerigraphyContent searchParams={searchParams} />
    </RuntimePage>
  );
}
