import Link from 'next/link';
import { getProducts, getTransactions, getOnHand } from '@/lib/data';
import {
  computeKpis,
  monthRangeFor,
  currentMonthStr,
  revenueSeries,
  topProductsRange,
  lowStock,
  type ChartGranularity,
} from '@/lib/analytics';
import { money, shortDate } from '@/lib/format';
import KpiTile from '@/components/KpiTile';
import RevenueChart from '@/components/RevenueChart';
import MonthSelect from '@/components/MonthSelect';
import GranularityTabs from '@/components/GranularityTabs';
import OrderAdminPreview from '@/components/OrderAdminPreview';
import { getOpenOrders } from '@/lib/ordersData';
import {
  PageHeader,
  Panel,
  PanelHeader,
  MetricsBar,
  Metric,
  MeterBar,
  Notice,
  EmptyState,
  Icon,
  StatPill,
} from '@/components/admin/ui';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { month?: string; chart?: string; top?: string };
}) {
  const month = searchParams.month ?? currentMonthStr();
  const chartGranularity = (searchParams.chart ?? 'daily') as ChartGranularity;
  const topGranularity = (searchParams.top ?? 'monthly') as ChartGranularity;

  const [products, transactions, onHand, openOrders] = await Promise.all([
    getProducts(),
    getTransactions(),
    getOnHand(),
    // Never let the orders preview take the dashboard down.
    getOpenOrders().catch(() => null),
  ]);

  const { start, end } = monthRangeFor(month);
  const monthTxns = transactions.filter(
    (t) => new Date(t.created_at) >= start && new Date(t.created_at) <= end
  );

  const kpis = computeKpis(monthTxns, products, onHand);
  const chartData = revenueSeries(transactions, month, chartGranularity);
  const top = topProductsRange(transactions, month, topGranularity, 5);
  const low = lowStock(onHand, products, 10);
  const recent = transactions.slice(0, 5);

  return (
    <div>
      <PageHeader title="Dashboard" right={<MonthSelect value={month} />} />

      <OrderAdminPreview initial={openOrders} />

      <MetricsBar cols={4} className="mb-6">
        <KpiTile
          label="Total Revenue"
          value={money(kpis.totalRevenue)}
          sub={`${kpis.unitsSold} units sold`}
          accent="red"
        />
        {kpis.profit === null ? (
          // Long "Incomplete" text: smaller type so it wraps cleanly on phones.
          <Metric
            label="Total Profit"
            accent="green"
            value={
              <span className="block text-[15px] md:text-base font-semibold leading-snug tracking-normal text-[#f7c56a]">
                {`Incomplete — ${kpis.missingCostSkus.length} SKUs missing cost`}
              </span>
            }
          />
        ) : (
          <KpiTile
            label="Total Profit"
            value={money(kpis.profit)}
            sub={
              kpis.totalRevenue > 0
                ? `${Math.round((kpis.profit / kpis.totalRevenue) * 100)}% margin`
                : undefined
            }
            accent="green"
          />
        )}
        <KpiTile
          label="Cost of Goods"
          value={kpis.cogs === null ? '—' : money(kpis.cogs)}
          sub={`across ${kpis.skuCount} SKUs`}
        />
        <KpiTile
          label="Inventory On Hand"
          value={`${kpis.inventoryOnHand}`}
          sub="units in stock"
        />
      </MetricsBar>

      {kpis.profit === null && (
        <Notice tone="amber" icon="dollar" className="mb-6">
          Profit is incomplete until every sold SKU has a cost.{' '}
          <Link href="/inventory" className="underline underline-offset-2 font-semibold hover:text-white">
            Fill in costs on the Inventory page
          </Link>
          .
        </Notice>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Panel className="lg:col-span-2 min-w-0">
          <PanelHeader
            title="Revenue"
            icon="trendUp"
            sub="Cash + digital sales"
            right={<GranularityTabs paramName="chart" value={chartGranularity} />}
          />
          <div className="-ml-2 md:ml-0">
            <RevenueChart data={chartData} />
          </div>
        </Panel>

        <Panel className="min-w-0">
          <PanelHeader
            title="Top Products"
            icon="flame"
            right={<GranularityTabs paramName="top" value={topGranularity} />}
          />
          {top.length === 0 ? (
            <EmptyState icon="bag" title="No sales yet." />
          ) : (
            <ol className="flex flex-col gap-3.5">
              {top.map((p, i) => (
                <li key={p.sku} className="flex items-center gap-3 text-sm">
                  <span
                    className={`w-5 text-center text-xs font-bold tabular ${
                      i === 0 ? 'text-[#F5C542]' : 'text-white/35'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between gap-2 mb-1.5">
                      <span className="truncate font-medium">{p.name}</span>
                      <span className="tabular font-semibold shrink-0">
                        {money(p.revenue)}
                      </span>
                    </div>
                    <MeterBar
                      pct={p.revenue / top[0].revenue}
                      color={i % 2 === 0 ? 'bg-jdred' : 'bg-jdgreen'}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel className="min-w-0">
          <PanelHeader
            title="Recent Transactions"
            icon="receipt"
            sub="Last 5 logged entries"
            right={
              <Link
                href="/transactions"
                className="inline-flex items-center gap-1 h-8 -mr-1.5 px-1.5 rounded-lg text-xs font-semibold text-white/60 hover:text-white hover:bg-white/[0.05] transition-colors"
              >
                View all
                <Icon name="chevronRight" size={14} />
              </Link>
            }
          />
          {recent.length === 0 ? (
            <EmptyState icon="receipt" title="No transactions logged yet." />
          ) : (
            <div className="-mx-5 -mb-5 border-t border-white/[0.06]">
              {recent.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 px-5 py-3 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm text-white/90 break-words">
                      {t.items.map((i) => `${i.name} ×${i.qty}`).join(' + ')}
                    </div>
                    <div className="text-xs text-white/40 mt-0.5">
                      {shortDate(t.created_at)}
                    </div>
                  </div>
                  <span className="tabular font-semibold text-sm shrink-0">
                    {money(t.total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="min-w-0">
          <PanelHeader title="Low Stock Alerts" icon="tag" sub="Reorder soon" />
          {low.length === 0 ? (
            <EmptyState icon="checkCircle" title="Nothing low on stock." />
          ) : (
            <div className="-mx-5 -mb-5 border-t border-white/[0.06]">
              {low.map((p) => (
                <div
                  key={p.sku}
                  className="flex items-center justify-between gap-4 px-5 py-3 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{p.name}</div>
                    <div className="text-xs text-white/40 mt-0.5">{p.sku}</div>
                  </div>
                  <StatPill tone="red" className="shrink-0">
                    {p.onHand} left
                  </StatPill>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
