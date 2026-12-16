import { getProducts, getOnHand } from '@/lib/data';
import InventorySearchFilter from '@/components/InventorySearchFilter';
import AddSkuForm from '@/components/AddSkuForm';
import KpiTile from '@/components/KpiTile';
import { money } from '@/lib/format';
import { CATEGORY_NAMES } from '@/lib/orders';
import { Metric, MetricsBar, PageHeader } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function InventoryPage() {
  const [products, onHand] = await Promise.all([getProducts(), getOnHand()]);
  const rows = products.map((p) => ({ ...p, onHand: onHand[p.sku] ?? 0 }));

  const totalUnits = rows.reduce((s, r) => s + r.onHand, 0);
  const missingCostInStock = rows.filter(
    (r) => r.onHand > 0 && r.cost === null
  );
  const inventoryValue =
    missingCostInStock.length > 0
      ? null
      : rows.reduce((s, r) => s + r.onHand * (r.cost ?? 0), 0);

  return (
    <div>
      <PageHeader title="Inventory" sub={`${rows.length} SKUs`} right={<AddSkuForm />} />

      <MetricsBar cols={2} className="mb-6">
        <KpiTile
          label="Units On Hand"
          value={`${totalUnits}`}
          sub="across all SKUs"
          icon="box"
        />
        <Metric
          label="Inventory Value"
          icon="wallet"
          accent="green"
          value={
            inventoryValue === null ? (
              <span className="block text-[15px] md:text-lg leading-snug font-semibold text-[#f7c56a]">
                {`Incomplete — ${missingCostInStock.length} in-stock SKUs missing cost`}
              </span>
            ) : (
              money(inventoryValue)
            )
          }
          sub={inventoryValue !== null ? 'at cost' : undefined}
        />
      </MetricsBar>

      <InventorySearchFilter rows={rows} categories={CATEGORY_NAMES} />
    </div>
  );
}
