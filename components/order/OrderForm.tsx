'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/format';
import { rankBySkuThenName } from '@/lib/search';
import { addOrderToken } from '@/lib/orderHistory';
import {
  CATEGORY_SLOTS,
  CATEGORY_NAMES,
  deliveryAreaLabel,
  deliveryAreasByFee,
  MAX_QTY_PER_ITEM,
  ORDER_PAYMENT_OPTIONS,
  cartKey,
  normalizeAccountContact,
  type ContactType,
  type Discount,
  priceCart,
  quoteOrder,
  type OrderPaymentMethod,
  type StoreStatus,
  SALE_BADGE_LABEL,
} from '@/lib/orders';
import { CartIcon, OrderHeader, ProgressBar } from './OrderChrome';
import PaymentEmblem from './PaymentEmblem';
import MiniMap from './MiniMap';
import AccountCard, { LogInButton, LoginSheet } from './AccountCard';
import type { AccountOrderLine, AccountView } from '@/lib/customers';
import {
  Chip,
  ContactInput,
  Field,
  OpenSign,
  Price,
  ProductImage,
  Row,
  Sheet,
  StoreSignModal,
  Stepper,
  PayAtDeliveryNotice,
  formatPhoneTyping,
} from './OrderUI';

type MenuItem = {
  sku: string;
  tag: string;
  image: string | null;
  price: number;
  deal: boolean;
  oldPrice: number | null;
  bundlePrice: number | null; // "2 FOR" price, null = none
  category: number | null;
  flavors: string[];
  available: number;
};
type AlsoGet = { related: Record<string, string[]>; fill: string[] };
const ALSO_GET_COUNT = 3;
type Step = 'items' | 'delivery' | 'payment';
type Filter = 'deals' | number | null; // number = category slot
type Sort = 'az' | 'asc' | 'desc';
const NEXT_SORT: Record<Sort, Sort> = { az: 'asc', asc: 'desc', desc: 'az' };

/** One cart line = one SKU + flavor. */
type CartLine = { key: string; item: MenuItem; flavor: string; qty: number };

const DRAFT_KEY = 'jd-order-draft';
const STEP_INDEX: Record<Step, number> = { items: 0, delivery: 1, payment: 2 };
const MENU_REFRESH_MS = 60_000; // stock
const STORE_REFRESH_MS = 15_000; // open / closed sign

const inputCls =
  'w-full bg-paper border border-line rounded-lg px-3 py-3 text-base focus:outline-none focus:border-slate';

type Draft = {
  cart: Record<string, number>; // cartKey(sku, flavor) -> qty
  city: string;
  name: string;
  street: string;
  contactType: ContactType;
  phone: string; // contact as typed: (559) 555-1234 or a username
  notes: string;
};

const EMPTY_DRAFT: Draft = { cart: {}, name: '', city: '', street: '', contactType: 'phone', phone: '', notes: '' };

function splitKey(key: string) {
  const i = key.indexOf('::');
  return i === -1 ? { sku: key, flavor: '' } : { sku: key.slice(0, i), flavor: key.slice(i + 2) };
}

/** Max units of one SKU (all flavors together). */
function capFor(item: MenuItem) {
  return Math.min(item.available, MAX_QTY_PER_ITEM);
}

/** Keep only cart lines that still exist, and fit each SKU under its cap. */
function sanitizeCart(cart: Record<string, number>, menu: MenuItem[]) {
  const bySku = new Map(menu.map((m) => [m.sku, m]));
  const used = new Map<string, number>();
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(cart)) {
    const { sku, flavor } = splitKey(key);
    const m = bySku.get(sku);
    if (!m) continue;
    if (m.flavors.length ? !m.flavors.includes(flavor) : flavor !== '') continue;
    const room = capFor(m) - (used.get(sku) ?? 0);
    const q = Math.min(Math.floor(raw) || 0, room);
    if (q > 0) {
      out[key] = q;
      used.set(sku, (used.get(sku) ?? 0) + q);
    }
  }
  return out;
}

export default function OrderForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('items');
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [alsoGet, setAlsoGet] = useState<AlsoGet>({ related: {}, fill: [] });
  const [featured, setFeatured] = useState<string[]>([]);
  const [menuError, setMenuError] = useState('');
  const [store, setStore] = useState<StoreStatus>({ isOpen: true, backAt: null });
  const [d, setD] = useState<Draft>(EMPTY_DRAFT);
  // undefined = loading, null = logged out
  const [account, setAccount] = useState<AccountView | null | undefined>(undefined);
  const [loginOpen, setLoginOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(null);
  const [sort, setSort] = useState<Sort>('az');
  const [flavorSku, setFlavorSku] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartNote, setCartNote] = useState('');
  const [closedOpen, setClosedOpen] = useState(false);
  const [website, setWebsite] = useState(''); // honeypot
  const [method, setMethod] = useState<OrderPaymentMethod | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const loaded = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const applyMenu = useCallback(
    (res: { menu?: MenuItem[]; store?: StoreStatus; alsoGet?: AlsoGet; featured?: string[] }) => {
    if (!res.menu) return false;
    if (res.alsoGet) setAlsoGet(res.alsoGet);
    // Keep the first featured order for the visit so items don't shuffle while browsing.
    if (Array.isArray(res.featured)) setFeatured((prev) => (prev.length ? prev : res.featured!));
    const items = res.menu.map((m) => ({ ...m, flavors: Array.isArray(m.flavors) ? m.flavors : [] }));
    setMenu(items);
    if (res.store) setStore(res.store);
    setD((prev) => ({ ...prev, cart: sanitizeCart(prev.cart, items) }));
    return true;
    },
    []
  );

  /** Logged in: fill name + contact (never the address - people order from different spots). */
  const prefillFrom = useCallback((a: AccountView) => {
    setD((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : a.name,
      contactType: prev.phone.trim() ? prev.contactType : a.contactType,
      phone: prev.phone.trim() ? prev.phone : a.contactType === 'phone' ? formatPhoneTyping(a.contact) : a.contact,
    }));
  }, []);

  useEffect(() => {
    fetch('/api/order/account', { cache: 'no-store' })
      .then((r) => r.json())
      .then((res) => {
        setAccount(res.account ?? null);
        if (res.account) prefillFrom(res.account);
      })
      .catch(() => setAccount(null));
  }, [prefillFrom]);

  async function logOut() {
    try {
      await fetch('/api/order/account/logout', { method: 'POST' });
    } catch {}
    setAccount(null);
    setD((prev) => ({ ...prev, name: '', phone: '', contactType: 'phone' }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Load menu + any saved draft (survives a refresh mid-order).
  useEffect(() => {
    let draft = EMPTY_DRAFT;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) draft = { ...EMPTY_DRAFT, ...JSON.parse(raw) };
    } catch {}
    setD(draft);

    fetch('/api/order/menu', { cache: 'no-store' })
      .then((r) => r.json())
      .then((res) => {
        if (!applyMenu(res)) setMenuError(res.error ?? 'Menu Is Unavailable Right Now.');
        loaded.current = true;
      })
      .catch(() => setMenuError('Menu Is Unavailable Right Now.'));

    // Keep stock + the open/closed sign current while someone browses.
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/order/menu', { cache: 'no-store' })
        .then((r) => r.json())
        .then(applyMenu)
        .catch(() => {});
    }, MENU_REFRESH_MS);

    // The sign polls its own tiny endpoint more often, and right away when
    // the customer comes back to the tab.
    const loadStore = () =>
      fetch('/api/order/store', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((s) => s && typeof s.isOpen === 'boolean' && setStore(s))
        .catch(() => {});
    const storeId = setInterval(() => {
      if (document.visibilityState === 'visible') loadStore();
    }, STORE_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadStore();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      clearInterval(storeId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [applyMenu]);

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

  const favoriteSku = account?.favoriteSku ?? null;

  // Logged-in customers with delivered orders get their own order (built on
  // the server, lib/menuRank.ts); everyone else gets the business order.
  // Locked for the visit (per account) so items don't shuffle while browsing.
  const [personal, setPersonal] = useState<{ who: string; order: string[] } | null>(null);
  useEffect(() => {
    if (!account) return setPersonal(null);
    const who = `${account.contactType}:${account.contact}`;
    setPersonal((prev) => (prev && prev.who === who && prev.order.length ? prev : { who, order: account.menuOrder ?? [] }));
  }, [account]);
  const rankOrder = personal?.order.length ? personal.order : featured;

  const visibleMenu = useMemo(() => {
    if (!menu) return [];
    let list = menu;
    if (filter === 'deals') list = list.filter((m) => m.deal || m.bundlePrice !== null);
    else if (typeof filter === 'number') list = list.filter((m) => m.category === filter);
    // The menu arrives A-Z (sold out last); search ranking or a price sort
    // reorders it, but sold out always stays at the end.
    if (query.trim()) list = rankBySkuThenName(list, query, () => '', (m) => m.tag);
    if (sort !== 'az') {
      list = [...list].sort((a, b) => (sort === 'asc' ? a.price - b.price : b.price - a.price) || a.tag.localeCompare(b.tag));
    }
    let inStock = list.filter((m) => m.available > 0);
    // First load (no filter, search or sort): curated. Logged in = their
    // personal order (favorite first, then their history, then picks blended
    // from similar customers + profit / slow movers); otherwise the business
    // order. Any filter / search / sort goes back to the plain order.
    if (filter === null && sort === 'az' && !query.trim() && rankOrder.length) {
      const rank = new Map<string, number>();
      const put = (sku: string) => {
        if (!rank.has(sku)) rank.set(sku, rank.size);
      };
      if (favoriteSku) put(favoriteSku);
      rankOrder.forEach(put);
      const at = (sku: string) => rank.get(sku) ?? Number.MAX_SAFE_INTEGER;
      inStock = [...inStock].sort((a, b) => at(a.sku) - at(b.sku) || a.tag.localeCompare(b.tag));
    }
    return [...inStock, ...list.filter((m) => m.available <= 0)];
  }, [menu, filter, query, sort, favoriteSku, rankOrder]);

  const cartLines = useMemo<CartLine[]>(() => {
    if (!menu) return [];
    const bySku = new Map(menu.map((m) => [m.sku, m]));
    return Object.entries(d.cart)
      .map(([key, qty]) => {
        const { sku, flavor } = splitKey(key);
        const item = bySku.get(sku);
        return item ? { key, item, flavor, qty } : null;
      })
      .filter((l): l is CartLine => l !== null)
      .sort((a, b) => a.item.tag.localeCompare(b.item.tag) || a.flavor.localeCompare(b.flavor));
  }, [menu, d.cart]);

  /** PEOPLE ALSO GET: items bought with what's in the cart, topped up from the fill list. */
  const suggestions = useMemo<MenuItem[]>(() => {
    if (!menu) return [];
    const bySku = new Map(menu.map((m) => [m.sku, m]));
    const inCart = new Set(cartLines.map((l) => l.item.sku));
    const score = new Map<string, number>();
    for (const sku of Array.from(inCart)) {
      (alsoGet.related[sku] ?? []).forEach((other, i) => score.set(other, (score.get(other) ?? 0) + (10 - i)));
    }
    const ranked = Array.from(score).sort((a, b) => b[1] - a[1]).map(([sku]) => sku);
    const out: MenuItem[] = [];
    for (const sku of [...ranked, ...alsoGet.fill]) {
      const m = bySku.get(sku);
      if (!m || inCart.has(sku) || m.available <= 0 || out.includes(m)) continue;
      out.push(m);
      if (out.length === ALSO_GET_COUNT) break;
    }
    return out;
  }, [menu, cartLines, alsoGet]);

  const skuQty = useCallback(
    (sku: string) => Object.entries(d.cart).reduce((s, [k, q]) => (splitKey(k).sku === sku ? s + q : s), 0),
    [d.cart]
  );
  const unitCount = cartLines.reduce((s, l) => s + l.qty, 0);
  // Sale + 2-for bundle math (same function the server uses).
  const pricing = priceCart(
    cartLines.map((l) => ({
      sku: l.item.sku,
      price: l.item.price,
      qty: l.qty,
      oldPrice: l.item.oldPrice ?? undefined,
      bundlePrice: l.item.bundlePrice ?? undefined,
    }))
  );
  const quote = quoteOrder(
    cartLines.map((l) => ({ price: l.item.price, qty: l.qty })),
    d.city,
    method ?? '',
    pricing.bundleDiscount
  );

  // What's still missing on the Delivery screen, in the order the fields appear.
  const missing: string[] = [];
  if (!d.name.trim()) missing.push('Name');
  if (!d.city) missing.push('City');
  if (d.street.trim().length < 4) missing.push('Address');
  if (!normalizeAccountContact(d.contactType, d.phone)) missing.push(d.contactType === 'phone' ? 'Phone' : 'Username');
  const addressDone = missing.length === 0;
  const canSubmit = unitCount > 0 && addressDone && !!method && !submitting;

  /** Set one SKU + flavor line, keeping the SKU's total under its cap. */
  /** Order Again: add a past order's items back (what's still in stock), then show the cart. */
  function orderAgain(lines: AccountOrderLine[]) {
    if (!menu) return;
    const bySku = new Map(menu.map((m) => [m.sku, m]));
    const cart = { ...d.cart };
    for (const l of lines) {
      const m = bySku.get(l.sku);
      if (!m || m.available <= 0) continue;
      if (m.flavors.length ? !m.flavors.includes(l.flavor) : !!l.flavor) continue;
      const key = cartKey(m.sku, l.flavor);
      cart[key] = (cart[key] ?? 0) + l.qty;
    }
    const fitted = sanitizeCart(cart, menu); // respects stock + 10-per-item
    const count = (c: Record<string, number>) => Object.values(c).reduce((s2, q) => s2 + q, 0);
    const added = count(fitted) - count(d.cart);
    const wanted = lines.reduce((s2, l) => s2 + l.qty, 0);
    setD((prev) => ({ ...prev, cart: fitted }));
    setCartNote(added < wanted ? 'SOME ITEMS FROM THAT ORDER ARE SOLD OUT' : '');
    setCartOpen(true);
  }

  function setLine(item: MenuItem, flavor: string, qty: number) {
    setD((prev) => {
      const key = cartKey(item.sku, flavor);
      const others = Object.entries(prev.cart).reduce(
        (s, [k, q]) => (k !== key && splitKey(k).sku === item.sku ? s + q : s),
        0
      );
      const q = Math.max(0, Math.min(capFor(item) - others, qty));
      const cart = { ...prev.cart };
      if (q === 0) delete cart[key];
      else cart[key] = q;
      return { ...prev, cart };
    });
  }

  function go(next: Step) {
    if (next === step) return;
    setCartOpen(false);
    if (STEP_INDEX[next] > STEP_INDEX[step]) {
      window.history.pushState({ ...window.history.state, orderStep: next }, '');
      setStep(next);
      window.scrollTo(0, 0);
    } else {
      // Going back: use real history so the phone's back button stays in sync.
      window.history.go(STEP_INDEX[next] - STEP_INDEX[step]);
    }
  }

  function checkout() {
    if (unitCount > 0) go('delivery');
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
          contact_type: d.contactType,
          contact: d.phone,
          address: d.street,
          city: d.city,
          name: d.name,
          notes: d.notes,
          website,
          payment_method: method,
          items: cartLines.map((l) => ({ sku: l.item.sku, flavor: l.flavor, qty: l.qty })),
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

  const flavorItem = flavorSku ? menu?.find((m) => m.sku === flavorSku) ?? null : null;

  return (
    <>
      <div className="sticky top-0 z-30 bg-ink/95 backdrop-blur border-b border-line">
        <OrderHeader
          center={account === null && <LogInButton onClick={() => setLoginOpen(true)} />}
          right={
            <button
              onClick={() => setCartOpen(true)}
              aria-label={`View Cart, ${unitCount} Items`}
              className={`p-2 ${unitCount ? 'text-white' : 'text-slate'}`}
            >
              <CartIcon count={unitCount} />
            </button>
          }
        />
        <ProgressBar
          step={STEP_INDEX[step]}
          currentDone={(step === 'delivery' && addressDone) || (step === 'payment' && !!method)}
        />
      </div>

      <main className="max-w-2xl mx-auto px-4 pt-5 pb-36">
        {step === 'items' && (
          <>
            {account && (
              <AccountCard
                account={account}
                onAvatar={(url) => setAccount((a) => (a ? { ...a, avatarUrl: url } : a))}
                onOrderAgain={orderAgain}
              />
            )}

            <div className="grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-1 mb-4">
              <button
                onClick={() => {
                  setSearchOpen((o) => !o);
                  if (searchOpen) setQuery('');
                }}
                aria-label={searchOpen ? 'Close Search' : 'Search'}
                aria-expanded={searchOpen}
                className={`justify-self-start w-10 h-10 rounded-full flex items-center justify-center border ${
                  searchOpen ? 'border-jdred text-white' : 'border-line text-slate hover:text-white'
                }`}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
              </button>
              <h1 className="text-lg min-[380px]:text-2xl font-bold text-center whitespace-nowrap">JD Sales Menu</h1>
              <div className="justify-self-end">
                <OpenSign isOpen={store.isOpen} onClick={() => setClosedOpen(true)} />
              </div>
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
                  {CATEGORY_NAMES[slot - 1]}
                </Chip>
              ))}
              <button
                onClick={() => setSort(NEXT_SORT[sort])}
                aria-label={sort === 'az' ? 'Sort By Price' : sort === 'asc' ? 'Price Low To High' : 'Price High To Low'}
                className={`min-w-0 h-9 rounded-full text-[11px] min-[380px]:text-[13px] font-bold border flex items-center justify-center gap-0.5 ${
                  sort === 'az' ? 'border-line text-slate hover:text-white' : 'border-jdred text-white bg-jdred/15'
                }`}
              >
                <span className={sort === 'desc' ? 'text-jdred' : ''} aria-hidden="true">↓</span>
                <span aria-hidden="true">$</span>
                <span className={sort === 'asc' ? 'text-jdred' : ''} aria-hidden="true">↑</span>
              </button>
            </div>

            {menuError && <p className="text-sm text-jdred text-center">{menuError}</p>}
            {!menu && !menuError && <MenuSkeleton />}
            {menu && visibleMenu.length === 0 && <p className="text-slate text-center py-8">No Items Match</p>}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {visibleMenu.map((m) => {
                const inCart = skuQty(m.sku);
                const soldOut = m.available <= 0;
                const hasFlavors = m.flavors.length > 0;
                return (
                  <div
                    key={m.sku}
                    // Items with flavors: tapping anywhere on the card (photo,
                    // name, price, box) opens the flavor picker.
                    {...(hasFlavors && !soldOut
                      ? {
                          role: 'button',
                          tabIndex: 0,
                          'aria-label': `${m.tag} - See Flavors`,
                          onClick: () => setFlavorSku(m.sku),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setFlavorSku(m.sku);
                            }
                          },
                        }
                      : {})}
                    className={`card overflow-hidden flex flex-col transition-colors ${
                      m.sku === favoriteSku && !soldOut ? 'favorite-glow' : inCart > 0 ? 'border-jdred' : ''
                    } ${
                      hasFlavors && !soldOut ? 'cursor-pointer active:scale-[.99] transition-transform hover:border-slate' : ''
                    }`}
                  >
                    <div className="relative">
                      <ProductImage src={m.image} alt={m.tag} dim={soldOut} />
                      {soldOut ? (
                        <Badge className="bg-ink/90 text-white">SOLD OUT</Badge>
                      ) : (
                        (m.bundlePrice !== null ? (
                          <Badge className="bg-jdred text-white">2 FOR {shortMoney(m.bundlePrice)}</Badge>
                        ) : (
                          m.deal && <Badge className="bg-jdred text-white">{SALE_BADGE_LABEL}</Badge>
                        ))
                      )}
                      {inCart > 0 && (
                        <span className="absolute top-2 right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-jdred text-white text-xs font-bold flex items-center justify-center shadow">
                          {inCart}
                        </span>
                      )}
                    </div>
                    <div className="p-3 flex flex-col gap-2.5 flex-1 text-center">
                      <div className="flex-1">
                        <div className={`font-semibold text-sm leading-snug ${soldOut ? 'text-slate' : ''}`}>{m.tag}</div>
                        <div className="text-sm mt-0.5">
                          <Price price={m.price} oldPrice={m.oldPrice} muted={soldOut} />
                        </div>
                      </div>
                      {soldOut ? (
                        <div className="h-11 rounded-full bg-paper flex items-center justify-center text-xs tracking-widest text-slate">
                          SOLD OUT
                        </div>
                      ) : hasFlavors ? (
                        <button
                          onClick={() => setFlavorSku(m.sku)}
                          className={`h-11 rounded-full text-xs font-bold tracking-widest transition-colors ${
                            inCart > 0 ? 'bg-jdred text-white' : 'bg-paper text-white hover:bg-white/10'
                          }`}
                        >
                          SEE FLAVORS
                        </button>
                      ) : (
                        <Stepper
                          qty={d.cart[cartKey(m.sku)] ?? 0}
                          max={capFor(m)}
                          label={m.tag}
                          onChange={(q) => setLine(m, '', q)}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {account && (
              <button
                onClick={logOut}
                className="mt-10 w-full rounded-full py-3 text-sm font-extrabold tracking-widest bg-jdred text-white active:scale-[.99] transition-transform"
              >
                LOG OUT
              </button>
            )}
          </>
        )}

        {step === 'delivery' && (
          <div className="flex flex-col gap-5">
            <button onClick={() => go('items')} className="self-start text-sm text-slate hover:text-white">
              ‹ Back To Menu
            </button>
            <h1 className="text-2xl font-bold -mt-2">Where Are We Delivering To?</h1>

            <MiniMap query={mapQuery} zoom={d.street.trim().length >= 4 && d.city ? 15 : 12} />

            <section className="card p-4 flex flex-col gap-3">
              <div className="grid grid-cols-[3fr_5fr] gap-2">
                <Field label="Name">
                  <input value={d.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" className={inputCls} />
                </Field>
                <Field label="City">
                  <select value={d.city} onChange={(e) => set('city', e.target.value)} className={`${inputCls} !px-2`}>
                    <option value="">Choose City</option>
                    {deliveryAreasByFee().map((a) => (
                      <option key={a.city} value={a.city}>
                        {deliveryAreaLabel(a)}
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
              <Field label="Contact">
                <ContactInput
                  type={d.contactType}
                  value={d.phone}
                  onType={(t) => set('contactType', t)}
                  onValue={(v) => set('phone', v)}
                />
              </Field>
              <Field label="Notes (Optional)">
                <textarea
                  value={d.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  rows={2}
                  placeholder="Gate Code, Directions, Best Time..."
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
            <PayAtDeliveryNotice />

            <div className="grid grid-cols-2 gap-2">
              {ORDER_PAYMENT_OPTIONS.map((o) => {
                const active = method === o.method;
                return (
                  <button
                    key={o.method}
                    onClick={() => setMethod(o.method)}
                    aria-pressed={active}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                      active ? 'border-jdred bg-jdred/10' : 'border-line bg-[#16181C] hover:border-slate'
                    }`}
                  >
                    <PaymentEmblem method={o.method} size={38} />
                    <span>
                      <span className="block font-medium">{o.method}</span>
                      {o.fee > 0 && (
                        <span className="block text-[11px] font-bold text-jdred leading-tight">${o.fee} FEE</span>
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
              <div className="text-slate">{d.city}, CA</div>
            </section>

            <section className="card p-4 flex flex-col gap-1 text-sm">
              <div className="flex justify-between items-center mb-2">
                <h2 className="font-semibold text-base">Your Cart</h2>
                <button onClick={() => setCartOpen(true)} className="text-jdred">
                  Edit
                </button>
              </div>
              {cartLines.map((l) => (
                <Row
                  key={l.key}
                  label={
                    <>
                      <span className="block">
                        {l.qty} × <span className="text-white">{l.item.tag}</span>
                      </span>
                      {l.flavor && <span className="block text-xs pl-5">{l.flavor}</span>}
                    </>
                  }
                  value={money(fullLine(l))}
                />
              ))}
              <div className="border-t border-line my-2" />
              <Row label="Subtotal" value={money(pricing.original)} />
              <DiscountRows discounts={pricing.discounts} />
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
      <div className="fixed bottom-0 inset-x-0 bg-ink/95 backdrop-blur border-t border-line z-30">
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {error && <p className="text-sm text-jdred mb-2 text-center">{error}</p>}
          {step === 'items' &&
            (unitCount === 0 ? (
              <div className="w-full rounded-full py-3 text-center font-semibold bg-paper text-slate">
                ADD ITEMS TO GET STARTED
              </div>
            ) : (
              <button
                onClick={() => setCartOpen(true)}
                className="w-full bg-jdred text-white rounded-full py-3 px-5 font-semibold flex items-center justify-between active:scale-[.99] transition-transform"
              >
                <CartIcon count={unitCount} size={20} />
                <span>View Cart</span>
                <span className="tabular">{money(quote.subtotal)}</span>
              </button>
            ))}
          {step === 'delivery' && (
            <button
              onClick={() => go('payment')}
              disabled={!addressDone}
              className={`w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40 whitespace-nowrap overflow-hidden text-ellipsis px-3 ${
                addressDone ? '' : 'text-[11px] min-[380px]:text-xs'
              }`}
            >
              {addressDone ? 'Continue To Payment' : `NEED ${missing.join(', ').toUpperCase()}`}
            </button>
          )}
          {step === 'payment' && (
            <button
              onClick={submit}
              disabled={!canSubmit}
              className="w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40"
            >
              {submitting
                ? 'PLACING ORDER...'
                : !method
                ? 'CHOOSE PAYMENT'
                : `Confirm Order · ${money(quote.total)}`}
            </button>
          )}
        </div>
      </div>

      {/* Flavors sheet */}
      <Sheet
        open={!!flavorItem}
        onClose={() => setFlavorSku(null)}
        title={
          flavorItem && (
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
                <ProductImage src={flavorItem.image} alt={flavorItem.tag} className="!aspect-auto h-full text-xl" />
              </div>
              <div className="min-w-0">
                <div className="font-bold truncate">{flavorItem.tag}</div>
                <div className="text-sm">
                  <Price price={flavorItem.price} oldPrice={flavorItem.oldPrice} />
                </div>
              </div>
            </div>
          )
        }
        footer={
          flavorItem && (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setFlavorSku(null)}
                className="rounded-full py-3 font-semibold border border-line text-white hover:border-slate"
              >
                Add More
              </button>
              <button
                onClick={() => {
                  setFlavorSku(null);
                  checkout();
                }}
                disabled={unitCount === 0}
                className="rounded-full py-3 font-semibold bg-jdred text-white disabled:opacity-40"
              >
                Checkout
              </button>
            </div>
          )
        }
      >
        {flavorItem && (
          <>
            <div className="text-[11px] tracking-widest text-slate mb-2 mt-1">FLAVORS</div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
              {flavorItem.flavors.map((f) => {
                const q = d.cart[cartKey(flavorItem.sku, f)] ?? 0;
                const room = capFor(flavorItem) - skuQty(flavorItem.sku) + q;
                return (
                  <div
                    key={f}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                      q > 0 ? 'border-jdred bg-jdred/10' : 'border-line bg-paper/60'
                    }`}
                  >
                    <span className="font-semibold text-sm min-w-0 break-words">{f}</span>
                    <div className="shrink-0">
                      <Stepper qty={q} max={room} label={f} size="sm" onChange={(n) => setLine(flavorItem, f, n)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Sheet>

      {/* Cart sheet */}
      <Sheet
        open={cartOpen}
        onClose={() => {
          setCartOpen(false);
          setCartNote('');
        }}
        title={<div className="font-bold text-lg">Your Cart {unitCount > 0 && <span className="text-slate font-normal">({unitCount})</span>}</div>}
        footer={
          unitCount > 0 && (
            <div className="flex flex-col gap-2">
              <div className={`flex justify-between ${pricing.discounts.length ? 'text-sm' : 'font-semibold'}`}>
                <span>Subtotal</span>
                <span className="tabular">{money(pricing.original)}</span>
              </div>
              {pricing.discounts.length > 0 && (
                <>
                  <DiscountRows discounts={pricing.discounts} />
                  <div className="flex justify-between font-semibold">
                    <span>Items Total</span>
                    <span className="tabular">{money(quote.subtotal)}</span>
                  </div>
                </>
              )}
              {step === 'items' ? (
                <button
                  onClick={checkout}
                  className="w-full rounded-full py-3 font-semibold bg-jdred text-white"
                >
                  Checkout
                </button>
              ) : (
                <button onClick={() => setCartOpen(false)} className="w-full bg-jdred text-white rounded-full py-3 font-semibold">
                  Done
                </button>
              )}
              {suggestions.length > 0 && (
                <div className="pt-1">
                  <div className="text-[10px] font-bold tracking-widest text-slate text-center mb-1.5">PEOPLE ALSO GET</div>
                  <div className="flex justify-center gap-3">
                    {suggestions.map((m) => (
                      <button
                        key={m.sku}
                        onClick={() => {
                          if (m.flavors.length) {
                            setCartOpen(false);
                            setFlavorSku(m.sku);
                          } else {
                            setLine(m, '', skuQty(m.sku) + 1);
                          }
                        }}
                        aria-label={`Add ${m.tag}`}
                        className="w-12 flex flex-col items-center gap-1 active:scale-95 transition-transform"
                      >
                        <ProductImage src={m.image} alt={m.tag} className="w-12 h-12 rounded-lg text-sm" />
                        <span className="text-[10px] tabular text-slate leading-none">{shortMoney(m.price)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        }
      >
        {cartNote && (
          <div className="mb-2 rounded-lg bg-[#F2A93B]/10 text-[#F2A93B] text-[11px] font-bold tracking-wide px-3 py-2 text-center">
            {cartNote}
          </div>
        )}
        {cartLines.length === 0 ? (
          <div className="py-10 text-center">
            <div className="text-slate mx-auto w-fit mb-3">
              <CartIcon count={0} size={40} />
            </div>
            <div className="font-semibold">Your Cart Is Empty</div>
            <button
              onClick={() => {
                setCartOpen(false);
                if (step !== 'items') go('items');
              }}
              className="mt-4 text-jdred text-sm font-medium"
            >
              Browse The Menu
            </button>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-line">
            {cartLines.map((l) => (
              <div key={l.key} className="flex items-center gap-3 py-3">
                <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0">
                  <ProductImage src={l.item.image} alt={l.item.tag} className="!aspect-auto h-full text-lg" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{l.item.tag}</div>
                  {l.flavor && <div className="text-xs text-white/80 truncate">{l.flavor}</div>}
                  <div className="text-xs text-slate tabular">{money(fullLine(l))}</div>
                </div>
                <div className="shrink-0">
                  <Stepper
                    qty={l.qty}
                    size="sm"
                    label={l.flavor ? `${l.item.tag} ${l.flavor}` : l.item.tag}
                    max={capFor(l.item) - skuQty(l.item.sku) + l.qty}
                    onChange={(n) => setLine(l.item, l.flavor, n)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Sheet>

      <LoginSheet
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLoggedIn={(a) => {
          setLoginOpen(false);
          setAccount(a);
          prefillFrom(a);
        }}
      />

      {/* Open / closed sign pop-up */}
      <StoreSignModal
        open={closedOpen}
        onClose={() => setClosedOpen(false)}
        isOpen={store.isOpen}
        backAt={store.backAt}
        closedNote={
          <p className="text-xs font-bold tracking-wide text-slate mt-3">
            YOU CAN STILL PLACE YOUR ORDER.
            <br />
            WE WILL DELIVER IT ASAP!
          </p>
        }
        buttonLabel="View Menu"
        onButton={() => setClosedOpen(false)}
      />
    </>
  );
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span className={`absolute top-2 left-2 text-[10px] font-bold tracking-widest px-2 py-1 rounded ${className}`}>
      {children}
    </span>
  );
}

function MenuSkeleton() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" aria-label="Loading">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="card overflow-hidden animate-pulse">
          <div className="aspect-square bg-paper" />
          <div className="p-3 flex flex-col items-center gap-2">
            <div className="h-3 w-2/3 rounded bg-paper" />
            <div className="h-3 w-1/3 rounded bg-paper" />
            <div className="h-11 w-full rounded-full bg-paper mt-1" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A cart line at its full (pre-sale) price; discounts are listed separately. */
function fullLine(l: CartLine) {
  const unit = l.item.oldPrice && l.item.oldPrice > l.item.price ? l.item.oldPrice : l.item.price;
  return unit * l.qty;
}

/** "$40" for whole dollars, "$22.50" otherwise (for the 2 FOR badge). */
function shortMoney(n: number) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

/** "-$10.00  Bundle Deal" lines under the subtotal. */
function DiscountRows({ discounts }: { discounts: Discount[] }) {
  return (
    <>
      {discounts.map((x) => (
        <div key={x.label} className="flex justify-between gap-3 text-sm text-jdgreen">
          <span>{x.label}</span>
          <span className="tabular">-{money(x.amount)}</span>
        </div>
      ))}
    </>
  );
}
