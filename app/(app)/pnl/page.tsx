import Link from 'next/link';
import { getProducts, getTransactions } from '@/lib/data';
import {
  pnlByWeek,
  pnlByMonth,
  pnlYtd,
  currentMonthStr,
  monthRangeFor,
  inRange,
} from '@/lib/analytics';
import { money, businessDayRange } from '@/lib/format';
import PnlChart from '@/components/PnlChart';
import MarginAnalysis from '@/components/MarginAnalysis';
import { PageHeader, Panel, PanelHeader, MetricsBar, Metric, Notice } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const PERIODS = ['weekly', 'monthly', 'ytd'] as const;

export default async function PnlPage({
  searchParams,
}: {
  searchParams: { period?: string };
}) {
  const period = (searchParams.period ?? 'weekly') as (typeof PERIODS)[number];
  const [products, transactions] = await Promise.all([
    getProducts(),
    getTransactions(),
  ]);

  // Derived in the business's local timezone, not the server's (UTC) clock -
  // otherwise late-evening Pacific sales near a month/year boundary could
  // land in the wrong bucket.
  const monthStr = currentMonthStr();
  const [currentYear] = monthStr.split('-').map(Number);
  const currentMonthIndex = Number(monthStr.split('-')[1]) - 1;

  let buckets;
  if (period === 'weekly') {
    buckets = pnlByWeek(transactions, products, monthStr);
  } else if (period === 'monthly') {
    buckets = pnlByMonth(transactions, products, currentYear, currentMonthIndex);
  } else {
    buckets = [pnlYtd(transactions, products, currentYear)];
  }

  const totalRevenue = buckets.reduce((s, b) => s + b.revenue, 0);
  const incomplete = buckets.some((b) => b.profit === null);
  const totalProfit = incomplete
    ? null
    : buckets.reduce((s, b) => s + (b.profit ?? 0), 0);

  // Margin Analysis now always covers the exact same underlying range as
  // whichever period the chart above is showing - it used to define
  // "Weekly" as literally the last 7 days while the chart's "Weekly" meant
  // "this month, bucketed by week," so the same button silently meant two
  // different date ranges on the same page. That's what made a SKU with
  // real sales earlier in the month show $0 in Margin Analysis while the
  // chart above clearly showed it sold.
  let analysisStart: Date;
  let analysisEnd: Date;
  if (period === 'weekly') {
    ({ start: analysisStart, end: analysisEnd } = monthRangeFor(monthStr));
  } else if (period === 'monthly') {
    analysisStart = businessDayRange(`${currentYear}-01-01`).start;
    analysisEnd = monthRangeFor(monthStr).end;
  } else {
    analysisStart = businessDayRange(`${currentYear}-01-01`).start;
    analysisEnd = new Date();
  }
  const analysisTxns = transactions.filter(
    (t) => !t.voided && inRange(t.created_at, analysisStart, analysisEnd)
  );

  const periodLabel: Record<(typeof PERIODS)[number], string> = {
    weekly: 'Weekly',
    monthly: 'Monthly',
    ytd: 'YTD',
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="P&L" sub="Computed live from transactions and product cost" />

      <div className="-mt-2">
        <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-xl bg-white/[0.04] border border-white/[0.06] p-1 gap-0.5">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/pnl?period=${p}`}
              aria-current={period === p ? 'page' : undefined}
              className={`whitespace-nowrap rounded-lg font-medium transition-all px-3.5 py-1.5 text-[13px] ${
                period === p
                  ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,.4)]'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {periodLabel[p]}
            </Link>
          ))}
        </div>
      </div>

      <MetricsBar cols={3}>
        <Metric label="Revenue" accent="red" value={money(totalRevenue)} />
        <Metric
          label="Profit"
          accent="green"
          value={totalProfit === null ? 'Incomplete' : money(totalProfit)}
        />
        <Metric
          label="Margin"
          accent="blue"
          value={
            totalProfit === null || totalRevenue === 0
              ? '—'
              : `${Math.round((totalProfit / totalRevenue) * 100)}%`
          }
          className="col-span-2 md:col-span-1"
        />
      </MetricsBar>

      {incomplete && (
        <Notice tone="red" icon="tag">
          Some periods show incomplete profit because a sold SKU is still
          missing cost.{' '}
          <Link href="/inventory" className="underline font-semibold">
            Fill in costs
          </Link>
          .
        </Notice>
      )}

      <Panel>
        <PanelHeader title="Revenue vs. Profit" icon="trendUp" />
        <PnlChart
          data={buckets.map((b) => ({
            label: b.label,
            revenue: b.revenue,
            profit: b.profit ?? 0,
          }))}
        />
      </Panel>

      <MarginAnalysis transactions={analysisTxns} products={products} />
    </div>
  );
}
