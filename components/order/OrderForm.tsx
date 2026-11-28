'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { money } from '@/lib/format';
import {
  DELIVERY_CITIES,
  MAX_QTY_PER_ITEM,
  ORDER_PAYMENT_OPTIONS,
  quoteOrder,
  type OrderPaymentMethod,
} from '@/lib/orders';
import { CartIcon, OrderHeader, ProgressBar } from './OrderChrome';
import PaymentEmblem from './PaymentEmblem';
import MiniMap from './MiniMap';

type MenuItem = { sku: string; tag: string; image: string | null; price: number; available: number };
type Step = 'items' | 'delivery';

export const LAST_ORDER_KEY = 'jd-last-order';
const DRAFT_KEY = 'jd-order-draft';

const SORTED_CITIES = [...DELIVERY_CITIES].sort();

const inputCls =
  'w-full bg-paper border border-line rounded-lg px-3 py-3 text-base focus:outline-none focus:border-slate';

type Draft = {
  cart: Record<string, number>;
  name: string;
  phone: string;
  street: string;
  apt: string;
  city: string;
  zip: string;
  notes: string;
};

const EMPTY_DRAFT: Draft = { cart: {}, name: '', phone: '', street: '', apt: '', city: '', zip: '', notes: '' };

export default function OrderForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('items');
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [menuError, setMenuError] = useState('');
  const [d, setD] = useState<Draft>(EMPTY_DRAFT);
  const [website, setWebsite] = useState(''); // honeypot
  const [method, setMethod] = useState<OrderPaymentMethod | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lastOrder, setLastOrder] = useState<string | null>(null);
  const loaded = useRef(false);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  // Load menu + any saved draft (survives a refresh mid-order).
  useEffect(() => {
    let draft = EMPTY_DRAFT;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) draft = { ...EMPTY_DRAFT, ...JSON.parse(raw) };
      setLastOrder(localStorage.getItem(LAST_ORDER_KEY));
    } catch {}

    fetch('/api/order/menu', { cache: 'no-store' })
      .then((r) => r.json())
      .then((res) => {
        if (!res.menu) {
          setMenuError(res.error ?? 'Menu Is Unavailable Right Now.');
          return;
        }
        const items: MenuItem[] = res.menu;
        // Drop anything from the saved cart that sold out since.
        const cart: Record<string, number> = {};
        for (const m of items) {
          const q = draft.cart[m.sku];
          if (q) cart[m.sku] = Math.min(q, m.available);
        }
        setMenu(items);
        setD({ ...draft, cart });
        loaded.current = true;
      })
      .catch(() => setMenuError('Menu Is Unavailable Right Now.'));
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {}
  }, [d]);

  // Phone back button moves between screens instead of leaving the page.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setStep(e.state?.orderStep === 'delivery' ? 'delivery' : 'items');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const cartItems = useMemo(
    () => (menu ?? []).filter((m) => d.cart[m.sku]).map((m) => ({ ...m, qty: d.cart[m.sku] })),
    [menu, d.cart]
  );
  const unitCount = cartItems.reduce((s, i) => s + i.qty, 0);
  const quote = quoteOrder(cartItems, d.city, method ?? '');

  const phoneDigits = d.phone.replace(/\D/g, '');
  const addressDone =
    d.name.trim().length > 0 &&
    phoneDigits.length >= 10 &&
    d.street.trim().length >= 4 &&
    !!d.city &&
    /^\d{5}$/.test(d.zip);
  const canSubmit = unitCount > 0 && addressDone && !!method && !submitting;

  function setQty(item: MenuItem, qty: number) {
    const cap = Math.min(item.available, MAX_QTY_PER_ITEM);
    const q = Math.max(0, Math.min(cap, qty));
    setD((prev) => {
      const cart = { ...prev.cart };
      if (q === 0) delete cart[item.sku];
      else cart[item.sku] = q;
      return { ...prev, cart };
    });
  }

  function goDelivery() {
    if (unitCount === 0) return;
    setStep('delivery');
    window.history.pushState({ orderStep: 'delivery' }, '');
    window.scrollTo(0, 0);
  }

  function goItems() {
    if (window.history.state?.orderStep === 'delivery') window.history.back();
    else setStep('items');
    window.scrollTo(0, 0);
  }

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: d.name,
          phone: d.phone,
          address: d.apt.trim() ? `${d.street.trim()}, ${d.apt.trim()}` : d.street,
          city: d.city,
          zip: d.zip,
          notes: d.notes,
          website,
          payment_method: method,
          items: cartItems.map((i) => ({ sku: i.sku, qty: i.qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Something Went Wrong. Please Try Again.');
        setSubmitting(false);
        return;
      }
      try {
        localStorage.setItem(LAST_ORDER_KEY, data.token);
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.push(`/order/${data.token}`);
    } catch {
      setError('Connection Problem. Please Try Again.');
      setSubmitting(false);
    }
  }

  const mapQuery =
    d.street.trim().length >= 4 && d.city
      ? `${d.street.trim()}, ${d.city}, CA ${d.zip}`
      : d.city
      ? `${d.city}, CA`
      : 'Visalia, CA';

  return (
    <>
      <div className="sticky top-0 z-30 bg-ink border-b border-line">
        <OrderHeader
          right={
            <button
              onClick={goDelivery}
              disabled={unitCount === 0}
              aria-label={`Cart, ${unitCount} Items`}
              className="p-2 text-white disabled:text-slate"
            >
              <CartIcon count={unitCount} />
            </button>
          }
        />
        <ProgressBar step={step === 'items' ? 0 : addressDone ? 2 : 1} full={step === 'delivery' && addressDone && !!method} />
      </div>

      <main className="max-w-2xl mx-auto px-4 pt-5 pb-36">
        {step === 'items' ? (
          <>
            {lastOrder && (
              <Link
                href={`/order/${lastOrder}`}
                className="card px-4 py-3 mb-4 text-sm flex justify-between items-center hover:border-slate"
              >
                <span>Track Your Last Order</span>
                <span className="text-slate">→</span>
              </Link>
            )}
            <h1 className="text-2xl font-bold mb-4">Pick Your Items</h1>
            {menuError && <p className="text-sm text-jdred">{menuError}</p>}
            {!menu && !menuError && <p className="text-sm text-slate">Loading...</p>}
            {menu && menu.length === 0 && <p className="text-slate">Everything Is Sold Out Right Now.</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {menu?.map((m) => {
                const qty = d.cart[m.sku] ?? 0;
                const atMax = qty >= Math.min(m.available, MAX_QTY_PER_ITEM);
                return (
                  <div
                    key={m.sku}
                    className={`card overflow-hidden flex flex-col ${qty > 0 ? 'border-jdred' : ''}`}
                  >
                    <ProductImage src={m.image} alt={m.tag} />
                    <div className="p-3 flex flex-col gap-2 flex-1">
                      <div className="flex-1">
                        <div className="font-semibold text-sm leading-snug">{m.tag}</div>
                        <div className="text-sm text-slate tabular mt-0.5">{money(m.price)}</div>
                      </div>
                      <div className="flex items-center justify-between bg-paper rounded-full p-1">
                        <StepBtn label={`Remove One ${m.tag}`} disabled={qty === 0} onClick={() => setQty(m, qty - 1)}>
                          −
                        </StepBtn>
                        <span className="tabular font-semibold">{qty}</span>
                        <StepBtn label={`Add One ${m.tag}`} disabled={atMax} onClick={() => setQty(m, qty + 1)}>
                          +
                        </StepBtn>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-5">
            <button onClick={goItems} className="self-start text-sm text-slate hover:text-white">
              ‹ Back To Items
            </button>
            <h1 className="text-2xl font-bold -mt-2">Where Are We Delivering To?</h1>

            <MiniMap query={mapQuery} zoom={d.street.trim().length >= 4 && d.city ? 15 : 12} />

            <section className="card p-4 flex flex-col gap-3">
              <Field label="Street Address">
                <input
                  value={d.street}
                  onChange={(e) => set('street', e.target.value)}
                  autoComplete="address-line1"
                  placeholder="123 Main St"
                  className={inputCls}
                />
              </Field>
              <Field label="Apt / Suite">
                <input
                  value={d.apt}
                  onChange={(e) => set('apt', e.target.value)}
                  autoComplete="address-line2"
                  className={inputCls}
                />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Field label="City">
                    <select value={d.city} onChange={(e) => set('city', e.target.value)} className={inputCls}>
                      <option value="">Choose City</option>
                      {SORTED_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="ZIP">
                  <input
                    value={d.zip}
                    onChange={(e) => set('zip', e.target.value.replace(/\D/g, '').slice(0, 5))}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    className={inputCls}
                  />
                </Field>
              </div>
              <Field label="Name">
                <input
                  value={d.name}
                  onChange={(e) => set('name', e.target.value)}
                  autoComplete="name"
                  className={inputCls}
                />
              </Field>
              <Field label="Phone">
                <input
                  value={d.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className={inputCls}
                />
              </Field>
              <Field label="Notes">
                <textarea
                  value={d.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  rows={2}
                  placeholder="Gate Code, Sizes, Best Time..."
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

            <section className="card p-4">
              <div className="flex justify-between items-center mb-2">
                <h2 className="font-semibold">Your Cart</h2>
                <button onClick={goItems} className="text-sm text-jdred">
                  Edit
                </button>
              </div>
              <div className="flex flex-col gap-1 text-sm">
                {cartItems.map((i) => (
                  <Row key={i.sku} label={`${i.qty} × ${i.tag}`} value={money(i.price * i.qty)} />
                ))}
              </div>
            </section>

            {addressDone && (
              <>
                <section className="card p-4">
                  <h2 className="font-semibold mb-3">Payment</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {ORDER_PAYMENT_OPTIONS.map((o) => {
                      const active = method === o.method;
                      return (
                        <button
                          key={o.method}
                          onClick={() => setMethod(o.method)}
                          aria-pressed={active}
                          className={`flex items-center gap-3 rounded-lg border p-2.5 text-left ${
                            active ? 'border-jdred bg-jdred/10' : 'border-line hover:border-slate'
                          }`}
                        >
                          <PaymentEmblem method={o.method} size={36} />
                          <span className="font-medium text-sm">{o.method}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="card p-4 flex flex-col gap-1 text-sm">
                  <Row label="Items" value={money(quote.subtotal)} />
                  <Row label="Delivery" value={quote.deliveryFee === 0 ? 'Free' : money(quote.deliveryFee)} />
                  {quote.paymentFee > 0 && <Row label={`${method} Fee`} value={money(quote.paymentFee)} />}
                  <div className="flex justify-between text-lg font-bold mt-2">
                    <span>Total</span>
                    <span className="tabular">{money(quote.total)}</span>
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </main>

      {/* Bottom action bar */}
      <div className="fixed bottom-0 inset-x-0 bg-ink border-t border-line z-30">
        <div className="max-w-2xl mx-auto px-4 py-3">
          {error && <p className="text-sm text-jdred mb-2">{error}</p>}
          {step === 'items' ? (
            <button
              onClick={goDelivery}
              disabled={unitCount === 0}
              className="w-full bg-jdred text-white rounded-full py-3 px-5 font-semibold disabled:opacity-40 flex items-center justify-between"
            >
              <CartIcon count={unitCount} size={20} />
              <span>{unitCount === 0 ? 'Add Items To Continue' : 'Checkout'}</span>
              <span className="tabular">{unitCount > 0 ? money(quote.subtotal) : ''}</span>
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSubmit}
              className="w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40"
            >
              {submitting
                ? 'Placing Order...'
                : !addressDone
                ? 'Enter Your Address'
                : !method
                ? 'Choose Payment'
                : `Confirm Order · ${money(quote.total)}`}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function ProductImage({ src, alt }: { src: string | null; alt: string }) {
  if (!src) {
    return (
      <div className="aspect-square bg-paper flex items-center justify-center text-4xl font-bold">
        <span className="text-jdred/60">J</span>
        <span className="text-jdgreen/60">D</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className="aspect-square w-full object-cover bg-paper" />;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] text-slate tracking-wide">{label.toUpperCase()}</span>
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

function StepBtn({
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
      className="w-9 h-9 rounded-full bg-ink text-lg leading-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}
