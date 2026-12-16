// /order menu ranking math (pure - no database, safe anywhere).
//
// One hidden, blended list per logged-in customer - no "For You" sections:
//   1. Their favorite item, pinned first (glows yellow on the menu).
//   2. Items from their own history, by how OFTEN they order each one,
//      with recent orders counting more (7-day half-life).
//   3. Everything else, by a mix of "customers like them also buy this"
//      (80%) and the business order - profit per unit + slow movers (20%).
// Only DELIVERED orders count, so cancellations and orders still in
// progress can't skew anything. Customers with no delivered order get the
// plain business order (lib/ordersData.ts getFeaturedOrder).
//
// Tuning knobs are the constants below.

export const RECENT_HALF_LIFE_DAYS = 7; // order ranking: a week-old order counts half
export const FAVORITE_HALF_LIFE_DAYS = 30; // favorite: steadier, so one random buy can't steal it
export const PERSONAL_WEIGHT = 0.8; // their taste...
export const BUSINESS_WEIGHT = 0.2; // ...vs. profit + slow movers
export const RECENT_SHARE = 0.65; // history score = 65% recent (7-day fade) + 35% all-time frequency
export const FADED_HISTORY = 0.2; // history items scoring under this drop into the discovery mix
export const FADED_FLOOR = 0.6; // ...where they still rank like a good recommendation
const EXTRA_UNIT_BONUS = 0.1; // each extra unit in one order adds 10% (max +50%) - frequency matters most

const DAY_MS = 86_400_000;

export type HistoryOrder = {
  status: string;
  /** delivered_at if known, else created_at (ISO). */
  at: string;
  lines: { sku: string; qty: number }[];
};

function decay(at: string, now: number, halfLifeDays: number) {
  const days = Math.max(0, (now - new Date(at).getTime()) / DAY_MS);
  return Math.pow(0.5, days / halfLifeDays);
}

/** One order's weight for one SKU: mostly "it was in the order", a little for extra units. */
function orderWeight(qty: number) {
  return 1 + EXTRA_UNIT_BONUS * Math.min(Math.max(qty, 1) - 1, 5);
}

/** Per-SKU sums over delivered orders (each SKU counted once per order). */
function tally(orders: HistoryOrder[], now: number, halfLifeDays: number | null) {
  const score: Record<string, number> = {};
  const last: Record<string, number> = {};
  for (const o of orders) {
    if (o.status !== 'delivered') continue;
    const w = halfLifeDays === null ? 1 : decay(o.at, now, halfLifeDays);
    const qty = new Map<string, number>();
    for (const l of o.lines) qty.set(l.sku, (qty.get(l.sku) ?? 0) + Number(l.qty || 0));
    const t = new Date(o.at).getTime();
    for (const [sku, q] of Array.from(qty)) {
      score[sku] = (score[sku] ?? 0) + w * orderWeight(q);
      last[sku] = Math.max(last[sku] ?? 0, t);
    }
  }
  return { score, last };
}

function normalize(rec: Record<string, number>) {
  const max = Math.max(0, ...Object.values(rec));
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec)) out[k] = max > 0 ? v / max : 0;
  return out;
}

/** Their #1 item: most delivered orders (30-day fade), ties to the one bought last. */
export function favoriteOf(orders: HistoryOrder[], now = Date.now()): string | null {
  const { score, last } = tally(orders, now, FAVORITE_HALF_LIFE_DAYS);
  let best: string | null = null;
  for (const sku of Object.keys(score)) {
    if (
      best === null ||
      score[sku] > score[best] + 1e-9 ||
      (Math.abs(score[sku] - score[best]) <= 1e-9 && last[sku] > last[best])
    ) {
      best = sku;
    }
  }
  return best;
}

/** 0..1 per SKU they've had delivered: recent frequency blended with all-time frequency. */
export function historyScores(orders: HistoryOrder[], now = Date.now()): Record<string, number> {
  const recent = normalize(tally(orders, now, RECENT_HALF_LIFE_DAYS).score);
  const lifetime = normalize(tally(orders, now, null).score);
  const out: Record<string, number> = {};
  for (const sku of Object.keys(lifetime)) {
    out[sku] = RECENT_SHARE * (recent[sku] ?? 0) + (1 - RECENT_SHARE) * lifetime[sku];
  }
  return out;
}

/** Item-to-item similarity: sim.get(a).get(b) in 0..1. */
export type Similarity = Map<string, Map<string, number>>;

/**
 * Item-item cosine similarity over customers: two items are similar when the
 * same customers keep ordering both. `baskets` = per customer, how many
 * delivered orders had each SKU.
 */
export function buildSimilarity(baskets: Map<string, number>[]): Similarity {
  const norm = new Map<string, number>();
  const dot = new Map<string, Map<string, number>>();
  for (const b of baskets) {
    const entries = Array.from(b).map(([sku, n]) => [sku, Math.log1p(n)] as const);
    for (const [a, wa] of entries) {
      norm.set(a, (norm.get(a) ?? 0) + wa * wa);
      for (const [c, wc] of entries) {
        if (a === c) continue;
        const m = dot.get(a) ?? new Map<string, number>();
        m.set(c, (m.get(c) ?? 0) + wa * wc);
        dot.set(a, m);
      }
    }
  }
  const sim: Similarity = new Map();
  for (const [a, m] of Array.from(dot)) {
    const out = new Map<string, number>();
    for (const [c, d] of Array.from(m)) out.set(c, d / Math.sqrt((norm.get(a) ?? 1) * (norm.get(c) ?? 1)));
    sim.set(a, out);
  }
  return sim;
}

/**
 * The full personal order (best first). `business` = the server's profit +
 * slow-mover order (best first, in-stock SKUs). Returns [] when the customer
 * has no delivered orders, so the caller falls back to `business`.
 */
export function rankForCustomer(
  orders: HistoryOrder[],
  business: string[],
  sim: Similarity,
  now = Date.now()
): { order: string[]; favorite: string | null } {
  const history = historyScores(orders, now);
  const favorite = favoriteOf(orders, now);
  if (!favorite) return { order: [], favorite: null };

  const n = business.length;
  const biz = (sku: string) => {
    const i = business.indexOf(sku);
    return i < 0 ? 0 : n > 1 ? 1 - i / (n - 1) : 1;
  };

  // "Customers like you": similarity to what they buy, weighted by how much they buy it.
  const taste: Record<string, number> = {};
  for (const [h, hw] of Object.entries(history)) {
    for (const [c, s] of Array.from(sim.get(h) ?? [])) taste[c] = (taste[c] ?? 0) + hw * s;
  }
  const tasteN = normalize(taste);

  const universe = new Set<string>([...business, ...Object.keys(history), ...Object.keys(tasteN)]);
  const score = new Map<string, number>();
  for (const sku of Array.from(universe)) {
    const h = history[sku];
    let s: number;
    if (sku === favorite) s = 100;
    else if (h !== undefined && h >= FADED_HISTORY) s = 10 + PERSONAL_WEIGHT * h + BUSINESS_WEIGHT * biz(sku);
    else {
      const t = h !== undefined ? Math.max(tasteN[sku] ?? 0, FADED_FLOOR) : tasteN[sku] ?? 0;
      s = PERSONAL_WEIGHT * t + BUSINESS_WEIGHT * biz(sku);
    }
    score.set(sku, s);
  }
  const order = Array.from(universe).sort(
    (a, b) => score.get(b)! - score.get(a)! || biz(b) - biz(a) || a.localeCompare(b)
  );
  return { order, favorite };
}
