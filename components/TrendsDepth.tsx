'use client';

// TRENDS - the deeper panels (1/2/27). Math is in lib/trendsMath.ts; these
// only draw it with the admin kit, same look as the rest of Trends.

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from '@/lib/format';
import {
  cancelReasons,
  change,
  cohorts,
  concentration,
  orderSize,
  perOrder,
  points,
  repeatStats,
  sizeBuckets,
  topPair,
  type Delta,
  type PerfRow,
  type TOrder,
  type Totals,
  type Window,
} from '@/lib/trendsMath';
import { CHART, DeltaPill, MeterBar, Panel, PanelHeader, barCursor, chartTip } from './admin/ui';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const s = (n: number) => (n === 1 ? '' : 's');
/** Percentage-point change between two rates that may be missing. */
const pts = (now: number | null, prev: number | null | undefined, hasPrev: boolean) =>
  now === null || prev == null ? null : points(now, prev, hasPrev);
const chg = (now: number | null, prev: number | null | undefined, hasPrev: boolean) =>
  now === null || prev == null ? null : change(now, prev, hasPrev);

function Stat({ label, value, sub, delta = null, unit = '%', lowerIsBetter }: { label: string; value: string; sub?: string; delta?: Delta; unit?: string; lowerIsBetter?: boolean }) {
  const good = typeof delta === 'number' && lowerIsBetter ? delta < 0 : undefined;
  return (
    <div className="min-w-0">
      <div className="text-xs text-white/45">{label}</div>
      <div className="flex items-center gap-2 mt-1 flex-wrap">
        <span className="text-lg font-semibold tabular tracking-tight">{value}</span>
        <DeltaPill value={delta} good={good} suffix={unit} />
      </div>
      {sub && <div className="text-[11px] text-white/40 mt-0.5 leading-snug">{sub}</div>}
    </div>
  );
}

function None({ text = 'No Orders In This Range' }: { text?: string }) {
  return <div className="text-sm text-white/40 py-8 text-center">{text}</div>;
}

// ---------------------------------------------------------------------------

export function RepeatPanel({ allLive, win, prevWin }: { allLive: TOrder[]; win: Window; prevWin: Window | null }) {
  const now = useMemo(() => repeatStats(allLive, { start: win.start, end: win.end }), [allLive, win.start, win.end]);
  const prev = useMemo(
    () => (prevWin ? repeatStats(allLive, { start: prevWin.start, end: prevWin.end }) : null),
    [allLive, prevWin?.start, prevWin?.end] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const table = useMemo(() => cohorts(allLive), [allLive]);
  const has = !!prev;
  return (
    <Panel>
      <PanelHeader title="Repeat Customers" sub="Who came back, and how fast" icon="repeat" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-5">
        <Stat label="Repeat Rate" value={now.repeatRate !== null ? pct(now.repeatRate) : '—'} sub={`${now.repeat} Of ${now.customers} Customers Reordered`} delta={pts(now.repeatRate, prev?.repeatRate, has)} unit=" pts" />
        <Stat label="Avg Days Between" value={now.avgGap !== null ? `${now.avgGap.toFixed(1)}d` : '—'} sub="Since Their Last Order" delta={chg(now.avgGap, prev?.avgGap, has)} lowerIsBetter />
        <Stat label="New Customer Share" value={now.freshShare !== null ? pct(now.freshShare) : '—'} sub={`${now.fresh} First-Time Customer${s(now.fresh)}`} delta={pts(now.freshShare, prev?.freshShare, has)} unit=" pts" />
        <Stat label="New Who Came Back" value={now.fresh ? pct(now.freshBack / now.fresh) : '—'} sub={`${now.freshBack} Of ${now.fresh} So Far`} />
      </div>
      {table.rows.length > 0 && (
        <div className="mt-6 pt-5 border-t border-white/[0.06]">
          <div className="text-xs font-medium text-white/50">Retention By First-Order Month</div>
          <div className="text-[11px] text-white/35 mt-0.5 mb-3">All Time · % Who Ordered Again That Many Months Later</div>
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-xs tabular border-separate border-spacing-[3px] -m-[3px]">
              <thead>
                <tr className="text-[10px] text-white/40">
                  <th className="text-left font-medium">Month</th>
                  <th className="font-medium">New</th>
                  <th className="font-medium">Ever</th>
                  {Array.from({ length: table.cols }, (_, k) => (
                    <th key={k} className="font-medium whitespace-nowrap">
                      {k === 0 ? 'Same' : `+${k} Mo`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r) => (
                  <tr key={r.label}>
                    <td className="text-white/70 font-medium whitespace-nowrap pr-1">{r.label}</td>
                    <td className="text-center text-white/55">{r.size}</td>
                    <td className="text-center font-semibold">{pct(r.everBack)}</td>
                    {r.cells.slice(0, table.cols).map((c, k) => (
                      <td
                        key={k}
                        title={c ? `${c.count} Of ${r.size} Customers` : undefined}
                        className="h-8 min-w-[36px] text-center rounded-md"
                        style={c ? { background: `rgba(51,140,237,${(0.08 + c.rate * 0.62).toFixed(2)})` } : undefined}
                      >
                        {c ? `${pct(c.rate)}${c.partial ? '*' : ''}` : ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[11px] text-white/35 mt-2">* This Month Is Still Going</div>
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------

export function PerOrderTables({ live, win }: { live: TOrder[]; win: Window }) {
  const { weekdays, parts } = useMemo(() => perOrder(live, { start: win.start, end: win.end }), [live, win.start, win.end]);
  if (!live.length) return null;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5 pt-5 border-t border-white/[0.06]">
      <div>
        <PerfTable title="By Time Of Day" rows={parts} />
        <div className="text-[11px] text-white/35 mt-2">Morning 6A-12P · Afternoon 12-5P · Evening 5-9P · Late Night 9P-6A</div>
      </div>
      <PerfTable title="By Day" rows={weekdays} />
    </div>
  );
}

function PerfTable({ title, rows }: { title: string; rows: PerfRow[] }) {
  // Green = biggest average order, among rows with enough orders to mean something.
  const best = Math.max(0, ...rows.filter((r) => r.orders >= 3).map((r) => r.avg));
  const cols = 'grid grid-cols-[1fr_4.25rem_4.25rem_4.25rem] gap-2';
  return (
    <div>
      <div className={`${cols} text-[11px] text-white/40 pb-2 border-b border-white/[0.06]`}>
        <span className="font-medium text-white/50">{title}</span>
        <span className="text-right">Orders/Day</span>
        <span className="text-right">Avg Order</span>
        <span className="text-right">Items</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className={`${cols} text-xs tabular py-2 border-b border-white/[0.05] last:border-b-0`}>
          <span className="text-white/75 truncate">{r.label}</span>
          <span className="text-right text-white/60">{r.perDay.toFixed(1)}</span>
          <span className={`text-right font-semibold ${r.orders >= 3 && r.avg === best ? 'text-[#3ddc97]' : ''}`}>{money(r.avg)}</span>
          <span className="text-right text-white/60">{r.items.toFixed(1)}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function OrderSizePanel({ live, prevLive, hasPrev }: { live: TOrder[]; prevLive: TOrder[]; hasPrev: boolean }) {
  const now = useMemo(() => orderSize(live), [live]);
  const prev = useMemo(() => orderSize(prevLive), [prevLive]);
  const bins = useMemo(() => sizeBuckets(live), [live]);
  const pair = useMemo(() => topPair(live), [live]);
  return (
    <Panel>
      <PanelHeader title="Order Size" sub="Median is the middle order, so one huge order can't skew it" icon="receipt" />
      {!live.length ? (
        <None />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 mb-5">
            <Stat label="Median Order" value={money(now.median ?? 0)} delta={chg(now.median, prev.median, hasPrev)} />
            <Stat label="Average Order" value={money(now.avg ?? 0)} delta={chg(now.avg, prev.avg, hasPrev)} />
            <Stat label="2+ Items" value={pct(now.multiUnit ?? 0)} sub="Of Orders" delta={pts(now.multiUnit, prev.multiUnit, hasPrev)} unit=" pts" />
            <Stat label="2+ Different Items" value={pct(now.attach ?? 0)} sub="Attach Rate" delta={pts(now.attach, prev.attach, hasPrev)} unit=" pts" />
          </div>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={bins} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: CHART.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={4} />
              <YAxis tick={{ fontSize: 10, fill: CHART.axis }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip {...chartTip} cursor={barCursor} formatter={(v: number) => [v, 'Orders']} />
              <Bar dataKey="orders" fill={CHART.red} radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
          {pair && (
            <div className="text-[11px] text-white/40 mt-3 leading-relaxed">
              Most Bought Together: <span className="text-white/70">{pair.a} + {pair.b}</span> · {pair.orders} Orders
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------

const SHARE_COLORS = ['#F5C542', '#338ced', '#4B5563'];

export function ConcentrationPanel({ live, prevLive, hasPrev }: { live: TOrder[]; prevLive: TOrder[]; hasPrev: boolean }) {
  const now = useMemo(() => concentration(live), [live]);
  const prev = useMemo(() => concentration(prevLive), [prevLive]);
  if (!now) {
    return (
      <Panel>
        <PanelHeader title="Revenue Concentration" icon="pie" />
        <None />
      </Panel>
    );
  }
  const total = now.groups.reduce((t, g) => t + g.revenue, 0);
  const groups = now.groups.map((g, i) => ({ ...g, color: SHARE_COLORS[i] })).filter((g) => g.customers > 0);
  return (
    <Panel>
      <PanelHeader title="Revenue Concentration" sub="How much rides on your biggest spenders" icon="pie" />
      <div className="grid grid-cols-2 gap-x-4 mb-5">
        <Stat label="From Top 10%" value={pct(now.topShare)} sub={`${now.groups[0].customers} Of ${now.customers} Customers`} delta={prev ? points(now.topShare, prev.topShare, hasPrev) : null} unit=" pts" lowerIsBetter />
        <Stat label="Half Of Revenue" value={`${now.forHalf} Customer${s(now.forHalf)}`} sub="Make Up 50%" />
      </div>
      <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5 mb-4" aria-hidden="true">
        {groups.map((g) => (
          <div key={g.label} style={{ width: `${(g.revenue / total) * 100}%`, minWidth: 3, background: g.color }} />
        ))}
      </div>
      <div className="flex flex-col gap-2.5">
        {groups.map((g) => (
          <div key={g.label} className="flex items-center gap-3 text-sm">
            <span className="w-2 h-2 rounded-full" style={{ background: g.color }} />
            <span className="flex-1 min-w-0 truncate">
              {g.label}
              <span className="text-white/40 text-xs"> · {money(g.revenue / g.customers)} Each</span>
            </span>
            <span className="tabular text-white/60 text-xs">{pct(g.revenue / total)}</span>
            <span className="tabular font-semibold w-20 text-right">{money(g.revenue)}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------

export function CancelReasonsPanel({ all, prevAll, hasPrev }: { all: TOrder[]; prevAll: TOrder[]; hasPrev: boolean }) {
  const rows = useMemo(() => cancelReasons(all), [all]);
  const prev = useMemo(() => new Map(cancelReasons(prevAll).map((r) => [r.reason, r.orders])), [prevAll]);
  const total = rows.reduce((t, r) => t + r.orders, 0);
  return (
    <Panel>
      <PanelHeader title="Cancel Reasons" sub={total ? `${total} Cancelled · ${money(rows.reduce((t, r) => t + r.lost, 0))} In Items` : undefined} icon="xCircle" />
      {!total ? (
        <None text="No Cancelled Orders" />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => (
            <div key={r.reason}>
              <div className="flex items-center justify-between gap-3 text-sm mb-1.5">
                <span className="flex items-center gap-2 font-medium">
                  {r.reason}
                  {hasPrev && <span className="text-[11px] font-normal text-white/40 tabular">{prev.get(r.reason) ?? 0} Before</span>}
                </span>
                <span className="tabular text-white/55 text-xs">
                  {r.orders} · {pct(r.orders / total)} · {money(r.lost)}
                </span>
              </div>
              <MeterBar pct={r.orders / total} />
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------

export function DiscountsFeesPanel({ now, prev, hasPrev }: { now: Totals; prev: Totals | null; hasPrev: boolean }) {
  const ofRevenue = (n: number) => (now.revenue ? `${((n / now.revenue) * 100).toFixed(1)}% Of Revenue` : undefined);
  const other = now.discount - now.saleDiscount - now.bundleDiscount;
  const full = now.orders - now.discountedOrders;
  return (
    <Panel>
      <PanelHeader title="Discounts + Fees" sub="Discounts are already out of revenue. Fees are never in it." icon="percent" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-5">
        <Stat label="Holiday Sale" value={money(now.saleDiscount)} sub={ofRevenue(now.saleDiscount)} delta={change(now.saleDiscount, prev?.saleDiscount, hasPrev)} lowerIsBetter />
        <Stat label="Bundle Deal" value={money(now.bundleDiscount)} sub={ofRevenue(now.bundleDiscount)} delta={change(now.bundleDiscount, prev?.bundleDiscount, hasPrev)} lowerIsBetter />
        <Stat
          label="Discounted Orders"
          value={now.orders ? pct(now.discountedOrders / now.orders) : '—'}
          sub={`${now.discountedOrders} Of ${now.orders} Orders`}
          delta={now.orders && prev?.orders ? points(now.discountedOrders / now.orders, prev.discountedOrders / prev.orders, hasPrev) : null}
          unit=" pts"
          lowerIsBetter
        />
        <Stat
          label="Avg With Discount"
          value={now.discountedOrders ? money(now.discountedRevenue / now.discountedOrders) : '—'}
          sub={full ? `${money((now.revenue - now.discountedRevenue) / full)} Without` : undefined}
        />
        <Stat label="Delivery Fees" value={money(now.deliveryFees)} sub="Not In Revenue" delta={change(now.deliveryFees, prev?.deliveryFees, hasPrev)} />
        <Stat label="Payment Fees" value={money(now.paymentFees)} sub="Not In Revenue" delta={change(now.paymentFees, prev?.paymentFees, hasPrev)} />
        {other > 0.005 && <Stat label="Other Discounts" value={money(other)} sub={ofRevenue(other)} />}
      </div>
    </Panel>
  );
}
