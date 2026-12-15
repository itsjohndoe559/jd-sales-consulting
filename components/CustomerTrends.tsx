'use client';

// CUSTOMER ADMIN > TRENDS. Every number here comes from the order rows the
// page loads (lib/customerTrends.ts) and the math in lib/trendsMath.ts.
// Profit uses each item's current cost; items with no cost are left out.

import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from '@/lib/format';
import type { TrendOrder } from '@/lib/customerTrends';
import { TIER_LABELS } from '@/lib/tiers';
import {
  DEFAULT_GROUP,
  GROUPS,
  GROUPS_FOR,
  RANGES,
  WEEKDAYS,
  WEEKDAYS_LONG,
  bucketKey,
  bucketList,
  daysBetween,
  hourLabel,
  md,
  median,
  minutesBetween,
  prepare,
  previousDates,
  rangeDates,
  sum,
  tierKey,
  totals,
  type Group,
  type Range,
  type TOrder,
  type TierKey,
  type Totals,
} from '@/lib/trendsMath';

// Chart colors (validated on the #16181C card surface).
const C = {
  revenue: '#C8202F', // brand red, single series
  profit: '#1FAE74', // brand green, single series
  newCust: '#338ced', // blue
  returning: '#e76624', // orange
  grid: '#2A2D33',
  axis: '#8A93A0',
};
const HEAT = ['#1d2230', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#b6d5f8'];

export const TIER_CHIP: Record<TierKey, string> = {
  vip: 'bg-[#F5C542]/15 text-[#F5C542] border-[#F5C542]/50',
  regular: 'bg-jdgreen/15 text-jdgreen border-jdgreen/50',
  new: 'bg-sky-500/15 text-sky-400 border-sky-500/50',
  not_verified: 'bg-jdred/15 text-jdred border-jdred/50',
  none: 'bg-white/5 text-slate border-line',
  guest: 'bg-white/5 text-slate border-line',
};
const TIER_BAR: Record<TierKey, string> = {
  vip: '#F5C542',
  regular: '#1FAE74',
  none: '#8A93A0',
  new: '#38BDF8',
  not_verified: '#C8202F',
  guest: '#4B5563',
};
const TIER_NAME: Record<TierKey, string> = { ...TIER_LABELS, none: 'NO TIER', guest: 'NO ACCOUNT' };

type Metric = 'revenue' | 'profit' | 'orders' | 'customers' | 'avg' | 'units';
const METRICS: { key: Metric; label: string; money: boolean }[] = [
  { key: 'revenue', label: 'Revenue', money: true },
  { key: 'profit', label: 'Profit', money: true },
  { key: 'orders', label: 'Orders', money: false },
  { key: 'customers', label: 'Customers', money: false },
  { key: 'avg', label: 'Avg Order', money: true },
  { key: 'units', label: 'Items Sold', money: false },
];
type TierFilter = 'all' | 'vip' | 'regular' | 'new';
const TIER_FILTERS: { key: TierFilter; label: string }[] = [
  { key: 'all', label: 'All Customers' },
  { key: 'vip', label: 'VIP' },
  { key: 'regular', label: 'Regular' },
  { key: 'new', label: 'New' },
];

const tooltipStyle = {
  contentStyle: { background: '#16181C', border: '1px solid #2A2D33', borderRadius: 8, color: '#EDEEF0', fontSize: 12 },
  labelStyle: { color: '#EDEEF0', fontWeight: 700 },
  itemStyle: { color: '#EDEEF0' },
  cursor: { fill: 'rgba(255,255,255,0.05)' },
};

const pct = (n: number) => `${Math.round(n * 100)}%`;
const shortMoney = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(1)}K` : `$${Math.round(n)}`);
function duration(min: number | null) {
  if (min === null) return '—';
  if (min < 60) return `${Math.round(min)} Min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h}H ${m}M` : `${h}H`;
}

export default function CustomerTrends({ orders: raw }: { orders: TrendOrder[] }) {
  const all = useMemo(() => prepare(raw), [raw]);
  const earliest = all[0]?.date ?? null;

  const [range, setRange] = useState<Range>('30d');
  const [group, setGroup] = useState<Group>(DEFAULT_GROUP['30d']);
  const [metric, setMetric] = useState<Metric>('revenue');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [heatMetric, setHeatMetric] = useState<'orders' | 'revenue'>('orders');

  function pickRange(r: Range) {
    setRange(r);
    if (!GROUPS_FOR[r].includes(group)) setGroup(DEFAULT_GROUP[r]);
  }

  const scoped = useMemo(
    () => (tierFilter === 'all' ? all : all.filter((o) => o.tier === tierFilter)),
    [all, tierFilter]
  );
  const { start, end } = rangeDates(range, earliest);
  const prevWin = range === 'all' ? null : previousDates(start, end);

  const inRange = useMemo(() => scoped.filter((o) => o.date >= start && o.date <= end), [scoped, start, end]);
  const live = useMemo(() => inRange.filter((o) => o.live), [inRange]);
  const now = useMemo(() => totals(inRange), [inRange]);
  const prev = useMemo(
    () => (prevWin ? totals(scoped.filter((o) => o.date >= prevWin.start && o.date <= prevWin.end)) : null),
    [scoped, prevWin?.start, prevWin?.end] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // ---- over time ----
  const series = useMemo(() => {
    const buckets = bucketList(start, end, group);
    const byKey = new Map(
      buckets.map((b) => [
        b.key,
        { ...b, revenue: 0, profit: 0, orders: 0, units: 0, newRev: 0, retRev: 0, cust: new Set<string>() },
      ])
    );
    for (const o of live) {
      const b = byKey.get(bucketKey(o, group));
      if (!b) continue;
      b.revenue += o.itemsTotal;
      b.profit += o.profit;
      b.orders += 1;
      b.units += o.items.reduce((s, i) => s + i.qty, 0);
      if (o.firstForCustomer) b.newRev += o.itemsTotal;
      else b.retRev += o.itemsTotal;
      b.cust.add(o.customerKey);
    }
    return buckets.map((x) => {
      const b = byKey.get(x.key)!;
      return {
        label: b.label,
        revenue: round(b.revenue),
        profit: round(b.profit),
        orders: b.orders,
        customers: b.cust.size,
        avg: b.orders ? round(b.revenue / b.orders) : 0,
        units: b.units,
        newRev: round(b.newRev),
        retRev: round(b.retRev),
      };
    });
  }, [live, start, end, group]);

  // ---- when they order ----
  const heat = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ orders: 0, revenue: 0 })));
    for (const o of live) {
      grid[o.weekday][o.hour].orders += 1;
      grid[o.weekday][o.hour].revenue += o.itemsTotal;
    }
    return grid;
  }, [live]);
  const byHour = useMemo(
    () =>
      Array.from({ length: 24 }, (_, h) => {
        const rows = live.filter((o) => o.hour === h);
        const rev = sum(rows, (o) => o.itemsTotal);
        return { label: hourLabel(h), orders: rows.length, revenue: round(rev), avg: rows.length ? round(rev / rows.length) : 0 };
      }),
    [live]
  );
  const byWeekday = useMemo(
    () =>
      WEEKDAYS.map((label, d) => {
        const rows = live.filter((o) => o.weekday === d);
        const rev = sum(rows, (o) => o.itemsTotal);
        return { label, orders: rows.length, revenue: round(rev), avg: rows.length ? round(rev / rows.length) : 0 };
      }),
    [live]
  );

  // ---- people ----
  const customers = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; tier: TierKey; orders: number; revenue: number; profit: number; costed: number; fees: number; last: string; ratingSum: number; ratings: number }
    >();
    for (const o of live) {
      const c =
        map.get(o.customerKey) ??
        { key: o.customerKey, name: o.customerName, tier: tierKey(o), orders: 0, revenue: 0, profit: 0, costed: 0, fees: 0, last: o.createdAt, ratingSum: 0, ratings: 0 };
      c.orders += 1;
      c.revenue += o.itemsTotal;
      c.profit += o.profit;
      c.costed += o.costedRevenue;
      c.fees += o.deliveryFee + o.paymentFee;
      if (o.createdAt > c.last) c.last = o.createdAt;
      if (o.rating !== null) {
        c.ratingSum += o.rating;
        c.ratings += 1;
      }
      map.set(o.customerKey, c);
    }
    return Array.from(map.values()).sort((a, b) => b.profit - a.profit || b.revenue - a.revenue);
  }, [live]);

  const tiers = useMemo(() => {
    const order: TierKey[] = ['vip', 'regular', 'none', 'new', 'guest'];
    const rows = order.map((t) => {
      const os = live.filter((o) => tierKey(o) === t);
      return {
        tier: t,
        customers: new Set(os.map((o) => o.customerKey)).size,
        orders: os.length,
        revenue: sum(os, (o) => o.itemsTotal),
        profit: sum(os, (o) => o.profit),
      };
    });
    return rows.filter((r) => r.orders > 0);
  }, [live]);

  // ---- items ----
  const items = useMemo(() => {
    const map = new Map<string, { tag: string; units: number; revenue: number; profit: number; costed: number; buyers: Map<string, number>; hasCost: boolean }>();
    for (const o of live) {
      for (const i of o.items) {
        const r = map.get(i.sku) ?? { tag: i.tag, units: 0, revenue: 0, profit: 0, costed: 0, buyers: new Map(), hasCost: false };
        r.units += i.qty;
        r.revenue += i.revenue;
        if (i.cost != null) {
          r.profit += i.revenue - i.cost;
          r.costed += i.revenue;
          r.hasCost = true;
        }
        r.buyers.set(o.customerKey, (r.buyers.get(o.customerKey) ?? 0) + 1);
        map.set(i.sku, r);
      }
    }
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        buyerCount: r.buyers.size,
        repeatBuyers: Array.from(r.buyers.values()).filter((n) => n >= 2).length,
      }))
      .sort((a, b) => b.profit - a.profit || b.revenue - a.revenue);
  }, [live]);

  // ---- cities + payments ----
  const cities = useMemo(() => {
    const map = new Map<string, { city: string; orders: number; revenue: number; profit: number; fees: number; cust: Set<string> }>();
    for (const o of live) {
      const r = map.get(o.city) ?? { city: o.city, orders: 0, revenue: 0, profit: 0, fees: 0, cust: new Set<string>() };
      r.orders += 1;
      r.revenue += o.itemsTotal;
      r.profit += o.profit;
      r.fees += o.deliveryFee;
      r.cust.add(o.customerKey);
      map.set(o.city, r);
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [live]);
  const payments = useMemo(() => {
    const map = new Map<string, { method: string; orders: number; revenue: number }>();
    for (const o of live) {
      const r = map.get(o.payment) ?? { method: o.payment, orders: 0, revenue: 0 };
      r.orders += 1;
      r.revenue += o.itemsTotal;
      map.set(o.payment, r);
    }
    return Array.from(map.values()).sort((a, b) => b.orders - a.orders);
  }, [live]);

  // ---- loyalty (lifetime, for customers active in this window) ----
  const loyalty = useMemo(() => {
    const liveAll = scoped.filter((o) => o.live);
    const byCust = new Map<string, TOrder[]>();
    for (const o of liveAll) byCust.set(o.customerKey, [...(byCust.get(o.customerKey) ?? []), o]);
    const active = new Set(live.map((o) => o.customerKey));
    const buckets = [0, 0, 0, 0, 0]; // 1,2,3,4,5+
    const gaps: number[] = [];
    let eligible = 0;
    let cameBack = 0;
    const today = rangeDates('today', null).end;
    for (const [key, os] of Array.from(byCust)) {
      if (active.has(key)) buckets[Math.min(os.length, 5) - 1] += 1;
      for (let i = 1; i < os.length; i++) gaps.push(daysBetween(os[i - 1].date, os[i].date));
      // first order at least 30 days ago: did they order again within 30 days?
      if (daysBetween(os[0].date, today) >= 30) {
        eligible += 1;
        if (os[1] && daysBetween(os[0].date, os[1].date) <= 30) cameBack += 1;
      }
    }
    return {
      dist: ['1', '2', '3', '4', '5+'].map((label, i) => ({ label: `${label} Order${label === '1' ? '' : 's'}`, customers: buckets[i] })),
      gapDays: median(gaps),
      cameBackRate: eligible ? cameBack / eligible : null,
      eligible,
    };
  }, [scoped, live]);

  // ---- speed ----
  const speed = useMemo(() => {
    const m = (f: (o: TOrder) => number | null) => median(live.map(f).filter((x): x is number => x !== null));
    return {
      accept: m((o) => minutesBetween(o.createdAt, o.acceptedAt)),
      leave: m((o) => minutesBetween(o.acceptedAt, o.onTheWayAt)),
      drive: m((o) => minutesBetween(o.onTheWayAt, o.deliveredAt)),
      total: m((o) => minutesBetween(o.createdAt, o.deliveredAt)),
    };
  }, [live]);

  // ---- highlights ----
  const highlights = useMemo(() => {
    const dayMap = new Map<string, { revenue: number; orders: number }>();
    for (const o of live) {
      const d = dayMap.get(o.date) ?? { revenue: 0, orders: 0 };
      d.revenue += o.itemsTotal;
      d.orders += 1;
      dayMap.set(o.date, d);
    }
    const bestDay = Array.from(dayMap).sort((a, b) => b[1].revenue - a[1].revenue)[0];
    const biggest = [...live].sort((a, b) => b.itemsTotal - a.itemsTotal)[0];
    let peak = { d: -1, h: -1, n: 0 };
    heat.forEach((row, d) => row.forEach((c, h) => c.orders > peak.n && (peak = { d, h, n: c.orders })));
    const bestWeekday = [...byWeekday].sort((a, b) => b.revenue - a.revenue)[0];
    const topItem = [...items].sort((a, b) => b.units - a.units)[0];
    const topCustomer = [...customers].sort((a, b) => b.revenue - a.revenue)[0];
    // longest run of back-to-back days with at least one order
    const days = Array.from(dayMap.keys()).sort();
    let streak = 0;
    let run = 0;
    days.forEach((d, i) => {
      run = i > 0 && daysBetween(days[i - 1], d) === 1 ? run + 1 : 1;
      streak = Math.max(streak, run);
    });
    return { bestDay, biggest, peak, bestWeekday, topItem, topCustomer, streak };
  }, [live, heat, byWeekday, items, customers]);

  const margin = now.costedRevenue ? now.profit / now.costedRevenue : null;
  const prevMargin = prev && prev.costedRevenue ? prev.profit / prev.costedRevenue : null;
  const costCoverage = now.revenue ? now.costedRevenue / now.revenue : 1;
  const metricDef = METRICS.find((m) => m.key === metric)!;
  const rangeLabel = range === 'today' ? 'Today' : `${md(start)} - ${md(end)}`;

  return (
    <div className="flex flex-col gap-4">
      {/* Controls */}
      <div className="card p-3 flex flex-col gap-2.5 md:sticky md:top-0 z-10 bg-[#16181C]/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <Seg options={RANGES.map((r) => ({ key: r.key, label: r.label }))} value={range} onChange={(k) => pickRange(k as Range)} />
          <Seg
            options={GROUPS.map((g) => ({ key: g.key, label: g.label, disabled: !GROUPS_FOR[range].includes(g.key) }))}
            value={group}
            onChange={(k) => setGroup(k as Group)}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Seg options={TIER_FILTERS} value={tierFilter} onChange={(k) => setTierFilter(k as TierFilter)} />
          <span className="text-xs text-slate">
            {rangeLabel}
            {prevWin && <> · vs {md(prevWin.start)} - {md(prevWin.end)}</>}
          </span>
        </div>
      </div>

      {/* KPI tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Revenue" value={money(now.revenue)} now={now.revenue} prev={prev?.revenue} />
        <Kpi
          label="Profit"
          value={money(now.profit)}
          now={now.profit}
          prev={prev?.profit}
          sub={margin !== null ? `${pct(margin)} Margin` : 'No Costs Entered'}
        />
        <Kpi label="Orders" value={String(now.orders)} now={now.orders} prev={prev?.orders} sub={`${now.units} Items Sold`} />
        <Kpi
          label="Avg Order"
          value={money(now.orders ? now.revenue / now.orders : 0)}
          now={now.orders ? now.revenue / now.orders : 0}
          prev={prev && prev.orders ? prev.revenue / prev.orders : undefined}
        />
        <Kpi label="Customers" value={String(now.customers)} now={now.customers} prev={prev?.customers} sub={`${now.newCustomers} New`} />
        <Kpi
          label="Returning Revenue"
          value={now.revenue ? pct(now.returningRevenue / now.revenue) : '—'}
          now={now.revenue ? now.returningRevenue / now.revenue : 0}
          prev={prev && prev.revenue ? prev.returningRevenue / prev.revenue : undefined}
          sub={`${money(now.returningRevenue)} From Repeat Buyers`}
          points
        />
        <Kpi label="Delivery + Fees" value={money(now.fees)} now={now.fees} prev={prev?.fees} sub={`${money(now.discount)} In Discounts Given`} />
        <Kpi
          label="Cancel Rate"
          value={now.placed ? pct(now.cancelled / now.placed) : '—'}
          now={now.placed ? now.cancelled / now.placed : 0}
          prev={prev && prev.placed ? prev.cancelled / prev.placed : undefined}
          sub={`${now.cancelled} Cancelled · ${now.notVerified} Not Verified`}
          lowerIsBetter
          points
        />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Typical Delivery" value={duration(now.deliveryMinutes)} now={now.deliveryMinutes ?? 0} prev={prev?.deliveryMinutes ?? undefined} sub="Order Placed To Delivered" lowerIsBetter />
        <Kpi label="Rating" value={now.rating !== null ? `${now.rating.toFixed(1)} ★` : '—'} sub={`${now.ratings} Review${now.ratings === 1 ? '' : 's'}`} />
        <Kpi label="Margin" value={margin !== null ? pct(margin) : '—'} now={margin ?? 0} prev={prevMargin ?? undefined} points sub="Profit / Revenue" />
        <Kpi
          label="Per Customer"
          value={money(now.customers ? now.revenue / now.customers : 0)}
          sub={`${(now.customers ? now.orders / now.customers : 0).toFixed(1)} Orders Each`}
        />
      </div>

      {/* Highlights */}
      <Card title="Highlights">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Hl label="Best Day" value={highlights.bestDay ? money(highlights.bestDay[1].revenue) : '—'} sub={highlights.bestDay ? `${WEEKDAYS[weekdayFromDate(highlights.bestDay[0])]} ${md(highlights.bestDay[0])} · ${highlights.bestDay[1].orders} Orders` : ''} />
          <Hl label="Biggest Order" value={highlights.biggest ? money(highlights.biggest.itemsTotal) : '—'} sub={highlights.biggest ? `#${highlights.biggest.number} · ${titleCase(highlights.biggest.customerName)}` : ''} />
          <Hl label="Peak Hour" value={highlights.peak.n ? `${WEEKDAYS[highlights.peak.d]} ${hourLabel(highlights.peak.h)}` : '—'} sub={highlights.peak.n ? `${highlights.peak.n} Orders` : ''} />
          <Hl label="Best Day Of Week" value={highlights.bestWeekday?.revenue ? WEEKDAYS_LONG[WEEKDAYS.indexOf(highlights.bestWeekday.label)] : '—'} sub={highlights.bestWeekday?.revenue ? `${money(highlights.bestWeekday.revenue)} · ${highlights.bestWeekday.orders} Orders` : ''} />
          <Hl label="Hottest Item" value={highlights.topItem?.tag ?? '—'} sub={highlights.topItem ? `${highlights.topItem.units} Sold` : ''} />
          <Hl label="Top Customer" value={highlights.topCustomer ? titleCase(highlights.topCustomer.name) : '—'} sub={highlights.topCustomer ? `${money(highlights.topCustomer.revenue)} · ${highlights.topCustomer.orders} Orders` : ''} />
          <Hl label="Order Streak" value={highlights.streak ? `${highlights.streak} Day${highlights.streak === 1 ? '' : 's'}` : '—'} sub="Days In A Row With Orders" />
          <Hl label="Repeat Within 30 Days" value={loyalty.cameBackRate !== null ? pct(loyalty.cameBackRate) : '—'} sub={loyalty.eligible ? `Of ${loyalty.eligible} Customers (All Time)` : 'Not Enough History'} />
        </div>
      </Card>

      {/* Over time */}
      <Card
        title={`${metricDef.label} ${GROUPS.find((g) => g.key === group)!.label}`}
        right={<Seg small options={METRICS} value={metric} onChange={(k) => setMetric(k as Metric)} />}
      >
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={series} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
            <YAxis tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={(v) => (metricDef.money ? shortMoney(v) : String(v))} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => [metricDef.money ? money(v) : v, metricDef.label]} />
            <Bar dataKey={metric} fill={metric === 'profit' ? C.profit : C.revenue} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {/* New vs returning */}
      <Card title="New vs Returning Revenue">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={series} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
            <YAxis tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} tickFormatter={shortMoney} />
            <Tooltip {...tooltipStyle} formatter={(v: number, name: string) => [money(v), name]} />
            <Legend wrapperStyle={{ fontSize: 12, color: C.axis }} iconType="circle" iconSize={8} />
            <Bar dataKey="newRev" name="First Order" stackId="a" fill={C.newCust} stroke="#16181C" strokeWidth={1} maxBarSize={36} />
            <Bar dataKey="retRev" name="Returning" stackId="a" fill={C.returning} stroke="#16181C" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {/* Heatmap */}
      <Card
        title="When They Order"
        right={
          <Seg
            small
            options={[
              { key: 'orders', label: 'Orders' },
              { key: 'revenue', label: 'Revenue' },
            ]}
            value={heatMetric}
            onChange={(k) => setHeatMetric(k as 'orders' | 'revenue')}
          />
        }
      >
        <Heatmap grid={heat} metric={heatMetric} />
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="By Hour">
          <SmallBars data={byHour} />
        </Card>
        <Card title="By Day Of Week">
          <SmallBars data={byWeekday} />
        </Card>
      </div>

      {/* Tiers */}
      <Card title="Revenue By Tier">
        {tiers.length === 0 ? (
          <Empty />
        ) : (
          <>
            <div className="flex h-3 rounded-full overflow-hidden gap-[2px] mb-3" aria-hidden="true">
              {tiers.map((t) => (
                <div
                  key={t.tier}
                  title={`${TIER_NAME[t.tier]}: ${pct(t.revenue / (now.revenue || 1))}`}
                  style={{ width: `${(t.revenue / (now.revenue || 1)) * 100}%`, minWidth: 4, background: TIER_BAR[t.tier] }}
                />
              ))}
            </div>
            <Table
              head={['Tier', 'Customers', 'Orders', 'Revenue', 'Share', 'Profit', 'Per Customer']}
              rows={tiers.map((t) => [
                <TierChip key="t" tier={t.tier} />,
                t.customers,
                t.orders,
                money(t.revenue),
                pct(t.revenue / (now.revenue || 1)),
                money(t.profit),
                money(t.customers ? t.revenue / t.customers : 0),
              ])}
            />
          </>
        )}
      </Card>

      {/* Customers by profit */}
      <Card title="Most Profitable Customers">
        {customers.length === 0 ? (
          <Empty />
        ) : (
          <Table
            head={['#', 'Customer', 'Orders', 'Revenue', 'Profit', 'Margin', 'Fees Paid', 'Avg Order', 'Rating']}
            rows={customers.slice(0, 20).map((c, i) => [
              i + 1,
              <span key="n" className="flex items-center gap-2 min-w-0">
                <span className="truncate font-semibold">{titleCase(c.name)}</span>
                {c.tier !== 'none' && <TierChip tier={c.tier} />}
              </span>,
              c.orders,
              money(c.revenue),
              <span key="p" className="text-jdgreen font-semibold">{money(c.profit)}</span>,
              c.costed ? pct(c.profit / c.costed) : '—',
              money(c.fees),
              money(c.revenue / c.orders),
              c.ratings ? `${(c.ratingSum / c.ratings).toFixed(1)} ★` : '—',
            ])}
          />
        )}
      </Card>

      {/* Items */}
      <Card title="Items">
        {items.length === 0 ? (
          <Empty />
        ) : (
          <Table
            head={['Item', 'Sold', 'Revenue', 'Profit', 'Margin', 'Buyers', 'Rebuy Rate']}
            rows={items.map((r) => [
              <span key="t" className="font-semibold">{r.tag}</span>,
              r.units,
              money(r.revenue),
              r.hasCost ? <span key="p" className="text-jdgreen">{money(r.profit)}</span> : <span key="p" className="text-slate">No Cost</span>,
              r.costed ? pct(r.profit / r.costed) : '—',
              r.buyerCount,
              r.buyerCount ? pct(r.repeatBuyers / r.buyerCount) : '—',
            ])}
          />
        )}
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Cities">
          {cities.length === 0 ? (
            <Empty />
          ) : (
            <Table
              head={['City', 'Orders', 'Customers', 'Revenue', 'Profit', 'Delivery Fees']}
              rows={cities.map((c) => [c.city, c.orders, c.cust.size, money(c.revenue), money(c.profit), money(c.fees)])}
            />
          )}
        </Card>
        <Card title="How They Pay">
          {payments.length === 0 ? (
            <Empty />
          ) : (
            <div className="flex flex-col gap-2.5">
              {payments.map((p) => (
                <div key={p.method} className="flex items-center gap-3 text-sm">
                  <span className="w-20 shrink-0">{p.method}</span>
                  <div className="flex-1 h-2 rounded-full bg-paper overflow-hidden">
                    <div className="h-full rounded-full bg-jdgreen" style={{ width: `${(p.orders / (now.orders || 1)) * 100}%` }} />
                  </div>
                  <span className="tabular text-slate w-32 text-right shrink-0">
                    {p.orders} · {pct(p.orders / (now.orders || 1))} · {shortMoney(p.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Loyalty">
          <div className="grid grid-cols-2 gap-2 mb-3">
            <Hl label="Typical Time Between Orders" value={loyalty.gapDays !== null ? `${Math.round(loyalty.gapDays)} Days` : '—'} sub="Repeat Customers, All Time" />
            <Hl label="Repeat Within 30 Days" value={loyalty.cameBackRate !== null ? pct(loyalty.cameBackRate) : '—'} sub="After Their First Order" />
          </div>
          <div className="text-[10px] tracking-widest text-slate uppercase mb-1">Lifetime Orders (Customers Active In Range)</div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={loyalty.dist} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip {...tooltipStyle} formatter={(v: number) => [v, 'Customers']} />
              <Bar dataKey="customers" fill={C.revenue} radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Delivery Speed (Typical)">
          <div className="grid grid-cols-2 gap-2">
            <Hl label="Placed To Accepted" value={duration(speed.accept)} />
            <Hl label="Accepted To On The Way" value={duration(speed.leave)} />
            <Hl label="On The Way To Delivered" value={duration(speed.drive)} />
            <Hl label="Placed To Delivered" value={duration(speed.total)} />
          </div>
          <p className="text-[11px] text-slate mt-3">Middle value of orders in range, so one slow night doesn&apos;t skew it.</p>
        </Card>
      </div>

      <p className="text-[11px] text-slate">
        Counts every order except cancelled (cancel rate counts all placed). Profit = what customers paid for items minus each item&apos;s current
        cost; items with no cost entered are left out
        {costCoverage < 0.999 ? ` (${pct(costCoverage)} of revenue in range has a cost)` : ''}. Delivery + payment fees are shown on their own,
        not in revenue. Tiers are each customer&apos;s current tier. Times are Pacific.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

function round(n: number) {
  return Math.round(n * 100) / 100;
}

function weekdayFromDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase()) || 'No Name';
}

export function TierChip({ tier }: { tier: TierKey }) {
  return (
    <span className={`text-[9px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full border whitespace-nowrap ${TIER_CHIP[tier]}`}>
      {TIER_NAME[tier]}
    </span>
  );
}

function Seg({
  options,
  value,
  onChange,
  small,
}: {
  options: { key: string; label: string; disabled?: boolean }[];
  value: string;
  onChange: (k: string) => void;
  small?: boolean;
}) {
  return (
    <div className={`flex gap-1 bg-paper rounded-full p-1 overflow-x-auto max-w-full ${small ? 'text-[11px]' : 'text-xs'}`}>
      {options.map((o) => (
        <button
          key={o.key}
          disabled={o.disabled}
          onClick={() => onChange(o.key)}
          className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-colors ${
            value === o.key ? 'bg-jdred text-white' : o.disabled ? 'text-slate/40 cursor-not-allowed' : 'text-slate hover:text-white'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Card({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-[11px] tracking-widest text-slate uppercase">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Kpi({
  label,
  value,
  sub,
  now,
  prev,
  lowerIsBetter,
  points,
}: {
  label: string;
  value: string;
  sub?: string;
  now?: number;
  prev?: number;
  lowerIsBetter?: boolean;
  /** Compare as percentage-point change (for rates) instead of % change. */
  points?: boolean;
}) {
  let delta: React.ReactNode = null;
  if (now !== undefined && prev !== undefined) {
    const diff = now - prev;
    const shown = points ? Math.round(diff * 100) : prev ? Math.round((diff / Math.abs(prev)) * 100) : null;
    if (shown !== null && Number.isFinite(shown)) {
      const good = lowerIsBetter ? diff < 0 : diff > 0;
      delta =
        shown === 0 ? (
          <span className="text-slate">Same As Before</span>
        ) : (
          <span className={good ? 'text-jdgreen' : 'text-jdred'}>
            {diff > 0 ? '▲' : '▼'} {Math.abs(shown)}
            {points ? ' pts' : '%'}
          </span>
        );
    } else if (prev === 0 && now > 0) {
      delta = <span className="text-jdgreen">▲ New</span>;
    }
  }
  return (
    <div className="card p-4">
      <div className="text-[11px] tracking-widest text-slate uppercase">{label}</div>
      <div className="text-2xl font-bold tabular mt-1 truncate">{value}</div>
      <div className="text-xs mt-1 flex flex-wrap gap-x-2">
        {delta}
        {sub && <span className="text-slate">{sub}</span>}
      </div>
    </div>
  );
}

function Hl({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-paper rounded-lg px-3 py-2.5 min-w-0">
      <div className="text-[10px] tracking-widest text-slate uppercase">{label}</div>
      <div className="font-bold truncate">{value}</div>
      {sub && <div className="text-xs text-slate truncate">{sub}</div>}
    </div>
  );
}

function Empty() {
  return <div className="text-sm text-slate py-4 text-center">No Orders In This Range</div>;
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[10px] tracking-widest text-slate uppercase">
            {head.map((h, i) => (
              <th key={h} className={`py-1.5 pr-3 font-normal whitespace-nowrap ${i === 0 || (i === 1 && head[0] === '#') ? 'text-left' : 'text-right'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td
                  key={j}
                  className={`py-2 pr-3 tabular whitespace-nowrap ${j === 0 || (j === 1 && head[0] === '#') ? 'text-left' : 'text-right'} ${
                    head[0] === '#' && j === 0 ? 'text-slate w-6' : ''
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SmallBars({ data }: { data: { label: string; orders: number; revenue: number; avg: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={{ fontSize: 10, fill: C.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          {...tooltipStyle}
          formatter={(v: number, _n: string, item: { payload?: { revenue: number; avg: number } }) => [
            `${v} Orders · ${money(item.payload?.revenue ?? 0)} · Avg ${money(item.payload?.avg ?? 0)}`,
            '',
          ]}
          separator=""
        />
        <Bar dataKey="orders" fill={C.revenue} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Heatmap({ grid, metric }: { grid: { orders: number; revenue: number }[][]; metric: 'orders' | 'revenue' }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const max = Math.max(0, ...grid.flat().map((c) => c[metric]));
  const color = (v: number) => (v <= 0 || max <= 0 ? HEAT[0] : HEAT[Math.min(HEAT.length - 1, 1 + Math.floor((v / max) * (HEAT.length - 1.001)))]);
  const cell = hover ? grid[hover.d][hover.h] : null;
  return (
    <div>
      <div className="overflow-x-auto">
        <div className="min-w-[560px]">
          <div className="grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-[2px]">
            {grid.map((row, d) => (
              <div key={d} className="contents">
                <div className="text-[10px] text-slate flex items-center">{WEEKDAYS[d]}</div>
                {row.map((c, h) => (
                  <div
                    key={h}
                    onMouseEnter={() => setHover({ d, h })}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => setHover({ d, h })}
                    title={`${WEEKDAYS_LONG[d]} ${hourLabel(h)}: ${c.orders} Orders · ${money(c.revenue)}`}
                    className={`aspect-square rounded-[3px] ${hover && hover.d === d && hover.h === h ? 'ring-2 ring-white' : ''}`}
                    style={{ background: color(c[metric]) }}
                  />
                ))}
              </div>
            ))}
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="text-[9px] text-slate text-center">
                {h % 3 === 0 ? hourLabel(h).replace('AM', 'a').replace('PM', 'p') : ''}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs">
        <span className="text-slate min-h-[1rem]">
          {hover && cell ? (
            <>
              <span className="text-white font-semibold">
                {WEEKDAYS_LONG[hover.d]} {hourLabel(hover.h)}
              </span>{' '}
              · {cell.orders} Orders · {money(cell.revenue)}
            </>
          ) : (
            'Hover Or Tap A Square'
          )}
        </span>
        <span className="flex items-center gap-1 text-slate">
          Less
          {HEAT.map((c) => (
            <span key={c} className="w-3 h-3 rounded-[3px] inline-block" style={{ background: c }} />
          ))}
          More
        </span>
      </div>
    </div>
  );
}
