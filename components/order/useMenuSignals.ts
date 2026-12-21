'use client';

// Browsing signals for the personal menu (logged-in customers only - the
// server ignores the rest). Batched and sent in the background; losing one
// never matters. See app/api/order/events and lib/menuRank.ts.

import { useCallback, useEffect, useRef } from 'react';
import type { EventKind } from '@/lib/menuRank';

const FLUSH_MS = 2500;

export function useMenuSignals(enabled: boolean) {
  const queue = useRef<{ sku: string; kind: EventKind }[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const events = queue.current.splice(0);
    if (!events.length) return;
    const body = JSON.stringify({ events });
    try {
      if (navigator.sendBeacon?.('/api/order/events', new Blob([body], { type: 'application/json' }))) return;
    } catch {}
    fetch('/api/order/events', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  }, []);

  const track = useCallback(
    (sku: string, kind: EventKind) => {
      if (!enabled) return;
      queue.current.push({ sku, kind });
      if (!timer.current) timer.current = setTimeout(flush, FLUSH_MS);
    },
    [enabled, flush]
  );

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  return track;
}
