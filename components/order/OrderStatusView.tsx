'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { money, dateTime } from '@/lib/format';
import {
  SHOP_SNAPCHAT,
  SHOP_SNAPCHAT_URL,
  STATUS_LABELS,
  STATUS_STEPS,
  contactDisplay,
  isNotVerified,
  parseContactString,
  type OrderStatus,
  type PublicOrder,
  type StoreStatus,
} from '@/lib/orders';
import { OpenSign, PayAtDeliveryNotice, SnapchatBadge, StoreSignModal } from './OrderUI';
import ReviewCard, { type ReviewView } from './ReviewCard';
import { OrderHeader, ProgressBar } from './OrderChrome';
import PaymentEmblem from './PaymentEmblem';
import { addOrderToken, getOrderTokens, removeOrderToken } from '@/lib/orderHistory';

const POLL_VISIBLE_MS = 10_000;
const POLL_HIDDEN_MS = 30_000;

const STEP_COPY: Record<string, string> = {
  new: 'WE GOT YOUR ORDER',
  accepted: 'YOUR ORDER IS CONFIRMED',
  on_the_way: 'JD SALES IS ON THE WAY',
  delivered: 'THANKS FOR ORDERING!',
};

/** Pop-up text for each status change. */
const ALERTS: Partial<Record<OrderStatus, { title: string; body: string }>> = {
  accepted: { title: 'Order Accepted', body: 'Your Order Is Confirmed' },
  on_the_way: { title: 'JD Sales Is On The Way!', body: 'Your Order Is Headed To You Now' },
  delivered: { title: 'Delivered!', body: 'Thanks For Ordering From JD Sales' },
  cancelled: { title: 'Order Cancelled', body: 'Tap To See Details' },
};

type AlertState = 'unsupported' | 'default' | 'granted' | 'denied';

function notificationState(): AlertState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission as AlertState;
}

async function showSystemNotification(title: string, body: string, url: string, tag: string) {
  try {
    // Android Chrome only allows notifications through a service worker.
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/order/');
      if (reg) {
        await reg.showNotification(title, { body, tag, data: { url } });
        return;
      }
    }
    new Notification(title, { body, tag });
  } catch {}
}

export default function OrderStatusView({ token, fromAccount }: { token: string; fromAccount?: boolean }) {
  const [order, setOrder] = useState<PublicOrder | null>(null);
  // Accounts have no password, so an order opened from the account card on a
  // device that didn't place / open it before shows the city, not the street.
  const [knownDevice] = useState(() => !fromAccount || (typeof window !== 'undefined' && getOrderTokens().includes(token)));
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ title: string; body: string; status: OrderStatus } | null>(null);
  const [alerts, setAlerts] = useState<AlertState>('unsupported');
  const [store, setStore] = useState<StoreStatus | null>(null);
  const [review, setReview] = useState<ReviewView | null>(null);
  const [closedOpen, setClosedOpen] = useState(false);
  const [eta, setEta] = useState<{ target: string } | null>(null);
  const lastStatus = useRef<OrderStatus | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const notify = useCallback(
    (o: PublicOrder) => {
      const a = ALERTS[o.status];
      if (!a) return;
      const title = `#${o.order_number} · ${a.title}`;
      setToast({ title: a.title, body: a.body, status: o.status });
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 7000);
      try {
        navigator.vibrate?.([120, 60, 120]);
      } catch {}
      if (notificationState() === 'granted' && document.visibilityState !== 'visible') {
        showSystemNotification(title, a.body, `/order/${token}`, `jd-order-${token}`);
      }
    },
    [token]
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/order/${token}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 404) {
          removeOrderToken(token);
          setError('We Could Not Find That Order.');
        }
        return;
      }
      const next = data.order as PublicOrder;
      if (lastStatus.current && lastStatus.current !== next.status) notify(next);
      lastStatus.current = next.status;
      setOrder(next);
      if (data.store) setStore(data.store);
      setEta(data.eta ?? null);
      setReview(data.review ?? null);
      if (knownDevice) addOrderToken(token);
      setError('');
    } catch {
      // Keep showing the last known status; next poll retries.
    }
  }, [token, notify]);

  const finished = order?.status === 'delivered' || order?.status === 'cancelled';

  useEffect(() => {
    load();
    setAlerts(notificationState());
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/order/sw.js', { scope: '/order/' }).catch(() => {});
    }
    return () => clearTimeout(toastTimer.current);
  }, [load]);

  // Live updates: fast while the page is on screen, slower in the background
  // (so a phone notification can still fire), and right away on return.
  useEffect(() => {
    if (finished) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      await load();
      timer = setTimeout(tick, document.visibilityState === 'visible' ? POLL_VISIBLE_MS : POLL_HIDDEN_MS);
    };
    timer = setTimeout(tick, POLL_VISIBLE_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [finished, load]);

  async function enableAlerts() {
    try {
      const p = await Notification.requestPermission();
      setAlerts(p as AlertState);
      if (p === 'granted' && order) {
        showSystemNotification(`#${order.order_number} · Alerts On`, "We'll Let You Know When Your Order Updates", `/order/${token}`, `jd-order-${token}`);
      }
    } catch {
      setAlerts(notificationState());
    }
  }

  if (error) {
    return (
      <Shell>
        <div className="card p-6 text-center">
          <p className="mb-4">{error}</p>
          <Link href="/order" className="text-jdred underline">
            Place A New Order
          </Link>
        </div>
      </Shell>
    );
  }

  if (!order) {
    return (
      <Shell>
        <div className="animate-pulse flex flex-col gap-4">
          <div className="h-4 w-24 rounded bg-paper" />
          <div className="h-8 w-56 rounded bg-paper" />
          <div className="h-48 rounded-card bg-paper" />
        </div>
      </Shell>
    );
  }

  const cancelled = order.status === 'cancelled';
  const currentIdx = STATUS_STEPS.indexOf(order.status);
  const stepTimes: Record<string, string | null> = {
    new: order.created_at,
    accepted: order.accepted_at,
    on_the_way: order.on_the_way_at,
    delivered: order.delivered_at,
  };
  const firstName = order.customer_name.trim().split(' ')[0];

  return (
    <Shell delivered={order.status === 'delivered'}>
      {toast && (
        <div className="fixed top-3 inset-x-0 z-50 px-4 flex justify-center pointer-events-none">
          <button
            onClick={() => setToast(null)}
            className="pointer-events-auto w-full max-w-md card shadow-2xl px-4 py-3 flex items-center gap-3 text-left animate-[toastIn_.25s_ease-out]"
            // .card sets the border shorthand, so the accent edge goes inline.
            style={{ borderLeft: `4px solid ${toast.status === 'cancelled' ? '#C8202F' : '#1FAE74'}` }}
            role="status"
          >
            <span
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                toast.status === 'cancelled' ? 'bg-jdred/20 text-jdred' : 'bg-jdgreen/20 text-jdgreen'
              }`}
              aria-hidden="true"
            >
              {toast.status === 'on_the_way' ? '🚗' : toast.status === 'cancelled' ? '✕' : '✓'}
            </span>
            <span className="min-w-0">
              <span className="block font-bold">{toast.title}</span>
              <span className="block text-sm text-slate">{toast.body}</span>
            </span>
          </button>
        </div>
      )}

      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate tracking-widest">ORDER #{order.order_number}</div>
            {!cancelled && (
              <>
                <h1 className="text-2xl font-bold mt-1">{firstName ? `Thanks, ${firstName}!` : 'Thanks For Your Order!'}</h1>
                <p className="mt-1 text-sm font-bold tracking-widest text-jdgreen">{STEP_COPY[order.status]}</p>
              </>
            )}
          </div>
          {!finished && <OrderEta accepted={order.status !== 'new'} target={eta?.target ?? null} />}
        </div>

        {/* Closed sign stays reachable while waiting on Johnny (it shows when he's back). */}
        {store && !finished && order.status === 'new' && !store.isOpen && (
          <div className="flex justify-end -mt-2">
            <OpenSign isOpen={store.isOpen} onClick={() => setClosedOpen(true)} />
          </div>
        )}

        {order.status === 'delivered' && <ReviewCard token={token} review={review} onSaved={setReview} />}

        {cancelled && (
          <section
            className="card p-5 text-center"
            style={{ borderColor: isNotVerified(order.cancel_reason) ? 'rgba(200,32,47,.6)' : undefined }}
          >
            <div className="text-lg font-extrabold tracking-wide text-jdred leading-snug">YOUR ORDER HAS BEEN CANCELLED</div>
            {isNotVerified(order.cancel_reason) ? (
              <>
                <div className="mt-3 text-base font-extrabold tracking-widest">YOU ARE NOT VERIFIED</div>
                <p className="mt-2 text-sm text-slate leading-relaxed">
                  Please Have Whoever Sent You The Website Message JD Sales ASAP!
                </p>
              </>
            ) : (
              <>
                <Link
                  href="/order"
                  className="mt-4 inline-block bg-jdred text-white rounded-full px-6 py-2.5 text-sm font-extrabold tracking-widest active:scale-95 transition-transform"
                >
                  PLACE ANOTHER ORDER
                </Link>
                <div className="mt-4 flex items-center justify-center gap-2.5 flex-wrap text-sm">
                  <span className="text-slate">Questions? Contact</span>
                  <a
                    href={SHOP_SNAPCHAT_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-paper pl-1 pr-3 py-1 font-semibold hover:border-slate transition-colors"
                  >
                    <SnapchatBadge size={24} />
                    {SHOP_SNAPCHAT}
                  </a>
                </div>
              </>
            )}
          </section>
        )}

        {!cancelled && (
        <section className="card p-4 text-sm leading-relaxed">
          {!finished && order.phone && (
            <p className="mb-3">
              {parseContactString(order.phone)?.type === 'phone' || !parseContactString(order.phone)
                ? 'We Will Text You At '
                : `We Will DM Your ${parseContactString(order.phone)?.type === 'ig' ? 'Instagram' : 'Snapchat'} `}
              <span className="font-semibold text-white">{contactDisplay(order.phone)}</span> To Confirm!
            </p>
          )}
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-bold tracking-widest text-slate">ANY QUESTIONS:</span>
            <a
              href={SHOP_SNAPCHAT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-paper pl-1 pr-3 py-1 font-semibold hover:border-slate transition-colors"
            >
              <SnapchatBadge size={24} />
              {SHOP_SNAPCHAT}
            </a>
          </div>
        </section>
        )}

        {!finished && alerts === 'default' && (
          <button
            onClick={enableAlerts}
            className="card px-4 py-3 flex items-center gap-3 text-left hover:border-slate transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-jdred/15 text-jdred flex items-center justify-center shrink-0" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
            </span>
            <span className="flex-1 font-semibold">Turn On Order Alerts</span>
            <span className="text-jdred text-sm font-bold">ON</span>
          </button>
        )}
        {!finished && alerts === 'granted' && (
          <div className="text-xs text-jdgreen tracking-widest flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-jdgreen animate-pulse" /> ALERTS ON
          </div>
        )}

        {!cancelled && (
          <section className="card p-5" aria-live="polite">
            <ol className="flex flex-col">
              {STATUS_STEPS.map((s, idx) => {
                const done = idx <= currentIdx;
                const current = idx === currentIdx && !finished;
                const last = idx === STATUS_STEPS.length - 1;
                return (
                  <li key={s} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`w-4 h-4 rounded-full border-2 mt-0.5 ${done ? 'bg-jdgreen border-jdgreen' : 'border-line'} ${
                          current ? 'ring-4 ring-jdgreen/20' : ''
                        }`}
                      />
                      {!last && <span className={`w-0.5 flex-1 min-h-[28px] ${idx < currentIdx ? 'bg-jdgreen' : 'bg-line'}`} />}
                    </div>
                    <div className={`pb-5 ${done ? '' : 'text-slate'}`}>
                      <div className={`font-medium ${current ? 'text-white' : ''}`}>{STATUS_LABELS[s]}</div>
                      {done && stepTimes[s] && <div className="text-xs text-slate">{dateTime(stepTimes[s] as string)}</div>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {!cancelled && (
          <div className="flex justify-center">
            <Link
              href="/order"
              className="bg-jdred text-white rounded-full px-7 py-2.5 text-sm font-extrabold tracking-widest active:scale-95 transition-transform"
            >
              BACK TO MENU
            </Link>
          </div>
        )}

        {!finished && <PayAtDeliveryNotice />}

        <section className="card p-5 flex flex-col gap-1 text-sm">
          <div className="flex items-center gap-3 mb-1">
            <PaymentEmblem method={order.payment_method} size={32} />
            <span className="font-semibold">{order.payment_method}</span>
          </div>
          <div className="border-t border-line my-2" />
          {order.items.map((i) => (
            <div key={`${i.sku}::${i.flavor ?? ''}`} className="flex justify-between gap-3">
              <span className="min-w-0">
                <span className="block">
                  <span className="text-slate">{i.qty} ×</span> {i.tag || i.name}
                </span>
                {i.flavor && <span className="block text-xs text-slate pl-5">{i.flavor}</span>}
              </span>
              <span className="tabular shrink-0">{money((i.oldPrice && i.oldPrice > i.price ? i.oldPrice : i.price) * i.qty)}</span>
            </div>
          ))}
          <div className="border-t border-line my-2" />
          <div className="flex justify-between">
            <span className="text-slate">Subtotal</span>
            <span className="tabular">
              {money(Number(order.subtotal) + (order.discounts ?? []).reduce((s, x) => s + x.amount, 0))}
            </span>
          </div>
          {(order.discounts ?? []).map((x) => (
            <div key={x.label} className="flex justify-between text-jdgreen">
              <span>{x.label}</span>
              <span className="tabular">-{money(x.amount)}</span>
            </div>
          ))}
          <div className="flex justify-between">
            <span className="text-slate">Delivery</span>
            <span className="tabular">{order.delivery_fee ? money(order.delivery_fee) : 'Free'}</span>
          </div>
          {order.payment_fee > 0 && (
            <div className="flex justify-between">
              <span className="text-slate">{order.payment_method} Fee</span>
              <span className="tabular">{money(order.payment_fee)}</span>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold mt-2">
            <span>Total</span>
            <span className="tabular">{money(order.total)}</span>
          </div>
        </section>

        <section className="card p-5 text-sm">
          <h2 className="font-semibold mb-2">Delivering To</h2>
          {order.customer_name && <div>{order.customer_name}</div>}
          <div className="text-slate">
            {knownDevice ? `${order.address_line}, ${order.city}${order.zip ? ` ${order.zip}` : ''}` : order.city}
          </div>
        </section>

      </div>

      <StoreSignModal
        open={closedOpen}
        onClose={() => setClosedOpen(false)}
        isOpen={store?.isOpen ?? true}
        backAt={store?.backAt ?? null}
        closedNote={<p className="text-sm text-slate mt-3">Your Order Is Saved And Will Be Handled When We&apos;re Back.</p>}
        buttonLabel="Got It"
        onButton={() => setClosedOpen(false)}
      />
    </Shell>
  );
}

/** This page is step 4 (DELIVERY); the bar fills all the way once delivered. */
/** ORDER ETA (top right). Waiting until accepted, then a countdown to the padded estimate. */
function OrderEta({ accepted, target }: { accepted: boolean; target: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [target]);
  const left = target ? Math.max(0, Math.round((new Date(target).getTime() - now) / 1000)) : 0;
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const sec = left % 60;
  const clock = h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
  return (
    <div className="shrink-0 text-right pt-0.5 min-w-[6.5rem]">
      <div className="text-xs text-slate tracking-widest whitespace-nowrap">ORDER ETA</div>
      {accepted && target ? (
        <>
          <div className="text-2xl font-bold mt-1 tabular leading-tight" aria-live="off">
            {left > 0 ? clock : <span className="text-base tracking-wider whitespace-nowrap">ANY MINUTE</span>}
          </div>
          <div className="text-[10px] font-bold italic text-jdred tracking-wider mt-0.5 whitespace-nowrap">ESTIMATE ONLY</div>
        </>
      ) : accepted ? (
        <div className="text-xs font-bold tracking-widest text-jdgreen mt-1.5 whitespace-nowrap">CONFIRMED</div>
      ) : (
        <div className="text-xs font-bold tracking-widest text-[#f5b342] mt-1.5 whitespace-nowrap">WAITING TO ACCEPT</div>
      )}
    </div>
  );
}

function Shell({ children, delivered }: { children: React.ReactNode; delivered?: boolean }) {
  return (
    <>
      <div className="sticky top-0 z-30 bg-ink/95 backdrop-blur border-b border-line">
        <OrderHeader />
        <ProgressBar step={3} currentDone={delivered} />
      </div>
      <main className="tabular max-w-2xl mx-auto px-4 pt-5 pb-[calc(4rem+env(safe-area-inset-bottom))]">{children}</main>
    </>
  );
}
