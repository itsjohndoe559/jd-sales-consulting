'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { money } from '@/lib/format';
import { rankBySkuThenName } from '@/lib/search';
import {
  DELIVERY_ZONES,
  ORDER_PAYMENT_OPTIONS,
  quoteOrder,
  deliveryFeeFor,
  type OrderPaymentMethod,
} from '@/lib/orders';

type MenuItem = { sku: string; name: string; price: number; available: number };

export const LAST_ORDER_KEY = 'jd-last-order';

const inputCls =
  'w-full bg-paper border border-line rounded px-3 py-2.5 text-base focus:outline-none focus:border-slate';

export default function OrderForm() {
  const router = useRouter();
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [menuError, setMenuError] = useState('');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [zip, setZip] = useState('');
  const [notes, setNotes] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [method, setMethod] = useState<OrderPaymentMethod | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lastOrder, setLastOrder] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/order/menu', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.menu) setMenu(d.menu);
        else setMenuError(d.error ?? 'Menu is unavailable right now.');
      })
      .catch(() => setMenuError('Menu is unavailable right now.'));
    try {
      setLastOrder(localStorage.getItem(LAST_ORDER_KEY));
    } catch {}
  }, []);

  const sortedMenu = useMemo(() => {
    if (!menu) return [];
    const ranked = rankBySkuThenName(menu, query, (m) => m.sku, (m) => m.name);
    // With no search, show what's in stock first, alphabetically.
    if (!query.trim()) {
      return [...ranked].sort(
        (a, b) => Number(b.available > 0) - Number(a.available > 0) || a.name.localeCompare(b.name)
      );
    }
    return ranked;
  }, [menu, query]);

  const cartItems = useMemo(
    () =>
      (menu ?? [])
        .filter((m) => cart[m.sku])
        .map((m) => ({ sku: m.sku, name: m.name, price: m.price, qty: cart[m.sku] })),
    [menu, cart]
  );
  const unitCount = cartItems.reduce((s, i) => s + i.qty, 0);
  const quote = quoteOrder(cartItems, city, method ?? '');
  const zoneFee = city ? deliveryFeeFor(city) : null;

  function setQty(item: MenuItem, qty: number) {
    setCart((prev) => {
      const next = { ...prev };
      const q = Math.max(0, Math.min(item.available, qty));
      if (q === 0) delete next[item.sku];
      else next[item.sku] = q;
      return next;
    });
  }

  const phoneDigits = phone.replace(/\D/g, '');
  const missing: string[] = [];
  if (unitCount === 0) missing.push('add an item');
  if (!name.trim()) missing.push('name');
  if (phoneDigits.length < 10) missing.push('phone');
  if (address.trim().length < 4) missing.push('street address');
  if (!city) missing.push('city');
  if (!/^\d{5}$/.test(zip.trim())) missing.push('ZIP');
  if (!method) missing.push('payment');
  const canSubmit = missing.length === 0 && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          address,
          city,
          zip: zip.trim(),
          notes,
          website,
          payment_method: method,
          items: cartItems.map((i) => ({ sku: i.sku, qty: i.qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong. Please try again.');
        setSubmitting(false);
        return;
      }
      try {
        localStorage.setItem(LAST_ORDER_KEY, data.token);
      } catch {}
      router.push(`/order/${data.token}`);
    } catch {
      setError('Network problem. Check your connection and try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {lastOrder && (
        <Link
          href={`/order/${lastOrder}`}
          className="card px-4 py-3 text-sm flex justify-between items-center hover:border-slate"
        >
          <span>Track your last order</span>
          <span className="text-slate">→</span>
        </Link>
      )}

      <div>
        <h1 className="text-2xl font-bold">Order for delivery</h1>
        <p className="text-sm text-slate mt-1">
          Free delivery in Visalia. Nearby cities have a flat delivery fee. All prices include tax.
        </p>
      </div>

      {/* 1. Items */}
      <section className="card p-4">
        <SectionTitle n={1} title="Pick your items" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by item or code"
          className={`${inputCls} mb-3`}
        />
        {menuError && <p className="text-sm text-jdred">{menuError}</p>}
        {!menu && !menuError && <p className="text-sm text-slate">Loading menu...</p>}
        {menu && sortedMenu.length === 0 && (
          <p className="text-sm text-slate">Nothing matches "{query}".</p>
        )}
        <div className="flex flex-col divide-y divide-line">
          {sortedMenu.map((m) => {
            const qty = cart[m.sku] ?? 0;
            const soldOut = m.available <= 0;
            return (
              <div key={m.sku} className={`flex items-center gap-3 py-3 ${soldOut ? 'opacity-50' : ''}`}>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{m.name}</div>
                  <div className="text-xs text-slate">
                    {m.sku} · {money(m.price)}
                  </div>
                </div>
                {soldOut ? (
                  <span className="text-xs text-slate uppercase tracking-wide">Sold out</span>
                ) : qty === 0 ? (
                  <button
                    onClick={() => setQty(m, 1)}
                    className="border border-line rounded-full px-4 py-1.5 text-sm hover:border-slate"
                  >
                    Add
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <QtyBtn label="Remove one" onClick={() => setQty(m, qty - 1)}>
                      −
                    </QtyBtn>
                    <span className="w-7 text-center tabular font-medium">{qty}</span>
                    <QtyBtn
                      label="Add one"
                      onClick={() => setQty(m, qty + 1)}
                      disabled={qty >= m.available}
                    >
                      +
                    </QtyBtn>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Delivery */}
      <section className="card p-4 flex flex-col gap-3">
        <SectionTitle n={2} title="Where are we delivering?" />
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls} />
        </Field>
        <Field label="Phone">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(559) 555-1234"
            className={inputCls}
          />
        </Field>
        <Field label="Street address">
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            autoComplete="street-address"
            placeholder="123 Main St, Apt 4"
            className={inputCls}
          />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Field label="City">
              <select value={city} onChange={(e) => setCity(e.target.value)} className={inputCls}>
                <option value="">Choose your city</option>
                {DELIVERY_ZONES.map((z) => (
                  <optgroup key={z.fee} label={z.label}>
                    {[...z.cities].sort().map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
          </div>
          <Field label="ZIP">
            <input
              value={zip}
              onChange={(e) => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))}
              inputMode="numeric"
              autoComplete="postal-code"
              className={inputCls}
            />
          </Field>
        </div>
        {city && (
          <p className="text-sm text-jdgreen">
            {zoneFee === 0 ? `Free delivery to ${city}` : `${money(zoneFee ?? 0)} delivery to ${city}`}
          </p>
        )}
        <p className="text-xs text-slate">Don't see your city? We don't deliver there yet.</p>
        <Field label="Notes (optional)">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Gate code, sizes, best time..."
            className={inputCls}
          />
        </Field>
        {/* Honeypot - hidden from people, bots fill it in. */}
        <input
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
          name="website"
        />
      </section>

      {/* 3. Payment */}
      <section className="card p-4">
        <SectionTitle n={3} title="How are you paying?" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {ORDER_PAYMENT_OPTIONS.map((o) => {
            const active = method === o.method;
            return (
              <button
                key={o.method}
                onClick={() => setMethod(o.method)}
                className={`text-left rounded border px-3 py-2.5 ${
                  active ? 'border-jdred bg-jdred/10' : 'border-line hover:border-slate'
                }`}
              >
                <div className="font-medium text-sm">{o.method}</div>
                <div className={`text-[11px] ${o.fee ? 'text-jdred' : 'text-slate'}`}>
                  {o.fee ? `+${money(o.fee)} fee` : 'No fee'}
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate mt-3">
          You pay when your order arrives.
          {method && ` ${ORDER_PAYMENT_OPTIONS.find((o) => o.method === method)?.hint}.`}
        </p>
      </section>

      {/* 4. Summary */}
      <section className="card p-4">
        <SectionTitle n={4} title="Your total" />
        {cartItems.length === 0 ? (
          <p className="text-sm text-slate">No items yet.</p>
        ) : (
          <div className="flex flex-col gap-1 text-sm">
            {cartItems.map((i) => (
              <Row key={i.sku} label={`${i.qty} × ${i.name}`} value={money(i.price * i.qty)} />
            ))}
            <div className="border-t border-line my-2" />
            <Row label="Items" value={money(quote.subtotal)} />
            <Row
              label="Delivery"
              value={!city ? 'Choose city' : quote.deliveryFee === 0 ? 'Free' : money(quote.deliveryFee)}
            />
            {quote.paymentFee > 0 && <Row label={`${method} fee`} value={money(quote.paymentFee)} />}
            <div className="flex justify-between text-lg font-bold mt-2">
              <span>Total</span>
              <span className="tabular">{money(quote.total)}</span>
            </div>
            <p className="text-xs text-slate">Tax included.</p>
          </div>
        )}
      </section>

      {/* Sticky place-order bar */}
      <div className="fixed bottom-0 inset-x-0 bg-ink border-t border-line z-30">
        <div className="max-w-2xl mx-auto px-4 py-3">
          {error && <p className="text-sm text-jdred mb-2">{error}</p>}
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40"
          >
            {submitting
              ? 'Placing order...'
              : unitCount === 0
              ? 'Add items to order'
              : `Place order · ${money(quote.total)}`}
          </button>
          {missing.length > 0 && unitCount > 0 && (
            <p className="text-[11px] text-slate text-center mt-1.5">Still need: {missing.join(', ')}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ n, title }: { n: number; title: string }) {
  return (
    <h2 className="font-semibold mb-3 flex items-center gap-2">
      <span className="w-6 h-6 rounded-full bg-jdred text-white text-xs flex items-center justify-center">
        {n}
      </span>
      {title}
    </h2>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-slate uppercase tracking-wide">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate">{label}</span>
      <span className="tabular">{value}</span>
    </div>
  );
}

function QtyBtn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="w-9 h-9 rounded-full border border-line text-lg leading-none disabled:opacity-30 hover:border-slate"
    >
      {children}
    </button>
  );
}
