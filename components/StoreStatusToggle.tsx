'use client';

import { useEffect, useState } from 'react';
import { formatBackAt, type StoreStatus } from '@/lib/orders';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** datetime-local value (device's local time) for 1 hour from now, on the hour. */
function defaultBackAt() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Open / Closed switch for the public /order page. Closing asks when
 * Johnny will be back (optional); the sign flips back to Open by itself
 * at that time.
 */
export default function StoreStatusToggle({ compact }: { compact?: boolean }) {
  const [status, setStatus] = useState<StoreStatus | null>(null);
  const [picking, setPicking] = useState(false);
  const [backAt, setBackAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const load = () =>
      fetch('/api/store-status', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setStatus(d))
        .catch(() => {});
    load();
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 60_000);
    return () => clearInterval(id);
  }, []);

  async function save(isOpen: boolean) {
    setBusy(true);
    setErr('');
    const res = await fetch('/api/store-status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isOpen, backAt: !isOpen && backAt ? new Date(backAt).toISOString() : null }),
    });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(d.error ?? 'Could Not Save.');
      return;
    }
    setStatus(d);
    setPicking(false);
  }

  if (!status) return <div className={compact ? 'h-9 w-28' : 'h-9'} />;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => (status.isOpen ? (setPicking((p) => !p), setBackAt(defaultBackAt())) : save(true))}
          disabled={busy}
          aria-label={status.isOpen ? 'Store Is Open. Tap To Close' : 'Store Is Closed. Tap To Open'}
          className={`h-9 pl-2 pr-3 rounded-full border text-xs font-bold tracking-widest flex items-center gap-2 disabled:opacity-50 ${
            status.isOpen
              ? 'border-jdgreen/60 bg-jdgreen/15 text-jdgreen'
              : 'border-jdred/60 bg-jdred/15 text-jdred'
          }`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${status.isOpen ? 'bg-jdgreen animate-pulse' : 'bg-jdred'}`} />
          {busy ? 'SAVING...' : status.isOpen ? 'OPEN' : 'CLOSED'}
        </button>
        {!status.isOpen && (
          <span className="text-xs text-slate">
            {status.backAt ? `Back ${formatBackAt(status.backAt)}` : 'No Return Time Set'} ·{' '}
            <button onClick={() => save(true)} disabled={busy} className="text-jdgreen underline">
              Open Now
            </button>
          </span>
        )}
      </div>

      {picking && status.isOpen && (
        <div className="bg-paper rounded-lg p-3 flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="text-[11px] text-slate tracking-wide">BACK AT (OPTIONAL)</span>
            <input
              type="datetime-local"
              value={backAt}
              onChange={(e) => setBackAt(e.target.value)}
              className="block mt-1 border border-line rounded px-2 py-1.5 text-sm bg-ink"
            />
          </label>
          <button
            onClick={() => save(false)}
            disabled={busy}
            className="bg-jdred text-white rounded px-3 py-1.5 text-sm font-medium"
          >
            Close Store
          </button>
          <button onClick={() => setPicking(false)} className="text-sm text-slate px-2 py-1.5">
            Cancel
          </button>
          {err && <div className="w-full text-xs text-jdred">{err}</div>}
        </div>
      )}
    </div>
  );
}
