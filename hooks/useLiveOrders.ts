'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Order } from '@/lib/orders';

/**
 * Keeps an order list live without a page reload: polls `url` every
 * `intervalMs` while the tab is visible, and right away whenever the page
 * comes back into view (switching tabs/apps, unlocking the phone, iOS
 * restoring the page from its back/forward cache, reconnecting).
 * A failed check keeps the last good list. Call `reload()` after an action.
 */
export function useLiveOrders(url: string, initial: Order[] | null, intervalMs = 8_000) {
  const [orders, setOrders] = useState<Order[] | null>(initial);
  const inFlight = useRef(false);

  // A server re-render (e.g. navigation) hands us fresh data - take it.
  useEffect(() => setOrders(initial), [initial]);

  const reload = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.orders)) setOrders(data.orders);
    } catch {
      // offline / blip - next check retries
    } finally {
      inFlight.current = false;
    }
  }, [url]);

  useEffect(() => {
    if (initial === null) return; // orders table not readable - nothing to poll
    const tick = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const id = setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    window.addEventListener('online', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
      window.removeEventListener('online', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [initial, intervalMs, reload]);

  return { orders, reload };
}
