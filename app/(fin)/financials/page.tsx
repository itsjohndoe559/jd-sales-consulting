import Link from 'next/link';
import { getAccounts, getLedger, getWeekSummaries } from '@/lib/financialsData';
import {
  ACCOUNT_TYPE_LABELS,
  accountSummaries,
  balanceHistory,
  colorMap,
  mdy,
  pct,
  quickStats,
  salesTotals,
  type LedgerEntry,
} from '@/lib/financials';
import { money } from '@/lib/format';
import KpiTile from '@/components/KpiTile';
import {
  AccountBalancesChart,
  CashOnHandChart,
  SalesMixChart,
  WeeklyBreakdownChart,
} from '@/components/financials/FinancialCharts';
import {
  EmptyState,
  Icon,
  MetricsBar,
  Notice,
  PageHeader,
  Panel,
  PanelHeader,
  SectionTitle,
  TableWrap,
} from '@/components/admin/ui';
import { tableCls, tdCls, thCls, trCls } from '@/components/admin/styles';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

// Solid color matching the .panel surface, for the sticky first column.
const STICKY_BG = 'bg-[#16181b]';

export default async function FinancialsDashboard() {
  let ledger: LedgerEntry[] = [];
  let ledgerError = '';
  try {
    ledger = await getLedger();
  } catch (e) {
    ledgerError = e instanceof Error ? e.message : String(e);
  }
  const [weeks, accountRows] = await Promise.all([getWeekSummaries(), getAccounts()]);
  const colors = colorMap(accountRows);
  const charted = accountRows.filter((a) => a.active || ledger.some((r) => r.account === a.name));

  const accounts = accountSummaries(ledger, accountRows);
  const history = balanceHistory(ledger, accountRows);
  const stats = quickStats(ledger);
  const sales = salesTotals(weeks);
  const lastEntry = accounts[accounts.length - 1].lastActivity;
  const weeklyChart = weeks.map((w) => ({
    label: w.week.label,
    revenue: w.totals.revenue,
    actualSales: w.totals.actualSales,
    netProfit: w.totals.netProfit,
  }));

  const weekHeads = ['Week', 'Revenue', 'Actual Sales', 'Cash Sales', 'Digital Sales', 'Other Sales', 'Cost of Goods',
    'Net Profit', 'Taxes', 'Bank', 'Transactions', 'Void Value', 'Margin'];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Financials"
        sub={
          <span className="flex flex-col gap-1">
            <span className="text-xs text-white/40">JD Sales and Consulting L.L.C. · Official Ledger</span>
            <span className="flex items-center gap-1.5">
              <Icon name="clock" size={14} className="text-white/40" />
              Last entry: {lastEntry ? mdy(lastEntry) : 'none yet'}
            </span>
          </span>
        }
      />

      {ledgerError && (
        <Notice tone="red" icon="alert">
          Couldn&apos;t load the ledger ({ledgerError}). If this is the first time, run{' '}
          <code className="font-mono text-white/90">supabase/financials.sql</code> in the Supabase SQL Editor.
        </Notice>
      )}

      {/* Account Balances */}
      <section>
        <SectionTitle title="Account Balances" />
        <Panel pad={false} className="overflow-hidden">
          <div className="hidden md:grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_6.5rem_7rem] gap-4 px-5 py-3 text-[11px] font-medium text-white/40 border-b border-white/[0.06]">
            <span>Account</span>
            <span className="text-right">Balance</span>
            <span className="text-right">Money In</span>
            <span className="text-right">Money Out</span>
            <span className="text-right">Transactions</span>
            <span className="text-right">Last Activity</span>
          </div>
          {accounts.map((a) => {
            const total = a.account === 'TOTAL';
            return (
              <div
                key={a.account}
                className={`px-5 py-3.5 border-b border-white/[0.05] last:border-b-0 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_6.5rem_7rem] gap-x-4 gap-y-1 items-center tabular ${
                  total ? 'bg-white/[0.025] font-semibold' : 'hover:bg-white/[0.025] transition-colors'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {!total && (
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colors[a.account] }} />
                  )}
                  <span className={`truncate ${total ? '' : 'font-medium'}`}>{a.account}</span>
                  {a.type && (
                    <span className="hidden md:inline text-[11px] text-white/40 whitespace-nowrap">{ACCOUNT_TYPE_LABELS[a.type]}</span>
                  )}
                </span>
                <span className="text-right font-semibold">{money(a.balance)}</span>
                {/* phone: in / out / count / last on one muted line */}
                <span className="md:hidden col-span-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-white/45 font-normal">
                  {a.type && <span>{ACCOUNT_TYPE_LABELS[a.type]}</span>}
                  <span>In <span className="text-[#3ddc97]">{money(a.moneyIn)}</span></span>
                  <span>Out <span className="text-[#ff6b6b]">{money(a.moneyOut)}</span></span>
                  <span>{a.transactions} txns</span>
                  <span>Last {a.lastActivity ? mdy(a.lastActivity) : '-'}</span>
                </span>
                <span className="hidden md:block text-right text-[#3ddc97]">{money(a.moneyIn)}</span>
                <span className="hidden md:block text-right text-[#ff6b6b]">{money(a.moneyOut)}</span>
                <span className="hidden md:block text-right text-white/70">{a.transactions}</span>
                <span className="hidden md:block text-right text-white/60">{a.lastActivity ? mdy(a.lastActivity) : '-'}</span>
              </div>
            );
          })}
        </Panel>
        <div className="grid md:grid-cols-2 gap-4 mt-4">
          <Panel>
            <PanelHeader title="Account Balances" icon="bank" />
            <AccountBalancesChart data={history} accounts={charted} />
          </Panel>
          <Panel>
            <PanelHeader title="Cash on Hand" icon="wallet" />
            <CashOnHandChart data={history} />
          </Panel>
        </div>
      </section>

      {/* Quick Stats */}
      <section>
        <SectionTitle title="Quick Stats" />
        <MetricsBar cols={4}>
          <KpiTile label="Owner Investment" value={money(stats.ownerInvestment)} />
          <KpiTile label="Taxes Set Aside" value={money(stats.taxesSetAside)} />
          <KpiTile label="Vendor Payments" value={money(stats.vendorPayments)} />
          <KpiTile label="Bank & Check Fees" value={money(stats.fees)} />
        </MetricsBar>
      </section>

      {/* Sales Dashboard */}
      <section>
        <SectionTitle title="Sales Dashboard" />
        <MetricsBar cols={6}>
          <KpiTile label="Total Revenue" value={money(sales.revenue)} accent="red" />
          <KpiTile label="Actual Sales" value={money(sales.actualSales)} />
          <KpiTile label="Cost of Goods" value={money(sales.cogs)} />
          <KpiTile label="Net Profit" value={money(sales.netProfit)} accent="green" />
          <KpiTile label="Profit Margin" value={pct(sales.margin)} />
          <KpiTile label="Taxes" value={money(sales.taxes)} />
          <KpiTile label="Cash Sales" value={money(sales.cash)} />
          <KpiTile label="Digital Sales" value={money(sales.digital)} />
          <KpiTile label="Other Sales" value={money(sales.other)} />
          <KpiTile label="Transactions" value={String(sales.transactions)} />
          <KpiTile label="Void Value" value={money(sales.voidValue)} />
          <KpiTile label="Avg Revenue" value={money(sales.avgRevenue)} />
        </MetricsBar>
      </section>

      {/* Weekly Breakdown */}
      <section>
        <SectionTitle title="Weekly Breakdown" count={weeks.length} />
        <Panel pad={false} className="overflow-hidden">
          {weeks.length === 0 ? (
            <EmptyState icon="calendar" title="No weeks yet" />
          ) : (
            <TableWrap>
              <table className={`${tableCls} tabular whitespace-nowrap`}>
                <thead>
                  <tr>
                    {weekHeads.map((h, i) => (
                      <th
                        key={h}
                        className={`${thCls} ${i === 0 ? `sticky left-0 z-10 ${STICKY_BG}` : '!text-right'}`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((w) => (
                    <tr key={w.week.start} className={`${trCls} group`}>
                      <td className={`${tdCls} sticky left-0 z-10 ${STICKY_BG} group-hover:bg-[#1a1c1f]`}>
                        <Link
                          href={`/financials/week/${w.week.start}`}
                          className="inline-flex items-center gap-1 font-medium text-white hover:text-[#ff6b6b] transition-colors"
                        >
                          {w.week.label}
                          <Icon name="chevronRight" size={14} className="text-white/30" />
                        </Link>
                      </td>
                      <td className={`${tdCls} text-right font-semibold`}>{money(w.totals.revenue)}</td>
                      <td className={`${tdCls} text-right`}>{money(w.totals.actualSales)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.totals.cash)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.totals.digital)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.totals.other)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.totals.cogs)}</td>
                      <td className={`${tdCls} text-right font-semibold`}>{money(w.totals.netProfit)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.totals.taxes)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.totals.bank)}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{w.totals.transactions}</td>
                      <td className={`${tdCls} text-right text-white/70`}>{money(w.voidValue)}</td>
                      <td className={`${tdCls} text-right`}>{pct(w.margin)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>
        <div className="grid md:grid-cols-3 gap-4 mt-4">
          <Panel>
            <PanelHeader title="Sales Mix" icon="pie" />
            <SalesMixChart cash={sales.cash} digital={sales.digital} other={sales.other} />
          </Panel>
          <Panel className="md:col-span-2">
            <PanelHeader title="Weekly Breakdown" icon="chart" />
            <WeeklyBreakdownChart data={weeklyChart} />
          </Panel>
        </div>
      </section>
    </div>
  );
}
