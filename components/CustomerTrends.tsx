'use client';

// CUSTOMER ADMIN > TRENDS. Every number here comes from the order rows the
// page loads (lib/customerTrends.ts) and the math in lib/trendsMath.ts.
// Profit uses each item's current cost; items with no cost are left out.

import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { money } from '@/lib/format';
import type { TrendOrder } from '@/lib/customerTrends';
import { CancelReasonsPanel, ConcentrationPanel, DiscountsFeesPanel, OrderSizePanel, PerOrderTables, RepeatPanel } from './TrendsDepth';
import { CompareTable, WindowBar, WindowPicker, span } from './TrendsWindow';
import TierChip, { TIER_TITLE } from './TierChip';
import { Avatar, DeltaPill, Icon, MeterBar, Panel, PanelHeader, Segmented, Sparkline, type IconName } from './admin/ui';
import {
  DEFAULT_GROUP,
  GROUPS,
  GROUPS_FOR,
  RANGES,
  WEEKDAYS,
  WEEKDAYS_LONG,
  bucketKey,
  bucketList,
  change,
  daysBetween,
  defaultGroupForDays,
  groupsForDays,
  hourLabel,
  md,
  median,
  minutesBetween,
  points,
  prepare,
  presetFor,
  previousDates,
  rangeDates,
  sum,
  tierKey,
  totals,
  type Group,
  type Range,
  type Window,
  type TOrder,
  type TierKey,
} from '@/lib/trendsMath';

// Chart colors (validated on the dark card surface).
const C = {
  revenue: '#C8202F', // brand red, single series
  profit: '#1FAE74', // brand green, single series
  newCust: '#338ced', // blue
  returning: '#e76624', // orange
  prev: '#6b7280',
  grid: 'rgba(255,255,255,0.06)',
  axis: 'rgba(255,255,255,0.4)',
};
const HEAT = ['#1a1f2b', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#b6d5f8'];
const TIER_BAR: Record<TierKey, string> = {
  vip: '#F5C542',
  regular: '#1FAE74',
  none: '#8A93A0',
  new: '#38BDF8',
  not_verified: '#C8202F',
  guest: '#4B5563',
};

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
  { key: 'all', label: 'Everyone' },
  { key: 'vip', label: 'VIP' },
  { key: 'regular', label: 'Regular' },
  { key: 'new', label: 'New' },
];

const tip = {
  contentStyle: {
    background: '#1B1E23',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 12,
    color: '#EDEEF0',
    fontSize: 12,
    boxShadow: '0 12px 32px -8px rgba(0,0,0,.7)',
    padding: '8px 12px',
  },
  labelStyle: { color: 'rgba(255,255,255,0.6)', fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: '#EDEEF0', padding: 0 },
};

const pct = (n: number) => `${Math.round(n * 100)}%`;
const shortMoney = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(1)}K` : `$${Math.round(n)}`);
function duration(min: number | null) {
  if (min === null) return '—';
  if (min < 60) return `${Math.round(min)}m`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}
type Bucket = { label: string; revenue: number; profit: number; orders: number; customers: number; avg: number; units: number; newRev: number; retRev: number };

function buildSeries(orders: TOrder[], start: string, end: string, group: Group): Bucket[] {
  const buckets = bucketList(start, end, group);
  const byKey = new Map(buckets.map((b) => [b.key, { ...b, revenue: 0, profit: 0, orders: 0, units: 0, newRev: 0, retRev: 0, cust: new Set<string>() }]));
  for (const o of orders) {
    if (!o.live) continue;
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
}

export default function CustomerTrends({ orders: raw }: { orders: TrendOrder[] }) {
  const all = useMemo(() => prepare(raw), [raw]);
  const earliest = all[0]?.date ?? null;

  const [range, setRange] = useState<Range | 'custom'>('30d');
  const [custom, setCustom] = useState<Window | null>(null);
  /** 'main' = choosing the dates, 'compare' = choosing what they're compared to. */
  const [picking, setPicking] = useState<false | 'main' | 'compare'>(false);
  /** Hand-picked compare window (same length as the main one). null = the window right before. */
  const [compare, setCompare] = useState<Window | null>(null);
  const [group, setGroup] = useState<Group>(DEFAULT_GROUP['30d']);
  const [metric, setMetric] = useState<Metric>('revenue');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [heatMetric, setHeatMetric] = useState<'orders' | 'revenue'>('orders');

  function pickRange(r: Range) {
    setRange(r);
    if (!GROUPS_FOR[r].includes(group)) setGroup(DEFAULT_GROUP[r]);
  }
  /** Use hand-picked dates. Dates that equal a preset (last N days) go back to that preset. */
  function pickWindow(w: Window) {
    const preset = presetFor(w);
    if (preset) return pickRange(preset);
    const days = daysBetween(w.start, w.end) + 1;
    setCustom(w);
    setRange('custom');
    if (!groupsForDays(days).includes(group)) setGroup(defaultGroupForDays(days));
  }

  const scoped = useMemo(() => (tierFilter === 'all' ? all : all.filter((o) => o.tier === tierFilter)), [all, tierFilter]);
  const { start, end } = range === 'custom' ? custom! : rangeDates(range, earliest);
  const groupOptions = range === 'custom' ? groupsForDays(daysBetween(start, end) + 1) : GROUPS_FOR[range];
  const days = daysBetween(start, end) + 1;
  // A picked compare window only sticks while the main window keeps the same length.
  const cmpPicked = range !== 'all' && !!compare && daysBetween(compare.start, compare.end) + 1 === days;
  const prevWin = range === 'all' ? null : cmpPicked ? compare! : previousDates(start, end);
  const cmpLabel = cmpPicked && prevWin ? span(prevWin) : 'Previous';
  function pickCompare(w: Window | null) {
    const before = previousDates(start, end);
    setCompare(!w || (w.start === before.start && w.end === before.end) ? null : w);
  }

  const inRange = useMemo(() => scoped.filter((o) => o.date >= start && o.date <= end), [scoped, start, end]);
  const prevOrders = useMemo(
    () => (prevWin ? scoped.filter((o) => o.date >= prevWin.start && o.date <= prevWin.end) : []),
    [scoped, prevWin?.start, prevWin?.end] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const live = useMemo(() => inRange.filter((o) => o.live), [inRange]);
  const now = useMemo(() => totals(inRange), [inRange]);
  const prev = useMemo(() => (prevWin ? totals(prevOrders) : null), [prevOrders, prevWin?.start]); // eslint-disable-line react-hooks/exhaustive-deps
  // Only compare when the earlier window actually had orders (books started 9/8).
  const hasPrev = !!prev && prev.placed > 0;

  // ---- over time ----
  const series = useMemo(() => buildSeries(inRange, start, end, group), [inRange, start, end, group]);
  const prevSeries = useMemo(
    () => (prevWin && hasPrev ? buildSeries(prevOrders, prevWin.start, prevWin.end, group) : []),
    [prevOrders, prevWin?.start, prevWin?.end, hasPrev, group] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const chartData = useMemo(
    () => series.map((b, i) => ({ ...b, prev: prevSeries[i] ? prevSeries[i][metric] : undefined })),
    [series, prevSeries, metric]
  );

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
    return order
      .map((t) => {
        const os = live.filter((o) => tierKey(o) === t);
        return {
          tier: t,
          customers: new Set(os.map((o) => o.customerKey)).size,
          orders: os.length,
          revenue: sum(os, (o) => o.itemsTotal),
          profit: sum(os, (o) => o.profit),
        };
      })
      .filter((r) => r.orders > 0);
  }, [live]);

  // ---- items ----
  const items = useMemo(() => {
    const map = new Map<string, { sku: string; tag: string; units: number; revenue: number; profit: number; costed: number; buyers: Map<string, number>; hasCost: boolean }>();
    for (const o of live) {
      for (const i of o.items) {
        const r = map.get(i.sku) ?? { sku: i.sku, tag: i.tag, units: 0, revenue: 0, profit: 0, costed: 0, buyers: new Map(), hasCost: false };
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
      .map((r) => ({ ...r, buyerCount: r.buyers.size, repeatBuyers: Array.from(r.buyers.values()).filter((n) => n >= 2).length }))
      .sort((a, b) => b.profit - a.profit || b.revenue - a.revenue);
  }, [live]);

  /** Revenue per item / city: the last window (for ▲▼) and this window's buckets (for the mini lines). */
  const split = useMemo(() => {
    const keys = new Map(bucketList(start, end, group).map((b, i) => [b.key, i]));
    const prevItem = new Map<string, { tag: string; revenue: number }>();
    const prevCity = new Map<string, number>();
    const itemLine = new Map<string, number[]>();
    const cityLine = new Map<string, number[]>();
    const itemOrders = new Map<string, number>();
    const add = (m: Map<string, number[]>, k: string, i: number | undefined, v: number) => {
      if (i === undefined) return;
      if (!m.has(k)) m.set(k, Array(keys.size).fill(0));
      m.get(k)![i] += v;
    };
    for (const o of prevOrders) {
      if (!o.live) continue;
      prevCity.set(o.city, (prevCity.get(o.city) ?? 0) + o.itemsTotal);
      for (const i of o.items) prevItem.set(i.sku, { tag: i.tag, revenue: (prevItem.get(i.sku)?.revenue ?? 0) + i.revenue });
    }
    for (const o of live) {
      const b = keys.get(bucketKey(o, group));
      add(cityLine, o.city, b, o.itemsTotal);
      for (const i of o.items) add(itemLine, i.sku, b, i.revenue);
      new Set(o.items.map((i) => i.sku)).forEach((sku) => itemOrders.set(sku, (itemOrders.get(sku) ?? 0) + 1));
    }
    const stopped = Array.from(prevItem)
      .filter(([sku]) => !itemOrders.has(sku))
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .map(([, v]) => v.tag);
    return { prevItem, prevCity, itemLine, cityLine, itemOrders, stopped };
  }, [live, prevOrders, start, end, group]);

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

  const allLive = useMemo(() => scoped.filter((o) => o.live), [scoped]);
  const prevLive = useMemo(() => prevOrders.filter((o) => o.live), [prevOrders]);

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
  const avgNow = now.orders ? now.revenue / now.orders : 0;
  const avgPrev = prev && prev.orders ? prev.revenue / prev.orders : undefined;
  const metricTotals: Record<Metric, { value: string; delta: number | 'new' | null }> = {
    revenue: { value: money(now.revenue), delta: change(now.revenue, prev?.revenue, hasPrev) },
    profit: { value: money(now.profit), delta: change(now.profit, prev?.profit, hasPrev) },
    orders: { value: String(now.orders), delta: change(now.orders, prev?.orders, hasPrev) },
    customers: { value: String(now.customers), delta: change(now.customers, prev?.customers, hasPrev) },
    avg: { value: money(avgNow), delta: change(avgNow, avgPrev, hasPrev) },
    units: { value: String(now.units), delta: change(now.units, prev?.units, hasPrev) },
  };
  const returningShare = now.revenue ? now.returningRevenue / now.revenue : 0;
  const metricColor = metric === 'profit' ? C.profit : C.revenue;
  const maxProfit = Math.max(1, ...customers.map((c) => c.profit));
  const maxItemRevenue = Math.max(1, ...items.map((i) => i.revenue));
  const maxCityRevenue = Math.max(1, ...cities.map((c) => c.revenue));

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 md:sticky md:top-[57px] z-20 -mx-1 px-1 py-2 bg-[#0E1013]/85 backdrop-blur-md">
        <Segmented
          options={[...RANGES.map((r) => ({ key: r.key as Range | 'custom', label: r.label })), { key: 'custom' as const, label: 'Custom' }]}
          value={range}
          onChange={(r) => (r === 'custom' ? setPicking('main') : pickRange(r))}
        />
        <div className="flex flex-wrap gap-2.5">
          <Segmented
            size="sm"
            options={GROUPS.map((g) => ({ key: g.key, label: g.label, disabled: !groupOptions.includes(g.key) }))}
            value={group}
            onChange={setGroup}
          />
          <Segmented size="sm" options={TIER_FILTERS} value={tierFilter} onChange={setTierFilter} />
        </div>
        <WindowBar
          range={range}
          start={start}
          end={end}
          cmp={prevWin}
          cmpHasOrders={hasPrev}
          cmpPicked={cmpPicked}
          firstOrder={earliest}
          onPick={pickWindow}
          onCompare={pickCompare}
          onOpen={() => setPicking('main')}
          onOpenCompare={() => setPicking('compare')}
        />
      </div>
      {picking && (
        <WindowPicker
          key={picking}
          start={picking === 'compare' && prevWin ? prevWin.start : start}
          end={picking === 'compare' && prevWin ? prevWin.end : end}
          all={range === 'all'}
          compareFor={picking === 'compare' ? { start, end } : undefined}
          onClose={() => setPicking(false)}
          onApply={(w) => {
            if (picking === 'compare') pickCompare(w);
            else pickWindow(w);
            setPicking(false);
          }}
        />
      )}

      {/* Metrics bar + main chart */}
      <Panel pad={false} className="overflow-hidden">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border-b border-white/[0.06]">
          {METRICS.map((m, i) => {
            const on = m.key === metric;
            return (
              <button
                key={m.key}
                onClick={() => setMetric(m.key)}
                className={`relative text-left px-4 py-4 transition-colors border-white/[0.06] ${metricCellBorders(i)} ${on ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'}`}
              >
                {on && <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: m.key === 'profit' ? C.profit : C.revenue }} />}
                <div className={`text-xs font-medium ${on ? 'text-white/80' : 'text-white/45'}`}>{m.label}</div>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="text-xl font-semibold tabular tracking-tight">{metricTotals[m.key].value}</span>
                  <DeltaPill value={metricTotals[m.key].delta} />
                </div>
                <div className="mt-2 opacity-90">
                  <Sparkline values={series.map((b) => b[m.key])} color={m.key === 'profit' ? C.profit : on ? C.revenue : '#8A93A0'} height={26} />
                </div>
              </button>
            );
          })}
        </div>
        <div className="px-3 pt-5 pb-3 md:px-5">
          <div className="flex items-center justify-between gap-3 mb-3 px-2">
            <div className="text-sm font-semibold">
              {metricDef.label} <span className="text-white/40 font-normal">· {GROUPS.find((g) => g.key === group)!.label}</span>
            </div>
            <div className="flex items-center gap-4 text-xs text-white/50">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 rounded-full" style={{ background: metricColor }} /> This Period
              </span>
              {prevSeries.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t border-dashed" style={{ borderColor: C.prev }} /> {cmpLabel}
                </span>
              )}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={metricColor} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={metricColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
              <YAxis
                tick={{ fontSize: 11, fill: C.axis }}
                axisLine={false}
                tickLine={false}
                width={48}
                allowDecimals={false}
                tickFormatter={(v) => (metricDef.money ? shortMoney(v) : String(v))}
              />
              <Tooltip
                {...tip}
                cursor={{ stroke: 'rgba(255,255,255,0.25)', strokeWidth: 1 }}
                formatter={(v: number, name: string) => [metricDef.money ? money(v) : v, name === 'prev' ? cmpLabel : metricDef.label]}
              />
              {prevSeries.length > 0 && <Line type="monotone" dataKey="prev" stroke={C.prev} strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} />}
              <Area
                type="monotone"
                dataKey={metric}
                stroke={metricColor}
                strokeWidth={2.2}
                fill="url(#trendFill)"
                dot={false}
                activeDot={{ r: 4, stroke: '#121417', strokeWidth: 2, fill: metricColor }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {cmpPicked && prevWin && prev && (
        <CompareTable now={now} prev={prev} nowLive={live} prevLive={prevOrders.filter((o) => o.live)} win={{ start, end }} cmp={prevWin} hasOrders={hasPrev} />
      )}

      {/* At a glance */}
      <Panel pad={false}>
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <Glance i={0} icon="repeat" label="Returning Revenue" value={now.revenue ? pct(returningShare) : '—'} sub={`${money(now.returningRevenue)} From Repeat Buyers`} delta={points(returningShare, prev && prev.revenue ? prev.returningRevenue / prev.revenue : undefined, hasPrev)} pts />
          <Glance i={1} icon="dollar" label="Margin" value={margin !== null ? pct(margin) : '—'} sub={margin !== null ? `${money(now.profit)} Profit` : 'Add Costs On Inventory'} delta={margin !== null ? points(margin, prevMargin ?? undefined, hasPrev && prevMargin !== null) : null} pts />
          <Glance i={2} icon="users" label="Per Customer" value={money(now.customers ? now.revenue / now.customers : 0)} sub={`${(now.customers ? now.orders / now.customers : 0).toFixed(1)} Orders Each · ${now.newCustomers} New`} delta={now.customers && prev?.customers ? change(now.revenue / now.customers, prev.revenue / prev.customers, hasPrev) : null} />
          <Glance i={3} icon="truck" label="Delivery + Fees" value={money(now.fees)} sub={`${money(now.discount)} In Discounts Given`} delta={change(now.fees, prev?.fees, hasPrev)} />
          <Glance i={4} icon="clock" label="Typical Delivery" value={duration(now.deliveryMinutes)} sub="Placed To Delivered" delta={now.deliveryMinutes !== null && prev?.deliveryMinutes != null ? change(now.deliveryMinutes, prev.deliveryMinutes, hasPrev) : null} lowerIsBetter />
          <Glance i={5} icon="xCircle" label="Cancel Rate" value={now.placed ? pct(now.cancelled / now.placed) : '—'} sub={`${now.cancelled} Cancelled · ${now.notVerified} Not Verified`} delta={points(now.placed ? now.cancelled / now.placed : 0, prev && prev.placed ? prev.cancelled / prev.placed : undefined, hasPrev)} pts lowerIsBetter />
          <Glance i={6} icon="star" label="Rating" value={now.rating !== null ? `${now.rating.toFixed(1)} ★` : '—'} sub={`${now.ratings} Review${now.ratings === 1 ? '' : 's'}`} delta={now.rating !== null && prev?.rating != null && hasPrev ? Math.round((now.rating - prev.rating) * 10) / 10 : null} unit=" ★" />
          <Glance i={7} icon="receipt" label="Items Per Order" value={now.orders ? (now.units / now.orders).toFixed(1) : '—'} sub={`${now.units} Items Sold`} delta={now.orders && prev?.orders ? change(now.units / now.orders, prev.units / prev.orders, hasPrev) : null} />
        </div>
      </Panel>

      {/* Insights */}
      <div>
        <div className="text-sm font-semibold mb-2.5 px-1">Highlights</div>
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x">
          <Insight icon="trophy" tone="gold" label="Best Day" value={highlights.bestDay ? money(highlights.bestDay[1].revenue) : '—'} sub={highlights.bestDay ? `${WEEKDAYS[weekdayFromDate(highlights.bestDay[0])]} ${md(highlights.bestDay[0])} · ${highlights.bestDay[1].orders} Orders` : 'No Orders Yet'} />
          <Insight icon="receipt" tone="green" label="Biggest Order" value={highlights.biggest ? money(highlights.biggest.itemsTotal) : '—'} sub={highlights.biggest ? `#${highlights.biggest.number} · ${titleCase(highlights.biggest.customerName)}` : ''} />
          <Insight icon="clock" tone="blue" label="Peak Hour" value={highlights.peak.n ? `${WEEKDAYS[highlights.peak.d]} ${hourLabel(highlights.peak.h)}` : '—'} sub={highlights.peak.n ? `${highlights.peak.n} Orders` : ''} />
          <Insight icon="calendar" tone="violet" label="Best Day Of Week" value={highlights.bestWeekday?.revenue ? WEEKDAYS_LONG[WEEKDAYS.indexOf(highlights.bestWeekday.label)] : '—'} sub={highlights.bestWeekday?.revenue ? `${money(highlights.bestWeekday.revenue)} · ${highlights.bestWeekday.orders} Orders` : ''} />
          <Insight icon="flame" tone="orange" label="Hottest Item" value={highlights.topItem?.tag ?? '—'} sub={highlights.topItem ? `${highlights.topItem.units} Sold` : ''} />
          <Insight icon="crown" tone="gold" label="Top Customer" value={highlights.topCustomer ? titleCase(highlights.topCustomer.name) : '—'} sub={highlights.topCustomer ? `${money(highlights.topCustomer.revenue)} · ${highlights.topCustomer.orders} Orders` : ''} />
          <Insight icon="zap" tone="red" label="Order Streak" value={highlights.streak ? `${highlights.streak} Day${highlights.streak === 1 ? '' : 's'}` : '—'} sub="Days In A Row With Orders" />
          <Insight icon="repeat" tone="green" label="Back Within 30 Days" value={loyalty.cameBackRate !== null ? pct(loyalty.cameBackRate) : '—'} sub={loyalty.eligible ? `Of ${loyalty.eligible} Customers (All Time)` : 'Not Enough History'} />
        </div>
      </div>

      {/* New vs returning */}
      <Panel>
        <PanelHeader
          title="New vs Returning"
          sub="Revenue from first orders vs repeat customers"
          icon="users"
          right={
            <div className="flex items-center gap-4 text-xs">
              <Legend color={C.newCust} label="First Order" value={money(now.revenue - now.returningRevenue)} />
              <Legend color={C.returning} label="Returning" value={money(now.returningRevenue)} />
            </div>
          }
        />
        <div className="flex h-2 rounded-full overflow-hidden gap-0.5 mb-4" aria-hidden="true">
          <div style={{ width: `${(1 - returningShare) * 100}%`, background: C.newCust }} />
          <div style={{ width: `${returningShare * 100}%`, background: C.returning }} />
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={series} margin={{ top: 4, right: 4, left: -4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} width={48} tickFormatter={shortMoney} />
            <Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,0.04)' }} formatter={(v: number, name: string) => [money(v), name]} />
            <Bar dataKey="newRev" name="First Order" stackId="a" fill={C.newCust} stroke="#121417" strokeWidth={1} maxBarSize={28} />
            <Bar dataKey="retRev" name="Returning" stackId="a" fill={C.returning} stroke="#121417" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      <RepeatPanel allLive={allLive} win={{ start, end }} prevWin={hasPrev ? prevWin : null} />

      {/* When */}
      <Panel>
        <PanelHeader
          title="When They Order"
          sub={highlights.peak.n ? `Busiest: ${WEEKDAYS_LONG[highlights.peak.d]}s around ${hourLabel(highlights.peak.h)}` : 'Day and hour, Pacific time'}
          icon="clock"
          right={
            <Segmented
              size="sm"
              options={[
                { key: 'orders', label: 'Orders' },
                { key: 'revenue', label: 'Revenue' },
              ]}
              value={heatMetric}
              onChange={setHeatMetric}
            />
          }
        />
        <Heatmap grid={heat} metric={heatMetric} />
        <div className="grid md:grid-cols-2 gap-6 mt-6 pt-5 border-t border-white/[0.06]">
          <div>
            <div className="text-xs font-medium text-white/50 mb-2">By Hour</div>
            <PeakBars data={byHour} />
          </div>
          <div>
            <div className="text-xs font-medium text-white/50 mb-2">By Day Of Week</div>
            <PeakBars data={byWeekday} />
          </div>
        </div>
        <PerOrderTables live={live} win={{ start, end }} />
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5">
        {/* Leaderboard */}
        <Panel>
          <PanelHeader title="Most Profitable Customers" sub="Profit after item cost, this period" icon="trophy" />
          {customers.length === 0 ? (
            <Empty />
          ) : (
            <ol className="flex flex-col">
              {customers.slice(0, 10).map((c, i) => (
                <li key={c.key} className="flex items-center gap-3 py-2.5 border-b border-white/[0.05] last:border-b-0">
                  <span className={`w-5 text-center text-xs font-bold tabular ${i < 3 ? 'text-[#F5C542]' : 'text-white/30'}`}>{i + 1}</span>
                  <Avatar name={titleCase(c.name)} size={34} tone={c.tier === 'vip' ? 'gold' : c.tier === 'regular' ? 'green' : 'gray'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-semibold truncate">{titleCase(c.name)}</span>
                      {c.tier !== 'none' && <TierChip tier={c.tier} />}
                    </div>
                    <div className="text-[11px] text-white/45 tabular mt-0.5 truncate">
                      {c.orders} Order{c.orders === 1 ? '' : 's'} · {money(c.revenue)} Spent · {c.costed ? `${pct(c.profit / c.costed)} Margin` : 'No Cost'}
                      {c.ratings ? ` · ${(c.ratingSum / c.ratings).toFixed(1)}★` : ''}
                    </div>
                    <div className="mt-1.5 max-w-[220px]">
                      <MeterBar pct={c.profit / maxProfit} color="bg-[#1FAE74]" />
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold tabular text-[#3ddc97]">{money(c.profit)}</div>
                    <div className="text-[11px] text-white/40 tabular">{money(c.fees)} Fees</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <div className="flex flex-col gap-5 min-w-0">
          {/* Tiers */}
          <Panel>
            <PanelHeader title="Revenue By Tier" icon="crown" />
            {tiers.length === 0 ? (
              <Empty />
            ) : (
              <>
                <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5 mb-4" aria-hidden="true">
                  {tiers.map((t) => (
                    <div key={t.tier} style={{ width: `${(t.revenue / (now.revenue || 1)) * 100}%`, minWidth: 3, background: TIER_BAR[t.tier] }} />
                  ))}
                </div>
                <div className="flex flex-col gap-2.5">
                  {tiers.map((t) => (
                    <div key={t.tier} className="flex items-center gap-3 text-sm">
                      <span className="w-2 h-2 rounded-full" style={{ background: TIER_BAR[t.tier] }} />
                      <span className="flex-1 min-w-0 truncate">
                        {TIER_TITLE[t.tier]}
                        <span className="text-white/40 text-xs">
                          {' '}
                          · {t.customers} Customer{t.customers === 1 ? '' : 's'}
                        </span>
                      </span>
                      <span className="tabular text-white/60 text-xs">{pct(t.revenue / (now.revenue || 1))}</span>
                      <span className="tabular font-semibold w-20 text-right">{money(t.revenue)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Panel>

          {/* Speed */}
          <Panel>
            <PanelHeader title="Delivery Speed" sub="Typical order this period" icon="zap" right={<span className="text-xl font-semibold tabular">{duration(speed.total)}</span>} />
            <SpeedLine accept={speed.accept} leave={speed.leave} drive={speed.drive} />
          </Panel>
          <Panel>
            <PanelHeader
              title="Loyalty"
              sub="Lifetime orders of customers active this period"
              icon="repeat"
              right={
                <div className="text-right">
                  <div className="text-lg font-semibold tabular leading-none">{loyalty.gapDays !== null ? `${Math.round(loyalty.gapDays)}d` : '—'}</div>
                  <div className="text-[11px] text-white/40 mt-1">Between Orders</div>
                </div>
              }
            />
            <ResponsiveContainer width="100%" height={130}>
              <BarChart data={loyalty.dist} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={C.grid} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: C.axis }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: C.axis }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,0.04)' }} formatter={(v: number) => [v, 'Customers']} />
                <Bar dataKey="customers" fill={C.revenue} radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <OrderSizePanel live={live} prevLive={prevLive} hasPrev={hasPrev} />
        <ConcentrationPanel live={live} prevLive={prevLive} hasPrev={hasPrev} />
      </div>

      {/* Items */}
      <Panel>
        <PanelHeader title="Items" sub={`Sorted by profit${hasPrev ? ' · ▲▼ is revenue vs previous' : ''}`} icon="tag" />
        {items.length === 0 ? (
          <Empty />
        ) : (
          <div className="flex flex-col">
            <div className="hidden md:grid grid-cols-[1.6fr_4rem_1.3fr_6rem_4.5rem_5rem] gap-4 text-[11px] font-medium text-white/40 pb-2 border-b border-white/[0.06]">
              <span>Item</span>
              <span className="text-right">Sold</span>
              <span>Revenue</span>
              <span className="text-right">Profit</span>
              <span className="text-right">Margin</span>
              <span className="text-right">Rebuy Rate</span>
            </div>
            {items.map((r) => (
              <div
                key={r.tag}
                className="grid grid-cols-[1fr_auto] md:grid-cols-[1.6fr_4rem_1.3fr_6rem_4.5rem_5rem] gap-x-4 gap-y-1.5 items-center py-3 border-b border-white/[0.05] last:border-b-0 text-sm"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-medium truncate">{r.tag}</span>
                    <DeltaPill value={change(r.revenue, split.prevItem.get(r.sku)?.revenue ?? 0, hasPrev)} />
                    <MiniLine values={split.itemLine.get(r.sku)} />
                  </span>
                  <span className="block text-[11px] text-white/40 tabular mt-0.5">In {pct((split.itemOrders.get(r.sku) ?? 0) / (now.orders || 1))} Of Orders</span>
                </span>
                <span className="text-right tabular text-white/70">
                  <span className="md:hidden text-white/40 text-xs">Sold </span>
                  {r.units}
                </span>
                <span className="col-span-2 md:col-span-1 flex items-center gap-2.5">
                  <span className="flex-1">
                    <MeterBar pct={r.revenue / maxItemRevenue} />
                  </span>
                  <span className="tabular text-xs text-white/60 w-16 text-right">{money(r.revenue)}</span>
                </span>
                <span className={`md:text-right tabular ${r.hasCost ? 'text-[#3ddc97] font-semibold' : 'text-white/35'}`}>{r.hasCost ? money(r.profit) : 'No Cost'}</span>
                <span className="text-right">
                  {r.costed ? <span className="inline-block rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] tabular">{pct(r.profit / r.costed)}</span> : <span className="text-white/30">—</span>}
                </span>
                <span className="hidden md:block text-right tabular text-white/70">{r.buyerCount ? pct(r.repeatBuyers / r.buyerCount) : '—'}</span>
              </div>
            ))}
            {hasPrev && split.stopped.length > 0 && (
              <p className="text-[11px] text-white/40 pt-3 leading-relaxed">
                {cmpPicked ? `Sold ${cmpLabel}, Not Now:` : 'Sold Last Period, Not This One:'} <span className="text-white/65">{split.stopped.slice(0, 8).join(', ')}</span>
                {split.stopped.length > 8 ? ` +${split.stopped.length - 8} More` : ''}
              </p>
            )}
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Panel>
          <PanelHeader title="Cities" icon="pin" sub={hasPrev ? '▲▼ is revenue vs previous' : undefined} />
          {cities.length === 0 ? (
            <Empty />
          ) : (
            <div className="flex flex-col gap-3.5">
              {cities.map((c) => (
                <div key={c.city}>
                  <div className="flex items-center justify-between gap-3 text-sm mb-1.5">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-medium truncate">{c.city}</span>
                      <DeltaPill value={change(c.revenue, split.prevCity.get(c.city) ?? 0, hasPrev)} />
                      <MiniLine values={split.cityLine.get(c.city)} />
                    </span>
                    <span className="tabular font-semibold">{money(c.revenue)}</span>
                  </div>
                  <MeterBar pct={c.revenue / maxCityRevenue} color="bg-[#338ced]" />
                  <div className="flex justify-between text-[11px] text-white/40 tabular mt-1">
                    <span>
                      {c.orders} Orders · {c.cust.size} Customers
                    </span>
                    <span>
                      {money(c.profit)} Profit · {money(c.fees)} Delivery
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
        <div className="flex flex-col gap-5 min-w-0">
          <Panel>
            <PanelHeader title="How They Pay" icon="card" />
            {payments.length === 0 ? (
              <Empty />
            ) : (
              <div className="flex flex-col gap-3">
                {payments.map((p) => (
                  <div key={p.method} className="flex items-center gap-3 text-sm">
                    <span className="w-20 shrink-0 font-medium">{p.method}</span>
                    <span className="flex-1">
                      <MeterBar pct={p.orders / (now.orders || 1)} color="bg-[#1FAE74]" />
                    </span>
                    <span className="tabular text-white/55 text-xs w-24 text-right shrink-0">
                      {pct(p.orders / (now.orders || 1))} · {shortMoney(p.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <CancelReasonsPanel all={inRange} prevAll={prevOrders} hasPrev={hasPrev} />
        </div>
      </div>

      <DiscountsFeesPanel now={now} prev={prev} hasPrev={hasPrev} />

      <p className="text-[11px] text-white/35 px-1 leading-relaxed">
        Counts every order except cancelled (cancel rate counts all placed). Profit = what customers paid for items minus each item&apos;s current cost; items
        with no cost entered are left out{costCoverage < 0.999 ? ` (${pct(costCoverage)} of revenue in range has a cost)` : ''}. Delivery + payment fees are shown on
        their own, not in revenue. Tiers are each customer&apos;s current tier. Times are Pacific.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

function round(n: number) {
  return Math.round(n * 100) / 100;
}

/** Divider lines for the 6 metric cells at 2 / 3 / 6 columns. */
function metricCellBorders(i: number) {
  const cls: string[] = [];
  // 2 columns (mobile)
  if (i % 2 === 1) cls.push('border-l');
  if (i >= 2) cls.push('border-t');
  // 3 columns (md)
  cls.push(i % 3 === 0 ? 'md:border-l-0' : 'md:border-l');
  cls.push(i >= 3 ? 'md:border-t' : 'md:border-t-0');
  // 6 columns (xl)
  cls.push(i === 0 ? 'xl:border-l-0' : 'xl:border-l');
  cls.push('xl:border-t-0');
  return cls.join(' ');
}

function weekdayFromDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase()) || 'No Name';
}

/** Tiny revenue line beside an item or city. */
function MiniLine({ values }: { values?: number[] }) {
  if (!values || values.length < 2) return null;
  return (
    <span className="w-12 shrink-0 opacity-80">
      <Sparkline values={values} color="#8A93A0" height={16} />
    </span>
  );
}

function Empty() {
  return <div className="text-sm text-white/40 py-8 text-center">No Orders In This Range</div>;
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="w-2 h-2 rounded-full" style={{ background: color }} />
      <span className="text-white/55">{label}</span>
      <span className="font-semibold tabular">{value}</span>
    </span>
  );
}

function Glance({
  i,
  icon,
  label,
  value,
  sub,
  delta,
  pts,
  unit,
  lowerIsBetter,
}: {
  i: number;
  icon: IconName;
  label: string;
  value: string;
  sub?: string;
  delta?: number | 'new' | null;
  pts?: boolean;
  unit?: string;
  lowerIsBetter?: boolean;
}) {
  const good = typeof delta === 'number' ? (lowerIsBetter ? delta < 0 : delta > 0) : undefined;
  // dividers for 2 columns (mobile) and 4 columns (lg)
  const borders = [
    i % 2 === 1 ? 'border-l' : '',
    i >= 2 ? 'border-t' : '',
    i % 4 === 0 ? 'lg:border-l-0' : 'lg:border-l',
    i >= 4 ? 'lg:border-t' : 'lg:border-t-0',
  ].join(' ');
  return (
    <div className={`p-4 md:p-5 border-white/[0.06] ${borders}`}>
      <div className="flex items-center gap-1.5 text-xs text-white/45">
        <Icon name={icon} size={13} />
        {label}
      </div>
      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
        <span className="text-lg font-semibold tabular tracking-tight">{value}</span>
        {delta !== undefined && <DeltaPill value={delta ?? null} good={good} suffix={unit ?? (pts ? ' pts' : '%')} />}
      </div>
      {sub && <div className="text-[11px] text-white/40 mt-1 leading-snug">{sub}</div>}
    </div>
  );
}

const TONES = {
  gold: 'bg-[#F5C542]/15 text-[#F5C542]',
  green: 'bg-[#1FAE74]/15 text-[#3ddc97]',
  blue: 'bg-[#338ced]/15 text-[#6aabf1]',
  violet: 'bg-[#9887ef]/15 text-[#b4a8f5]',
  orange: 'bg-[#e76624]/15 text-[#f08a55]',
  red: 'bg-jdred/15 text-[#ff6b6b]',
};

function Insight({ icon, tone, label, value, sub }: { icon: IconName; tone: keyof typeof TONES; label: string; value: string; sub?: string }) {
  return (
    <div className="panel p-4 min-w-[190px] w-[190px] shrink-0 snap-start">
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${TONES[tone]}`}>
        <Icon name={icon} size={16} />
      </span>
      <div className="text-[11px] font-medium text-white/45 mt-3">{label}</div>
      <div className="text-[15px] font-semibold truncate mt-0.5">{value}</div>
      {sub && <div className="text-[11px] text-white/40 truncate mt-0.5">{sub}</div>}
    </div>
  );
}

/** Bars with the busiest one lit up and the rest muted. */
function PeakBars({ data }: { data: { label: string; orders: number; revenue: number; avg: number }[] }) {
  const max = Math.max(...data.map((d) => d.orders));
  return (
    <ResponsiveContainer width="100%" height={150}>
      <BarChart data={data} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
        <XAxis dataKey="label" tick={{ fontSize: 10, fill: C.axis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={10} />
        <YAxis tick={{ fontSize: 10, fill: C.axis }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          {...tip}
          cursor={{ fill: 'rgba(255,255,255,0.04)' }}
          formatter={(v: number, _n: string, item: { payload?: { revenue: number; avg: number } }) => [
            `${v} Orders · ${money(item.payload?.revenue ?? 0)} · Avg ${money(item.payload?.avg ?? 0)}`,
            '',
          ]}
          separator=""
        />
        <Bar dataKey="orders" radius={[4, 4, 0, 0]} maxBarSize={24}>
          {data.map((d) => (
            <Cell key={d.label} fill={d.orders === max && max > 0 ? C.revenue : 'rgba(200,32,47,0.35)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Accept -> Prep -> Drive, with the typical minutes for each. */
function SpeedLine({ accept, leave, drive }: { accept: number | null; leave: number | null; drive: number | null }) {
  const parts = [
    { label: 'Accept', value: accept, color: '#f5b342' },
    { label: 'Prep', value: leave, color: '#4c9dff' },
    { label: 'Drive', value: drive, color: '#22c55e' },
  ];
  const total = parts.reduce((s, p) => s + (p.value ?? 0), 0) || 1;
  return (
    <div>
      <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5 bg-white/[0.04]">
        {parts.map((p) => (
          <div key={p.label} style={{ width: `${((p.value ?? 0) / total) * 100}%`, minWidth: p.value ? 6 : 0, background: p.color }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 mt-3">
        {parts.map((p) => (
          <div key={p.label}>
            <div className="flex items-center gap-1.5 text-[11px] text-white/45">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: p.color }} />
              {p.label}
            </div>
            <div className="text-sm font-semibold tabular mt-0.5">{duration(p.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Heatmap({ grid, metric }: { grid: { orders: number; revenue: number }[][]; metric: 'orders' | 'revenue' }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const max = Math.max(0, ...grid.flat().map((c) => c[metric]));
  const color = (v: number) => (v <= 0 || max <= 0 ? HEAT[0] : HEAT[Math.min(HEAT.length - 1, 1 + Math.floor((v / max) * (HEAT.length - 1.001)))]);
  const cell = hover ? grid[hover.d][hover.h] : null;
  return (
    <div>
      <div className="overflow-x-auto no-scrollbar">
        <div className="min-w-[580px]">
          <div className="grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-[3px]">
            {grid.map((row, d) => (
              <div key={d} className="contents">
                <div className="text-[10px] text-white/40 flex items-center">{WEEKDAYS[d]}</div>
                {row.map((c, h) => (
                  <div
                    key={h}
                    onMouseEnter={() => setHover({ d, h })}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => setHover({ d, h })}
                    title={`${WEEKDAYS_LONG[d]} ${hourLabel(h)}: ${c.orders} Orders · ${money(c.revenue)}`}
                    className={`aspect-square rounded-[4px] transition-transform ${hover && hover.d === d && hover.h === h ? 'ring-2 ring-white scale-110' : ''}`}
                    style={{ background: color(c[metric]) }}
                  />
                ))}
              </div>
            ))}
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="text-[9px] text-white/35 text-center pt-1">
                {h % 3 === 0 ? hourLabel(h).replace('AM', 'a').replace('PM', 'p') : ''}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs">
        <span className="text-white/45 min-h-[1rem]">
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
        <span className="flex items-center gap-1 text-white/40">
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
