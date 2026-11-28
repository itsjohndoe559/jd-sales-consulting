// DELIVERY ORDERS - pure config + math, safe to import from client or server.
// The server always re-runs quoteOrder() with prices from the products
// table; the browser's copy is only for showing the customer a live total.

import type { LineItem, PaymentMethod } from './types';

// ---------------------------------------------------------------------------
// Payment options
// ---------------------------------------------------------------------------

export type OrderPaymentMethod = 'Cash' | 'Zelle' | 'Apple Pay' | 'Cash App' | 'PayPal' | 'Card';

export const ORDER_PAYMENT_OPTIONS: {
  method: OrderPaymentMethod;
  fee: number;
  /** What the customer sees under the option. */
  hint: string;
  /** payment_method written to `transactions` when the order is delivered. */
  txnMethod: PaymentMethod;
}[] = [
  { method: 'Cash', fee: 0, hint: 'Pay cash at the door', txnMethod: 'Cash' },
  { method: 'Zelle', fee: 0, hint: 'Send when your order arrives', txnMethod: 'Zelle' },
  { method: 'Apple Pay', fee: 0, hint: 'Send when your order arrives', txnMethod: 'Apple Pay' },
  { method: 'Cash App', fee: 1, hint: '+$1 fee', txnMethod: 'Cash App' },
  { method: 'PayPal', fee: 1, hint: '+$1 fee', txnMethod: 'PayPal' },
  // Card is run through Square at the door, so it lands as 'Square' in
  // transactions (Digital channel in channelFor3).
  { method: 'Card', fee: 1, hint: '+$1 fee, tap or swipe at the door', txnMethod: 'Square' },
];

export function paymentOption(method: string) {
  return ORDER_PAYMENT_OPTIONS.find((o) => o.method === method) ?? null;
}

// ---------------------------------------------------------------------------
// Delivery zones (radius-based tiers out from Visalia)
// ---------------------------------------------------------------------------
// Edit this list to change who gets which fee. A city that isn't listed
// can't be selected, which is how "we don't deliver past that" is enforced.

export const DELIVERY_ZONES: { fee: number; label: string; cities: string[] }[] = [
  { fee: 0, label: 'Free delivery', cities: ['Visalia'] },
  { fee: 5, label: '$5 delivery', cities: ['Goshen', 'Farmersville', 'Tulare', 'Ivanhoe'] },
  {
    fee: 10,
    label: '$10 delivery',
    cities: ['Exeter', 'Dinuba', 'Hanford', 'Woodlake', 'Lindsay', 'Traver', 'Cutler', 'Orosi'],
  },
  {
    fee: 20,
    label: '$20 delivery',
    cities: [
      'Porterville',
      'Lemoore',
      'Reedley',
      'Kingsburg',
      'Selma',
      'Corcoran',
      'Tipton',
      'Pixley',
      'Strathmore',
      'Three Rivers',
      'Orange Cove',
      'Armona',
    ],
  },
];

export const DELIVERY_CITIES = DELIVERY_ZONES.flatMap((z) => z.cities);

export function deliveryFeeFor(city: string): number | null {
  const zone = DELIVERY_ZONES.find((z) => z.cities.includes(city));
  return zone ? zone.fee : null;
}

// ---------------------------------------------------------------------------
// Statuses
// ---------------------------------------------------------------------------

export type OrderStatus = 'new' | 'accepted' | 'on_the_way' | 'delivered' | 'cancelled';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Order received',
  accepted: 'Accepted',
  on_the_way: 'On the way',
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
  items: LineItem[];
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
  created_at: string;
  updated_at: string;
};

/** What the customer's status page is allowed to see. */
export type PublicOrder = Pick<
  Order,
  | 'order_number'
  | 'customer_name'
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
>;

/** Max units of one SKU per order (also caps how much stock the menu reveals). */
export const MAX_QTY_PER_ITEM = 10;

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function quoteOrder(items: LineItem[], city: string, method: string) {
  const subtotal = round2(items.reduce((s, i) => s + i.price * i.qty, 0));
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
