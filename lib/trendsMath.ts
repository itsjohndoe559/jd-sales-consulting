// CUSTOMER ADMIN > TRENDS - pure math (client-safe). Everything is in
// Pacific time. "Live" orders = everything except cancelled, same as the
// rest of Customer Admin.

import { BUSINESS_TIMEZONE, addDaysToDateStr, todayInBusinessTz } from './format';
import type { CustomerTier } from './tiers';
import type { TrendOrder } from './customerTrends';

export type Range = 'today' | '7d' | '30d' | '90d' | 'all';
export type Group = 'hour' | 'day' | 'week' | 'month';

export const RANGES: { key: Range; label: string; days: number | null }[] = [
  { key: 'today', label: 'Today', days: 1 },
  { key: '7d', label: '7 Days', days: 7 },
  { key: '30d', label: '30 Days', days: 30 },
  { key: '90d', label: '90 Days', days: 90 },
  { key: 'all', label: 'All Time', days: null },
];

export const GROUPS: { key: Group; label: string }[] = [
  { key: 'hour', label: 'Hourly' },
  { key: 'day', label: 'Daily' },
  { key: 'week', label: 'Weekly' },
  { key: 'month', label: 'Monthly' },
];

/** Which groupings make sense for a range (keeps charts readable). */
export const GROUPS_FOR: Record<Range, Group[]> = {
  today: ['hour'],
  '7d': ['hour', 'day'],
  '30d': ['day', 'week'],
  '90d': ['day', 'week', 'month'],
  all: ['day', 'week', 'month'],
};
export const DEFAULT_GROUP: Record<Range, Group> = { today: 'hour', '7d': 'day', '30d': 'day', '90d': 'week', all: 'week' };

// ---- Custom window (pick any past dates) ----

/** First day on the books - nothing to pick before this. */
export const EARLIEST_DATE = '2026-09-08';
/** Lengths that have their own preset tab. */
export const PRESET_LENGTHS = RANGES.filter((r) => r.days !== null).map((r) => ({ key: r.key, days: r.days as number }));

/** GROUPS_FOR by number of days (1, 7, 30 and 90 give the same answer as the presets). */
export function groupsForDays(days: number): Group[] {
  if (days <= 1) return GROUPS_FOR.today;
  if (days < 14) return GROUPS_FOR['7d'];
  if (days < 60) return GROUPS_FOR['30d'];
  return GROUPS_FOR['90d'];
}
export function defaultGroupForDays(days: number): Group {
  return days <= 1 ? 'hour' : days < 60 ? 'day' : 'week';
}

export type Window = { start: string; end: string };

/** A window of `days` starting on `start`, slid to fit between 9/8/2026 and today. */
export function fitWindow(start: string, days: number): Window {
  const today = todayInBusinessTz();
  const latestStart = addDaysToDateStr(today, -(days - 1));
  let s = start > latestStart ? latestStart : start;
  if (s < EARLIEST_DATE) s = EARLIEST_DATE;
  const e = addDaysToDateStr(s, days - 1);
  return { start: s, end: e > today ? today : e };
}

/** The preset this window equals (last N days ending today), if any. */
export function presetFor(w: Window): Range | null {
  if (w.end !== todayInBusinessTz()) return null;
  const days = daysBetween(w.start, w.end) + 1;
  return PRESET_LENGTHS.find((p) => p.days === days)?.key ?? null;
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------------------------------------------------------------------------
// Pacific time parts
// ---------------------------------------------------------------------------

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** The order with its Pacific date / hour / weekday worked out once. */
export type TOrder = TrendOrder & {
  date: string; // YYYY-MM-DD
  hour: number; // 0-23
  weekday: number; // 0 = Sunday
  live: boolean;
  /** This customer's first non-cancelled order ever. */
  firstForCustomer: boolean;
  profit: number; // items with a cost only
  costedRevenue: number; // revenue of items with a cost
};

export function weekdayOf(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function prepare(orders: TrendOrder[]): TOrder[] {
  const seen = new Set<string>();
  return orders
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((o) => {
      const p = partsFmt.formatToParts(new Date(o.createdAt));
      const get = (t: string) => p.find((x) => x.type === t)?.value ?? '00';
      const date = `${get('year')}-${get('month')}-${get('day')}`;
      const hour = Number(get('hour')) % 24;
      const live = o.status !== 'cancelled';
      const first = live && !seen.has(o.customerKey);
      if (live) seen.add(o.customerKey);
      let profit = 0;
      let costedRevenue = 0;
      for (const i of o.items) {
        if (i.cost == null) continue;
        profit += i.revenue - i.cost;
        costedRevenue += i.revenue;
      }
      return { ...o, date, hour, weekday: weekdayOf(date), live, firstForCustomer: first, profit, costedRevenue };
    });
}

// ---------------------------------------------------------------------------
// Ranges + buckets
// ---------------------------------------------------------------------------

export function rangeDates(range: Range, earliest: string | null): { start: string; end: string } {
  const end = todayInBusinessTz();
  const days = RANGES.find((r) => r.key === range)!.days;
  if (days === null) return { start: earliest && earliest < end ? earliest : end, end };
  return { start: addDaysToDateStr(end, -(days - 1)), end };
}

/** The same-length window right before this one (for the ▲▼ comparisons). */
export function previousDates(start: string, end: string) {
  const len = daysBetween(start, end) + 1;
  return { start: addDaysToDateStr(start, -len), end: addDaysToDateStr(start, -1) };
}

export function daysBetween(a: string, b: string) {
  const t = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86400000);
}

function hourLabel(h: number) {
  const ampm = h < 12 ? 'AM' : 'PM';
  return `${h % 12 === 0 ? 12 : h % 12}${ampm}`;
}
export { hourLabel };

function md(date: string) {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}
export { md };

export function bucketKey(o: { date: string; hour: number }, group: Group) {
  if (group === 'hour') return `${o.date} ${String(o.hour).padStart(2, '0')}`;
  if (group === 'day') return o.date;
  if (group === 'week') return addDaysToDateStr(o.date, -weekdayOf(o.date)); // Sunday
  return o.date.slice(0, 7);
}

/** Every bucket in the window, in order, so empty periods show as zero. */
export function bucketList(start: string, end: string, group: Group): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  const seen = new Set<string>();
  const multiDay = start !== end;
  for (let d = start; d <= end; d = addDaysToDateStr(d, 1)) {
    if (group === 'hour') {
      for (let h = 0; h < 24; h++) {
        out.push({
          key: bucketKey({ date: d, hour: h }, 'hour'),
          label: multiDay ? `${WEEKDAYS[weekdayOf(d)]} ${hourLabel(h)}` : hourLabel(h),
        });
      }
      continue;
    }
    const key = bucketKey({ date: d, hour: 0 }, group);
    if (seen.has(key)) continue;
    seen.add(key);
    const label =
      group === 'day'
        ? `${WEEKDAYS[weekdayOf(d)]} ${md(d)}`
        : group === 'week'
        ? `Wk ${md(key)}`
        : `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;
    out.push({ key, label });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Summaries
// ---------------------------------------------------------------------------

export type Totals = {
  revenue: number;
  profit: number;
  costedRevenue: number;
  orders: number;
  placed: number;
  cancelled: number;
  notVerified: number;
  customers: number;
  newCustomers: number;
  returningRevenue: number;
  units: number;
  fees: number;
  discount: number;
  saleDiscount: number;
  bundleDiscount: number;
  discountedOrders: number;
  discountedRevenue: number;
  deliveryFees: number;
  paymentFees: number;
  deliveryMinutes: number | null; // median placed -> delivered
  rating: number | null;
  ratings: number;
};

export function median(nums: number[]) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function minutesBetween(a: string | null, b: string | null) {
  if (!a || !b) return null;
  const m = (new Date(b).getTime() - new Date(a).getTime()) / 60000;
  return m >= 0 ? m : null;
}

export function totals(all: TOrder[]): Totals {
  const live = all.filter((o) => o.live);
  const rated = live.filter((o) => o.rating !== null);
  const deliveryTimes = live
    .map((o) => minutesBetween(o.createdAt, o.deliveredAt))
    .filter((m): m is number => m !== null);
  return {
    revenue: sum(live, (o) => o.itemsTotal),
    profit: sum(live, (o) => o.profit),
    costedRevenue: sum(live, (o) => o.costedRevenue),
    orders: live.length,
    placed: all.length,
    cancelled: all.length - live.length,
    notVerified: all.filter((o) => o.notVerified).length,
    customers: new Set(live.map((o) => o.customerKey)).size,
    newCustomers: live.filter((o) => o.firstForCustomer).length,
    returningRevenue: sum(
      live.filter((o) => !o.firstForCustomer),
      (o) => o.itemsTotal
    ),
    units: sum(live, (o) => o.items.reduce((s, i) => s + i.qty, 0)),
    fees: sum(live, (o) => o.deliveryFee + o.paymentFee),
    discount: sum(live, (o) => o.discount),
    saleDiscount: sum(live, (o) => o.saleDiscount),
    bundleDiscount: sum(live, (o) => o.bundleDiscount),
    discountedOrders: live.filter((o) => o.discount > 0).length,
    discountedRevenue: sum(live.filter((o) => o.discount > 0), (o) => o.itemsTotal),
    deliveryFees: sum(live, (o) => o.deliveryFee),
    paymentFees: sum(live, (o) => o.paymentFee),
    deliveryMinutes: median(deliveryTimes),
    rating: rated.length ? sum(rated, (o) => o.rating ?? 0) / rated.length : null,
    ratings: rated.length,
  };
}

export function sum<T>(rows: T[], f: (r: T) => number) {
  return rows.reduce((s, r) => s + f(r), 0);
}

export type TierKey = CustomerTier | 'none' | 'guest';
export function tierKey(o: TrendOrder): TierKey {
  if (o.tier) return o.tier;
  return o.customerKey.startsWith('c:') ? 'guest' : 'none';
}

// ---------------------------------------------------------------------------
// Comparisons
// ---------------------------------------------------------------------------

export type Delta = number | 'new' | null;

/** % change, or 'new', or null when there's nothing to compare against. */
export function change(now: number, prev: number | undefined, hasPrev: boolean): Delta {
  if (!hasPrev || prev === undefined) return null;
  if (prev === 0) return now > 0 ? 'new' : null;
  return Math.round(((now - prev) / Math.abs(prev)) * 100);
}
/** Change between two rates, in percentage points. */
export function points(now: number, prev: number | undefined, hasPrev: boolean): number | null {
  if (!hasPrev || prev === undefined) return null;
  return Math.round((now - prev) * 100);
}

// ---------------------------------------------------------------------------
// Deeper numbers (1/2/27). `live` = non-cancelled orders, oldest first.
// ---------------------------------------------------------------------------

function groupBy<T>(rows: T[], key: (r: T) => string) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const list = map.get(key(r));
    if (list) list.push(r);
    else map.set(key(r), [r]);
  }
  return map;
}

/** Order size: average vs median, and how many orders carry more than one thing. */
export function orderSize(live: TOrder[]) {
  const n = live.length;
  return {
    avg: n ? sum(live, (o) => o.itemsTotal) / n : null,
    median: median(live.map((o) => o.itemsTotal)),
    multiUnit: n ? live.filter((o) => sum(o.items, (i) => i.qty) >= 2).length / n : null,
    /** Attach rate: 2+ DIFFERENT items (flavors of one item count once). */
    attach: n ? live.filter((o) => new Set(o.items.map((i) => i.sku)).size >= 2).length / n : null,
  };
}

/** Order counts by size, in round-number steps; the last bar is "and up". */
export function sizeBuckets(live: TOrder[]) {
  if (!live.length) return [];
  const sorted = live.map((o) => o.itemsTotal).sort((a, b) => a - b);
  const high = sorted[Math.floor((sorted.length - 1) * 0.95)];
  const step = [10, 20, 25, 50, 100, 200, 250, 500].find((s) => high / s <= 7) ?? Math.max(1000, Math.ceil(high / 7000) * 1000);
  const last = Math.max(1, Math.floor(high / step));
  const bins = Array.from({ length: last + 1 }, (_, i) => ({
    label: i === last ? `$${i * step}+` : `$${i * step}-${(i + 1) * step - 1}`,
    orders: 0,
  }));
  for (const v of sorted) bins[Math.min(last, Math.max(0, Math.floor(v / step)))].orders += 1;
  return bins;
}

/** The two items most often in the same order (needs at least 2 orders). */
export function topPair(live: TOrder[]) {
  const pairs = new Map<string, { a: string; b: string; orders: number }>();
  for (const o of live) {
    const tags = new Map(o.items.map((i) => [i.sku, i.tag]));
    const skus = Array.from(tags.keys()).sort();
    for (let i = 0; i < skus.length; i++) {
      for (let j = i + 1; j < skus.length; j++) {
        const k = `${skus[i]}|${skus[j]}`;
        const p = pairs.get(k) ?? { a: tags.get(skus[i])!, b: tags.get(skus[j])!, orders: 0 };
        p.orders += 1;
        pairs.set(k, p);
      }
    }
  }
  const best = Array.from(pairs.values()).sort((x, y) => y.orders - x.orders)[0];
  return best && best.orders >= 2 ? best : null;
}

/** Repeat behavior inside one window. `allLive` = every live order ever (for history). */
export function repeatStats(allLive: TOrder[], win: Window) {
  let customers = 0;
  let repeat = 0;
  let fresh = 0;
  let freshBack = 0;
  const gaps: number[] = [];
  for (const os of Array.from(groupBy(allLive, (o) => o.customerKey).values())) {
    const mine = os.filter((o) => o.date >= win.start && o.date <= win.end);
    if (!mine.length) continue;
    customers += 1;
    if (mine.some((o) => !o.firstForCustomer)) repeat += 1;
    if (mine.some((o) => o.firstForCustomer)) {
      fresh += 1;
      if (os.length >= 2) freshBack += 1;
    }
    for (let i = 1; i < os.length; i++) {
      if (os[i].date >= win.start && os[i].date <= win.end) gaps.push(daysBetween(os[i - 1].date, os[i].date));
    }
  }
  return {
    customers,
    repeat,
    repeatRate: customers ? repeat / customers : null,
    avgGap: gaps.length ? sum(gaps, (g) => g) / gaps.length : null,
    fresh,
    freshShare: customers ? fresh / customers : null,
    freshBack,
  };
}

const monthNo = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

/**
 * Customers grouped by the month of their first order, and the share who
 * ordered again in each month after. Month 0 = a 2nd order that same month.
 */
export function cohorts(allLive: TOrder[], maxRows = 12, maxCols = 6) {
  const nowMonth = monthNo(todayInBusinessTz());
  const rows = new Map<number, { label: string; size: number; back: number; counts: number[] }>();
  for (const os of Array.from(groupBy(allLive, (o) => o.customerKey).values())) {
    const ym = os[0].date.slice(0, 7);
    const m0 = monthNo(ym);
    const r = rows.get(m0) ?? { label: `${MONTHS[m0 % 12]} '${ym.slice(2, 4)}`, size: 0, back: 0, counts: Array(maxCols).fill(0) };
    r.size += 1;
    if (os.length >= 2) r.back += 1;
    new Set(os.slice(1).map((o) => monthNo(o.date) - m0)).forEach((k) => {
      if (k < maxCols) r.counts[k] += 1;
    });
    rows.set(m0, r);
  }
  const list = Array.from(rows)
    .sort((a, b) => b[0] - a[0])
    .slice(0, maxRows)
    .map(([m0, r]) => ({
      label: r.label,
      size: r.size,
      everBack: r.back / r.size,
      cells: r.counts.map((count, k) =>
        m0 + k > nowMonth ? null : { count, rate: count / r.size, partial: m0 + k === nowMonth }
      ),
    }));
  const cols = Math.max(1, ...list.map((r) => r.cells.filter(Boolean).length));
  return { rows: list, cols };
}

/** How much of the revenue comes from the biggest spenders. */
export function concentration(live: TOrder[]) {
  const spend = Array.from(groupBy(live, (o) => o.customerKey).values())
    .map((os) => sum(os, (o) => o.itemsTotal))
    .sort((a, b) => b - a);
  const total = sum(spend, (v) => v);
  if (!spend.length || total <= 0) return null;
  const topN = Math.ceil(spend.length * 0.1);
  const halfN = Math.max(topN, Math.ceil(spend.length * 0.5));
  const top = sum(spend.slice(0, topN), (v) => v);
  const middle = sum(spend.slice(topN, halfN), (v) => v);
  let run = 0;
  let forHalf = 0;
  while (run < total / 2) run += spend[forHalf++];
  return {
    customers: spend.length,
    forHalf,
    topShare: top / total,
    groups: [
      { label: 'Top 10%', customers: topN, revenue: top },
      { label: 'Next 40%', customers: halfN - topN, revenue: middle },
      { label: 'Bottom 50%', customers: spend.length - halfN, revenue: total - top - middle },
    ],
  };
}

export type PerfRow = { label: string; orders: number; perDay: number; avg: number; items: number };

/** Parts of the day for the per-order table (hours are Pacific). */
const DAY_PARTS: { label: string; hours: [number, number] }[] = [
  { label: 'Morning', hours: [6, 12] },
  { label: 'Afternoon', hours: [12, 17] },
  { label: 'Evening', hours: [17, 21] },
  { label: 'Late Night', hours: [21, 30] },
];

/** Day and time performance per order / per calendar day, so busy days don't win on volume alone. */
export function perOrder(live: TOrder[], win: Window): { weekdays: PerfRow[]; parts: PerfRow[] } {
  const row = (label: string, os: TOrder[], days: number): PerfRow => ({
    label,
    orders: os.length,
    perDay: days ? os.length / days : 0,
    avg: os.length ? sum(os, (o) => o.itemsTotal) / os.length : 0,
    items: os.length ? sum(os, (o) => sum(o.items, (i) => i.qty)) / os.length : 0,
  });
  const len = daysBetween(win.start, win.end) + 1;
  const first = weekdayOf(win.start);
  // How many Mondays, Tuesdays... the window contains.
  const daysOf = (wd: number) => Math.floor((len - 1 - ((wd - first + 7) % 7)) / 7) + 1;
  return {
    weekdays: WEEKDAYS.map((label, d) => row(label, live.filter((o) => o.weekday === d), daysOf(d))).filter((r) => r.orders > 0),
    parts: DAY_PARTS.map((p) =>
      row(
        p.label,
        live.filter((o) => {
          const h = o.hour < 6 ? o.hour + 24 : o.hour;
          return h >= p.hours[0] && h < p.hours[1];
        }),
        len
      )
    ).filter((r) => r.orders > 0),
  };
}

/** Cancelled orders by reason, with the item money that walked. */
export function cancelReasons(all: TOrder[]) {
  return Array.from(groupBy(all.filter((o) => !o.live), (o) => o.cancelReason ?? 'Other'))
    .map(([reason, os]) => ({ reason, orders: os.length, lost: sum(os, (o) => o.itemsTotal) }))
    .sort((a, b) => b.orders - a.orders || b.lost - a.lost);
}
