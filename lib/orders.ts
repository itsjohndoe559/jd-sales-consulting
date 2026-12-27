// DELIVERY ORDERS - pure config + math, safe to import from client or server.
// The server always re-runs quoteOrder() with prices from the products
// table; the browser's copy is only for showing the customer a live total.

import type { LineItem, PaymentMethod } from './types';
import { BUSINESS_TIMEZONE, businessDateStr, addDaysToDateStr } from './format';

// ---------------------------------------------------------------------------
// Payment options
// ---------------------------------------------------------------------------

export type OrderPaymentMethod = 'Cash' | 'Zelle' | 'Apple Pay' | 'Cash App' | 'PayPal' | 'Card';

export const ORDER_PAYMENT_OPTIONS: {
  method: OrderPaymentMethod;
  fee: number;
  /** payment_method written to `transactions` when the order is delivered. */
  txnMethod: PaymentMethod;
}[] = [
  { method: 'Cash', fee: 0, txnMethod: 'Cash' },
  { method: 'Zelle', fee: 0, txnMethod: 'Zelle' },
  { method: 'Apple Pay', fee: 0, txnMethod: 'Apple Pay' },
  { method: 'Cash App', fee: 1, txnMethod: 'Cash App' },
  { method: 'PayPal', fee: 1, txnMethod: 'PayPal' },
  // Card is run through Square at the door, so it lands as 'Square' in
  // transactions (Digital channel in channelFor3).
  { method: 'Card', fee: 1, txnMethod: 'Square' },
];

export function paymentOption(method: string) {
  return ORDER_PAYMENT_OPTIONS.find((o) => o.method === method) ?? null;
}

// ---------------------------------------------------------------------------
// Delivery area + fees
// ---------------------------------------------------------------------------
// The set delivery area, in the order the city dropdown shows it. A city
// that isn't listed can't be selected - that's how "we don't deliver past
// that" is enforced. Edit here to change fees or add/remove cities.

export const DELIVERY_AREAS: { city: string; fee: number }[] = [
  { city: 'Visalia', fee: 0 },
  { city: 'Goshen', fee: 0 },
  { city: 'Farmersville', fee: 10 },
  { city: 'Tulare', fee: 10 },
  { city: 'Exeter', fee: 10 },
  { city: 'Ivanhoe', fee: 10 },
  { city: 'Lemon Cove', fee: 15 },
  { city: 'Dinuba', fee: 20 },
  { city: 'Orosi', fee: 20 },
  { city: 'Woodlake', fee: 20 },
  { city: 'Hanford', fee: 25 }
];

export const DELIVERY_CITIES = DELIVERY_AREAS.map((a) => a.city);

/** Delivery areas cheapest first (ties keep DELIVERY_AREAS order), for the city dropdown. */
export function deliveryAreasByFee() {
  return [...DELIVERY_AREAS].sort((a, b) => a.fee - b.fee);
}

/** "Visalia (FREE)", "Hanford ($25)" - always built from the current fees. */
export function deliveryAreaLabel(a: { city: string; fee: number }) {
  const fee = a.fee === 0 ? 'FREE' : `$${Number.isInteger(a.fee) ? a.fee : a.fee.toFixed(2)}`;
  return `${a.city} (${fee})`;
}

export function deliveryFeeFor(city: string): number | null {
  return DELIVERY_AREAS.find((a) => a.city === city)?.fee ?? null;
}

// ===========================================================================
// CATEGORY NAMES - edit these 3 names to rename the filter buttons on /order
// (and the Category dropdown in Inventory > Order Page). Keep them short so
// they fit on a phone. Order matters: products store 1, 2 or 3
// (products.category), so renaming a slot keeps its products in it.
// ===========================================================================
export const CATEGORY_NAMES = ['PENS', 'VAPES', 'OTHER'];

export const CATEGORY_SLOTS = [1, 2, 3] as const;

// ---------------------------------------------------------------------------
// Statuses
// ---------------------------------------------------------------------------

export type OrderStatus = 'new' | 'accepted' | 'on_the_way' | 'delivered' | 'cancelled';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Order Received',
  accepted: 'Accepted',
  on_the_way: 'On The Way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** The happy-path steps shown on the customer's status screen. */
export const STATUS_STEPS: OrderStatus[] = ['new', 'accepted', 'on_the_way', 'delivered'];

export const OPEN_STATUSES: OrderStatus[] = ['new', 'accepted', 'on_the_way'];

/** Admin actions and the statuses each one is allowed from. */
export const ORDER_ACTIONS = {
  accept: { to: 'accepted', from: ['new'] },
  on_the_way: { to: 'on_the_way', from: ['accepted'] },
  delivered: { to: 'delivered', from: ['accepted', 'on_the_way'] },
  cancel: { to: 'cancelled', from: ['new', 'accepted', 'on_the_way'] },
} as const satisfies Record<string, { to: OrderStatus; from: readonly OrderStatus[] }>;

export type OrderAction = keyof typeof ORDER_ACTIONS;

export const STATUS_TIMESTAMP: Partial<Record<OrderStatus, keyof Order>> = {
  accepted: 'accepted_at',
  on_the_way: 'on_the_way_at',
  delivered: 'delivered_at',
  cancelled: 'cancelled_at',
};

// ---------------------------------------------------------------------------
// Types + math
// ---------------------------------------------------------------------------

/** Order line item - a LineItem plus the customer-facing tag it was ordered under. */
export type OrderItem = LineItem & {
  tag?: string;
  flavor?: string;
  /** Pre-sale price when the item was on sale at order time (for the Holiday Sale line). */
  oldPrice?: number;
  /** "2 For" price when the item had a bundle at order time. */
  bundlePrice?: number;
};

export type Order = {
  id: string;
  order_number: number;
  public_token: string;
  customer_name: string;
  phone: string;
  address_line: string;
  city: string;
  zip: string;
  notes: string | null;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  payment_fee: number;
  total: number;
  payment_method: OrderPaymentMethod;
  status: OrderStatus;
  accepted_at: string | null;
  on_the_way_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  transaction_id: string | null;
  customer_id?: string | null; // customers.id (accounts)
  /** Holiday Sale / Bundle Deal lines at order time (orders.discounts). */
  discounts?: Discount[] | null;
  /** Added by getOrders/getOpenOrders: no earlier DELIVERED order for this customer. */
  new_customer?: boolean;
  /** Added by getOrders/getOpenOrders: the customer's current tier (accounts only). */
  tier?: import('./tiers').CustomerTier | null;
  /** Added by getOrders: the customer's review once delivered. */
  review?: { rating: number; feedback: string | null } | null;
  created_at: string;
  updated_at: string;
};

/** What the customer's status page is allowed to see. */
export type PublicOrder = Pick<
  Order,
  | 'order_number'
  | 'customer_name'
  | 'phone'
  | 'address_line'
  | 'city'
  | 'zip'
  | 'items'
  | 'subtotal'
  | 'delivery_fee'
  | 'payment_fee'
  | 'total'
  | 'payment_method'
  | 'status'
  | 'created_at'
  | 'accepted_at'
  | 'on_the_way_at'
  | 'delivered_at'
  | 'cancelled_at'
  | 'cancel_reason'
  | 'discounts'
>;

/** JD Sales' Snapchat, shown on the order status screen + open-sign pop-up. */
export const SHOP_SNAPCHAT = 'jd_resellz';
export const SHOP_SNAPCHAT_URL = `https://www.snapchat.com/add/${SHOP_SNAPCHAT}`;

/** JD Sales customer service number (digits only), shown in the sign pop-up. */
export const SHOP_PHONE = '5593066338';

/**
 * Seasonal look on the customer /order site (components/order/Holiday.tsx):
 * - 'newyear': gold stars strip, fireworks + confetti, party hat on the J,
 *   gold progress bar, countdown to midnight Pacific. Turns itself off after
 *   NEW_YEAR_THEME_ENDS (end of New Year's Day, Pacific).
 * - 'christmas': lights, snow, Santa hat, candy-cane progress bar.
 * - null: no theme.
 */
export const HOLIDAY_THEME: 'newyear' | 'christmas' | null = 'newyear';
/** Midnight Jan 1 2027 in America/Los_Angeles (PST = UTC-8). */
export const NEW_YEAR_AT = '2027-01-01T08:00:00Z';
/** New Year theme switches itself off at the end of Jan 1 Pacific. */
export const NEW_YEAR_THEME_ENDS = '2027-01-02T08:00:00Z';

/** Which seasonal theme is showing right now. */
export function activeTheme(now = Date.now()): 'newyear' | 'christmas' | null {
  if (HOLIDAY_THEME === 'newyear' && now >= new Date(NEW_YEAR_THEME_ENDS).getTime()) return null;
  return HOLIDAY_THEME;
}

/** Menu badge for items on sale (the filter chip is still DEALS). */
export const SALE_BADGE_LABEL = 'PRICE DROP';

// ---------------------------------------------------------------------------
// Customer contact + accounts
// ---------------------------------------------------------------------------
// An account is a contact (phone / Instagram / Snapchat) + a name. The
// contact is the account key: phone = 10 digits, handles = lowercase
// username without the @. orders.phone keeps a readable form of it:
// "5595551234", "ig: name" or "snap: name".

export type ContactType = 'phone' | 'ig' | 'snap';
export const CONTACT_TYPES: ContactType[] = ['phone', 'ig', 'snap'];
export const CONTACT_LABELS: Record<ContactType, string> = { phone: 'Phone', ig: 'Instagram', snap: 'Snapchat' };

/** Account key for a contact, or null if it isn't usable yet. */
export function normalizeAccountContact(type: ContactType, raw: string): string | null {
  if (type === 'phone') {
    let d = raw.replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
    return d.length === 10 ? d : null;
  }
  const u = raw.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
  return /^[a-z0-9._-]{1,30}$/.test(u) ? u : null;
}

/** What gets stored in orders.phone. */
export function contactString(type: ContactType, value: string) {
  return type === 'phone' ? value : `${type}: ${value}`;
}

/** Reads orders.phone back (also understands older free-text entries). */
export function parseContactString(s: string): { type: ContactType; value: string } | null {
  const t = (s ?? '').trim();
  if (/^\d{10}$/.test(t)) return { type: 'phone', value: t };
  const ig = t.match(/^(?:ig|insta(?:gram)?)\s*[:\-]?\s*@?([A-Za-z0-9._-]{1,30})$/i);
  if (ig) return { type: 'ig', value: ig[1].toLowerCase() };
  const sn = t.match(/^(?:snap(?:chat)?|sc)\s*[:\-]?\s*@?([A-Za-z0-9._-]{1,30})$/i);
  if (sn) return { type: 'snap', value: sn[1].toLowerCase() };
  const last = t.match(/@?([A-Za-z0-9._-]{2,30})\s*$/)?.[1];
  return last ? { type: 'snap', value: last.toLowerCase() } : null;
}

/** (559) 555-1234 or @username. */
export function prettyContact(type: ContactType, value: string) {
  return type === 'phone' ? formatPhone(value) : `@${value}`;
}

/** How a customer's contact reads back to them: (559) 555-1234 or @handle. */
export function contactDisplay(contact: string) {
  const c = parseContactString(contact);
  return c ? prettyContact(c.type, c.value) : contact;
}

/** Order Admin / email label: "(559) 555-1234", "Instagram: @name", "Snap: @name". */
export function contactLabel(contact: string) {
  const c = parseContactString(contact);
  if (!c) return contact;
  if (c.type === 'phone') return formatPhone(c.value);
  return `${c.type === 'ig' ? 'Instagram' : 'Snap'}: @${c.value}`;
}

/** Max units of one SKU per order (also caps how much stock the menu reveals). */
export const MAX_QTY_PER_ITEM = 10;

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/**
 * Totals for checkout. `subtotal` = what the items cost after every
 * discount (sale prices are already in `price`; bundle savings come off via
 * `bundleDiscount`). Delivery + payment fees go on top.
 */
export function quoteOrder(
  items: { price: number; qty: number }[],
  city: string,
  method: string,
  bundleDiscount = 0
) {
  const subtotal = round2(items.reduce((s, i) => s + i.price * i.qty, 0) - bundleDiscount);
  const deliveryFee = deliveryFeeFor(city) ?? 0;
  const paymentFee = paymentOption(method)?.fee ?? 0;
  return {
    subtotal,
    deliveryFee,
    paymentFee,
    total: round2(subtotal + deliveryFee + paymentFee),
  };
}

export function formatPhone(digits: string) {
  const d = digits.replace(/\D/g, '');
  if (d.length !== 10) return digits;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/**
 * The "Phone / Snap" box. Anything that looks like a phone
 * number must be a full 10-digit number and is stored as digits only;
 * anything else is kept as typed (a Snapchat username). Stored in
 * orders.phone either way. Returns null when it isn't usable yet.
 */
export function normalizeContact(raw: string): string | null {
  const v = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!v) return null;
  if (/^[\d\s()+.\-]+$/.test(v)) {
    let d = v.replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
    return d.length === 10 ? d : null;
  }
  return v.length >= 2 ? v : null;
}

export function isPhoneContact(v: string) {
  return /^\d{10}$/.test(v);
}

// ---------------------------------------------------------------------------
// Flavors (different styles of the same item - one SKU, shared stock)
// ---------------------------------------------------------------------------

/** products.flavors is one flavor per line. */
export function parseFlavors(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of (text ?? '').split(/\r?\n/)) {
    const f = line.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (f && !seen.has(f.toLowerCase())) {
      seen.add(f.toLowerCase());
      out.push(f);
    }
  }
  return out.slice(0, 40);
}

/** Cart key for one SKU + flavor line. */
export function cartKey(sku: string, flavor?: string | null) {
  return flavor ? `${sku}::${flavor}` : sku;
}

export function itemLabel(i: { tag?: string; name: string; flavor?: string }) {
  const base = i.tag || i.name;
  return i.flavor ? `${base} · ${i.flavor}` : base;
}

/**
 * Transactions/invoices keep one plain LineItem per SKU, so flavor lines
 * for the same SKU are merged (flavor detail stays on the order).
 */
export function mergeForSale(items: OrderItem[]): LineItem[] {
  const by = new Map<string, { line: LineItem; bundlePrice?: number }>();
  for (const i of items) {
    const cur = by.get(i.sku);
    if (cur) cur.line.qty += i.qty;
    else by.set(i.sku, { line: { sku: i.sku, name: i.name, price: i.price, qty: i.qty }, bundlePrice: i.bundlePrice });
  }
  // Bundled pairs are recorded at half the bundle price each, so the
  // transaction total (sum of its lines) equals what the customer paid.
  const out: LineItem[] = [];
  for (const { line, bundlePrice } of Array.from(by.values())) {
    const pairs = validBundle(line.price, bundlePrice) ? Math.floor(line.qty / BUNDLE_SIZE) : 0;
    if (pairs > 0) {
      out.push({ ...line, price: (bundlePrice as number) / BUNDLE_SIZE, qty: pairs * BUNDLE_SIZE });
      if (line.qty - pairs * BUNDLE_SIZE > 0) out.push({ ...line, qty: line.qty - pairs * BUNDLE_SIZE });
    } else out.push(line);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Store open / closed (store_status table, one row)
// ---------------------------------------------------------------------------

export type StoreStatus = { isOpen: boolean; backAt: string | null };

/** "Today At 4:00 PM", "Tomorrow At 10:00 AM", "Sat, Nov 30 At 2:00 PM" (Pacific). */
export function formatBackAt(iso: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: BUSINESS_TIMEZONE });
  const day = businessDateStr(iso);
  const today = businessDateStr(new Date().toISOString());
  if (day === today) return `Today At ${time}`;
  if (day === addDaysToDateStr(today, 1)) return `Tomorrow At ${time}`;
  const date = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: BUSINESS_TIMEZONE });
  return `${date} At ${time}`;
}

/**
 * Buttons for reaching a customer. Phone -> Call + Text,
 * Instagram -> their profile, Snapchat -> their Snap.
 */
export function contactLinks(contact: string): { label: string; href: string }[] {
  const c = parseContactString(contact);
  if (!c) return [];
  if (c.type === 'phone') {
    return [
      { label: 'Call', href: `tel:${c.value}` },
      { label: 'Text', href: `sms:${c.value}` },
    ];
  }
  if (c.type === 'ig') return [{ label: 'Instagram', href: `https://instagram.com/${encodeURIComponent(c.value)}` }];
  return [{ label: 'Snap', href: `https://www.snapchat.com/add/${encodeURIComponent(c.value)}` }];
}

export function directionsUrl(address: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

// ---------------------------------------------------------------------------
// Cancel reasons (Order Admin -> Cancel). Stored as orders.cancel_reason.
// ---------------------------------------------------------------------------

export const CANCEL_REASONS = ['Changed Item', 'Not Verified', 'Other'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** Older free-text reasons count as "Other". */
export function isNotVerified(reason: string | null | undefined) {
  return (reason ?? '').trim().toLowerCase() === 'not verified';
}

// ---------------------------------------------------------------------------
// Sales + bundles ("2 FOR $40")
// ---------------------------------------------------------------------------
// Edit these labels to rename the discount lines customers see.

export const SALE_DISCOUNT_LABEL = 'Holiday Sale';
export const BUNDLE_DISCOUNT_LABEL = 'Bundle Deal';
export const BUNDLE_SIZE = 2;

/** A bundle only counts if it actually saves money vs. buying 2 at the current price. */
export function validBundle(price: number, bundlePrice: number | null | undefined): bundlePrice is number {
  return typeof bundlePrice === 'number' && bundlePrice > 0 && bundlePrice < price * BUNDLE_SIZE;
}

export type Discount = { label: string; amount: number };

/**
 * Cart math shared by the order page, checkout, the server and receipts.
 * Each pair of the same SKU (any flavors) gets the bundle price; a leftover
 * single is normal (or sale) price.
 *   original  = what it'd cost at full price
 *   discounts = Holiday Sale (old - sale) and Bundle Deal (2 x price - bundle)
 *   subtotal  = what they pay for the items (before delivery / fees)
 */
export function priceCart(
  lines: { sku: string; price: number; qty: number; oldPrice?: number | null; bundlePrice?: number | null }[]
) {
  let original = 0;
  let sale = 0;
  const perSku = new Map<string, { qty: number; price: number; bundlePrice?: number | null }>();
  for (const l of lines) {
    const old = l.oldPrice && l.oldPrice > l.price ? l.oldPrice : l.price;
    original += old * l.qty;
    sale += (old - l.price) * l.qty;
    const cur = perSku.get(l.sku);
    if (cur) cur.qty += l.qty;
    else perSku.set(l.sku, { qty: l.qty, price: l.price, bundlePrice: l.bundlePrice });
  }
  let bundle = 0;
  for (const s of Array.from(perSku.values())) {
    if (!validBundle(s.price, s.bundlePrice)) continue;
    bundle += Math.floor(s.qty / BUNDLE_SIZE) * (s.price * BUNDLE_SIZE - s.bundlePrice);
  }
  const discounts: Discount[] = [];
  if (sale > 0.004) discounts.push({ label: SALE_DISCOUNT_LABEL, amount: round2(sale) });
  if (bundle > 0.004) discounts.push({ label: BUNDLE_DISCOUNT_LABEL, amount: round2(bundle) });
  return {
    original: round2(original),
    discounts,
    bundleDiscount: round2(bundle),
    subtotal: round2(original - sale - bundle),
  };
}
