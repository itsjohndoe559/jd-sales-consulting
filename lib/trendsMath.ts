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
