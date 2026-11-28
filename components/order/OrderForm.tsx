'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/format';
import { rankBySkuThenName } from '@/lib/search';
import { addOrderToken } from '@/lib/orderHistory';
import {
  DELIVERY_CITIES,
  MAX_QTY_PER_ITEM,
  ORDER_PAYMENT_OPTIONS,
  CATEGORY_SLOTS,
  DEFAULT_CATEGORY_NAMES,
  normalizeContact,
  quoteOrder,
  type OrderPaymentMethod,
} from '@/lib/orders';
import { CartIcon, OrderHeader, ProgressBar } from './OrderChrome';
import PaymentEmblem from './PaymentEmblem';
import MiniMap from './MiniMap';
import PastOrders from './PastOrders';

type MenuItem = {
  sku: string;
  tag: string;
  image: string | null;
  price: number;
  deal: boolean;
  oldPrice: number | null;
  category: number | null;
  available: number;
};
type Step = 'items' | 'delivery' | 'payment';
type Filter = 'deals' | number | null; // number = category slot
type Sort = 'az' | 'asc' | 'desc';
const NEXT_SORT: Record<Sort, Sort> = { az: 'asc', asc: 'desc', desc: 'az' };

const DRAFT_KEY = 'jd-order-draft';
const STEP_INDEX: Record<Step, number> = { items: 0, delivery: 1, payment: 2 };

const inputCls =
  'w-full bg-paper border border-line rounded-lg px-3 py-3 text-base focus:outline-none focus:border-slate';

type Draft = {
  cart: Record<string, number>;
  city: string;
  name: string;
  street: string;
  phone: string;
  notes: string;
};

const EMPTY_DRAFT: Draft = { cart: {}, name: '', city: '', street: '', phone: '', notes: '' };

export default function OrderForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('items');
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [menuError, setMenuError] = useState('');
  const [d, setD] = useState<Draft>(EMPTY_DRAFT);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(null);
  const [sort, setSort] = useState<Sort>('az');
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORY_NAMES);
  const [website, setWebsite] = useState(''); // honeypot
  const [method, setMethod] = useState<OrderPaymentMethod | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const loaded = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  // Load menu + any saved draft (survives a refresh mid-order).
  useEffect(() => {
    let draft = EMPTY_DRAFT;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) draft = { ...EMPTY_DRAFT, ...JSON.parse(raw) };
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
          const q = Math.min(draft.cart[m.sku] ?? 0, m.available);
          if (q > 0) cart[m.sku] = q;
        }
        setMenu(items);
        if (Array.isArray(res.categories) && res.categories.length === 3) setCategories(res.categories);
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
    // Keep Next.js's own history fields (__NA etc.) - without them its router
    // treats Back as a foreign entry and reloads the page.
    window.history.replaceState({ ...window.history.state, orderStep: 'items' }, '');
    const onPop = (e: PopStateEvent) => {
      const s = e.state?.orderStep;
      setStep(s === 'delivery' || s === 'payment' ? s : 'items');
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const visibleMenu = useMemo(() => {
    if (!menu) return [];
    let list = menu;
    if (filter === 'deals') list = list.filter((m) => m.deal);
    else if (typeof filter === 'number') list = list.filter((m) => m.category === filter);
    // The menu arrives A-Z (sold out last); search ranking or a price sort
    // reorders it, but sold out always stays at the end.
    if (query.trim()) list = rankBySkuThenName(list, query, () => '', (m) => m.tag);
    if (sort !== 'az') {
      list = [...list].sort((a, b) => (sort === 'asc' ? a.price - b.price : b.price - a.price) || a.tag.localeCompare(b.tag));
    }
    return [...list.filter((m) => m.available > 0), ...list.filter((m) => m.available <= 0)];
  }, [menu, filter, query, sort]);

  const cartItems = useMemo(
    () => (menu ?? []).filter((m) => d.cart[m.sku]).map((m) => ({ ...m, qty: d.cart[m.sku] })),
    [menu, d.cart]
  );
  const unitCount = cartItems.reduce((s, i) => s + i.qty, 0);
  const quote = quoteOrder(cartItems, d.city, method ?? '');

  // What's still missing on the Delivery screen, in the order the fields appear.
  const missing: string[] = [];
  if (!d.name.trim()) missing.push('Name');
  if (!d.city) missing.push('City');
  if (d.street.trim().length < 4) missing.push('Address');
  if (!normalizeContact(d.phone)) missing.push('Phone / IG / Snap');
  const addressDone = missing.length === 0;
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

  function go(next: Step) {
    if (next === step) return;
    if (STEP_INDEX[next] > STEP_INDEX[step]) {
      window.history.pushState({ ...window.history.state, orderStep: next }, '');
      setStep(next);
      window.scrollTo(0, 0);
    } else {
      // Going back: use real history so the phone's back button stays in sync.
      window.history.go(STEP_INDEX[next] - STEP_INDEX[step]);
    }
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
          phone: d.phone,
          address: d.street,
          city: d.city,
          name: d.name,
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
      addOrderToken(data.token);
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.replace(`/order/${data.token}`);
    } catch {
      setError('Connection Problem. Please Try Again.');
      setSubmitting(false);
    }
  }

  const mapQuery =
    d.street.trim().length >= 4 && d.city
      ? `${d.street.trim()}, ${d.city}, CA`
      : d.city
      ? `${d.city}, CA`
      : 'Visalia, CA';

  return (
    <>
      <div className="sticky top-0 z-30 bg-ink border-b border-line">
        <OrderHeader
          right={
            <button
              onClick={() => step === 'items' && unitCount > 0 && go('delivery')}
              disabled={unitCount === 0}
              aria-label={`Cart, ${unitCount} Items`}
              className="p-2 text-white disabled:text-slate"
            >
              <CartIcon count={unitCount} />
            </button>
          }
        />
        <ProgressBar step={STEP_INDEX[step]} full={step === 'payment' && !!method} />
      </div>

      <main className="max-w-2xl mx-auto px-4 pt-5 pb-36">
        {step === 'items' && (
          <>
            <PastOrders />

            <div className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 mb-4">
              <span aria-hidden="true" />
              <h1 className="flex items-center justify-center gap-2 min-[380px]:gap-2.5 text-xl min-[380px]:text-2xl font-bold text-center whitespace-nowrap">
                <MoneyBag />
                JD Sales Menu
              </h1>
              <button
                onClick={() => {
                  setSearchOpen((o) => !o);
                  if (searchOpen) setQuery('');
                }}
                aria-label={searchOpen ? 'Close Search' : 'Search'}
                aria-expanded={searchOpen}
                className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                  searchOpen ? 'border-jdred text-white' : 'border-line text-slate hover:text-white'
                }`}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
              </button>
            </div>

            {searchOpen && (
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Items"
                className={`${inputCls} mb-3`}
              />
            )}

            {/* 5 equal columns so every button fits on a phone; long category names truncate. */}
            <div className="grid grid-cols-5 gap-1.5 mb-4">
              <Chip active={filter === 'deals'} onClick={() => setFilter(filter === 'deals' ? null : 'deals')}>
                DEALS
              </Chip>
              {CATEGORY_SLOTS.map((slot) => (
                <Chip key={slot} active={filter === slot} onClick={() => setFilter(filter === slot ? null : slot)}>
                  {categories[slot - 1]}
                </Chip>
              ))}
              <button
                onClick={() => setSort(NEXT_SORT[sort])}
                aria-label={
                  sort === 'az' ? 'Sort By Price' : sort === 'asc' ? 'Price Low To High' : 'Price High To Low'
                }
                className={`min-w-0 h-9 rounded-full text-[11px] min-[380px]:text-[13px] font-bold border flex items-center justify-center gap-0.5 ${
                  sort === 'az' ? 'border-line text-slate hover:text-white' : 'border-jdred text-white bg-jdred/15'
                }`}
              >
                <span className={sort === 'desc' ? 'text-jdred' : ''} aria-hidden="true">↓</span>
                <span aria-hidden="true">$</span>
                <span className={sort === 'asc' ? 'text-jdred' : ''} aria-hidden="true">↑</span>
              </button>
            </div>

            {menuError && <p className="text-sm text-jdred">{menuError}</p>}
            {!menu && !menuError && <p className="text-sm text-slate">Loading...</p>}
            {menu && visibleMenu.length === 0 && <p className="text-slate">No Items Match</p>}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {visibleMenu.map((m) => {
                const qty = d.cart[m.sku] ?? 0;
                const soldOut = m.available <= 0;
                const atMax = qty >= Math.min(m.available, MAX_QTY_PER_ITEM);
                return (
                  <div
                    key={m.sku}
                    className={`card overflow-hidden flex flex-col ${qty > 0 ? 'border-jdred' : ''}`}
                  >
                    <div className="relative">
                      <ProductImage src={m.image} alt={m.tag} dim={soldOut} />
                      {soldOut ? (
                        <Badge className="bg-ink/90 text-white">SOLD OUT</Badge>
                      ) : (
                        m.deal && <Badge className="bg-jdred text-white">DEAL</Badge>
                      )}
                    </div>
                    <div className="p-3 flex flex-col gap-2 flex-1">
                      <div className="flex-1">
                        <div className={`font-semibold text-sm leading-snug ${soldOut ? 'text-slate' : ''}`}>
                          {m.tag}
                        </div>
                        <div className="text-sm tabular mt-0.5 flex items-baseline gap-1.5">
                          <span className={m.oldPrice && !soldOut ? 'text-jdred font-semibold' : 'text-slate'}>
                            {money(m.price)}
                          </span>
                          {m.oldPrice && (
                            <s className="text-xs text-slate" aria-label={`Was ${money(m.oldPrice)}`}>
                              {money(m.oldPrice)}
                            </s>
                          )}
                        </div>
                      </div>
                      {soldOut ? (
                        <div className="h-11 rounded-full bg-paper flex items-center justify-center text-xs tracking-widest text-slate">
                          SOLD OUT
                        </div>
                      ) : (
                        <div className="flex items-center justify-between bg-paper rounded-full p-1">
                          <StepBtn label={`Remove One ${m.tag}`} disabled={qty === 0} onClick={() => setQty(m, qty - 1)}>
                            −
                          </StepBtn>
                          <span className="tabular font-semibold">{qty}</span>
                          <StepBtn label={`Add One ${m.tag}`} disabled={atMax} onClick={() => setQty(m, qty + 1)}>
                            +
                          </StepBtn>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {step === 'delivery' && (
          <div className="flex flex-col gap-5">
            <button onClick={() => go('items')} className="self-start text-sm text-slate hover:text-white">
              ‹ Back To Items
            </button>
            <h1 className="text-2xl font-bold -mt-2">Where Are We Delivering To?</h1>

            <MiniMap query={mapQuery} zoom={d.street.trim().length >= 4 && d.city ? 15 : 12} />

            <section className="card p-4 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name">
                  <input
                    value={d.name}
                    onChange={(e) => set('name', e.target.value)}
                    autoComplete="name"
                    className={inputCls}
                  />
                </Field>
                <Field label="City">
                    <select value={d.city} onChange={(e) => set('city', e.target.value)} className={inputCls}>
                      <option value="">Choose City</option>
                      {DELIVERY_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                </Field>
              </div>
              <Field label="Address">
                <input
                  value={d.street}
                  onChange={(e) => set('street', e.target.value)}
                  autoComplete="street-address"
                  placeholder="123 Main St, Apt 4"
                  className={inputCls}
                />
              </Field>
              <Field label="Phone / Instagram / Snap">
                <input
                  value={d.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  autoComplete="tel"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="(559) 555-1234 Or @Username"
                  className={inputCls}
                />
              </Field>
              <Field label="Notes (Optional)">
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
          </div>
        )}

        {step === 'payment' && (
          <div className="flex flex-col gap-5">
            <button onClick={() => go('delivery')} className="self-start text-sm text-slate hover:text-white">
              ‹ Back To Delivery
            </button>
            <h1 className="text-2xl font-bold -mt-2">How Are You Paying?</h1>

            <div className="grid grid-cols-2 gap-2">
              {ORDER_PAYMENT_OPTIONS.map((o) => {
                const active = method === o.method;
                return (
                  <button
                    key={o.method}
                    onClick={() => setMethod(o.method)}
                    aria-pressed={active}
                    className={`flex items-center gap-3 rounded-lg border p-3 text-left ${
                      active ? 'border-jdred bg-jdred/10' : 'border-line bg-[#16181C] hover:border-slate'
                    }`}
                  >
                    <PaymentEmblem method={o.method} size={38} />
                    <span>
                      <span className="block font-medium">{o.method}</span>
                      {o.fee > 0 && (
                        <span className="block text-[11px] font-bold text-jdred leading-tight">
                          ${o.fee} FEE
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <section className="card p-4 text-sm">
              <div className="flex justify-between items-center mb-2">
                <h2 className="font-semibold text-base">Delivering To</h2>
                <button onClick={() => go('delivery')} className="text-jdred">
                  Edit
                </button>
              </div>
              <div className="font-medium">{d.name.trim()}</div>
              <div>{d.street.trim()}</div>
              <div className="text-slate">
                {d.city}, CA
              </div>
            </section>

            <section className="card p-4 flex flex-col gap-1 text-sm">
              <div className="flex justify-between items-center mb-2">
                <h2 className="font-semibold text-base">Your Cart</h2>
                <button onClick={() => go('items')} className="text-jdred">
                  Edit
                </button>
              </div>
              {cartItems.map((i) => (
                <Row key={i.sku} label={`${i.qty} × ${i.tag}`} value={money(i.price * i.qty)} />
              ))}
              <div className="border-t border-line my-2" />
              <Row label="Items" value={money(quote.subtotal)} />
              <Row label="Delivery" value={quote.deliveryFee === 0 ? 'Free' : money(quote.deliveryFee)} />
              {quote.paymentFee > 0 && <Row label={`${method} Fee`} value={money(quote.paymentFee)} />}
              <div className="flex justify-between text-lg font-bold mt-2">
                <span>Total</span>
                <span className="tabular">{money(quote.total)}</span>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Bottom action bar */}
      <div className="fixed bottom-0 inset-x-0 bg-ink border-t border-line z-30">
        <div className="max-w-2xl mx-auto px-4 py-3">
          {error && <p className="text-sm text-jdred mb-2">{error}</p>}
          {step === 'items' && (
            <button
              onClick={() => go('delivery')}
              disabled={unitCount === 0}
              className="w-full bg-jdred text-white rounded-full py-3 px-5 font-semibold disabled:opacity-40 flex items-center justify-between"
            >
              <CartIcon count={unitCount} size={20} />
              <span>{unitCount === 0 ? 'Add Items To Continue' : 'Checkout'}</span>
              <span className="tabular">{unitCount > 0 ? money(quote.subtotal) : ''}</span>
            </button>
          )}
          {step === 'delivery' && (
            <button
              onClick={() => go('payment')}
              disabled={!addressDone}
              className="w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40"
            >
              {addressDone ? 'Continue To Payment' : `Need ${missing.join(', ')}`}
            </button>
          )}
          {step === 'payment' && (
            <button
              onClick={submit}
              disabled={!canSubmit}
              className="w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40"
            >
              {submitting
                ? 'Placing Order...'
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

function ProductImage({ src, alt, dim }: { src: string | null; alt: string; dim?: boolean }) {
  if (!src) {
    return (
      <div className={`aspect-square bg-paper flex items-center justify-center text-4xl font-bold ${dim ? 'opacity-40' : ''}`}>
        <span className="text-jdred/60">J</span>
        <span className="text-jdgreen/60">D</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={`aspect-square w-full object-cover bg-paper ${dim ? 'grayscale opacity-40' : ''}`}
    />
  );
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span className={`absolute top-2 left-2 text-[10px] font-bold tracking-widest px-2 py-1 rounded ${className}`}>
      {children}
    </span>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={typeof children === 'string' ? children : undefined}
      className={`min-w-0 h-9 px-1 min-[380px]:px-1.5 rounded-full text-[11px] min-[380px]:text-[13px] font-medium border truncate ${
        active ? 'bg-jdred border-jdred text-white' : 'border-line text-slate hover:text-white'
      }`}
    >
      {children}
    </button>
  );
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

function MoneyBag() {
  return (
    <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true" className="shrink-0 drop-shadow">
      <defs>
        <linearGradient id="jdBag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#34D399" />
          <stop offset="1" stopColor="#13875A" />
        </linearGradient>
      </defs>
      <path d="M23 5l9 6 9-6-2.5 11h-13z" fill="#1FAE74" />
      <rect x="22.5" y="14.5" width="19" height="5.5" rx="2.5" fill="#C8202F" />
      <path
        d="M26 20C13 28 8.5 39 10 48c1.6 9 9.5 12 22 12s20.4-3 22-12c1.5-9-3-20-16-28z"
        fill="url(#jdBag)"
      />
      <path d="M17 33c-2.5 4-3.5 8.5-3 12" stroke="#fff" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" fill="none" />
      <text x="32" y="51" textAnchor="middle" fontSize="24" fontWeight="800" fill="#fff" fontFamily="-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
        $
      </text>
    </svg>
  );
}
