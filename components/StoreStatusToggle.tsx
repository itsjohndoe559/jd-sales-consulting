'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBackAt, type StoreStatus } from '@/lib/orders';
import { Icon, Switch } from './admin/ui';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** datetime-local value (device's local time). */
function localValue(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Quick "back in..." picks. Rounded to the next 5 minutes so times read clean. */
function quickPicks(): { key: string; label: string; value: string }[] {
  const now = Date.now();
  const inMin = (m: number) => {
    const d = new Date(now + m * 60000);
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    return localValue(d);
  };
  const tomorrow = new Date(now + 24 * 60 * 60000);
  tomorrow.setHours(10, 0, 0, 0);
  return [
    { key: '30m', label: '30 Min', value: inMin(30) },
    { key: '1h', label: '1 Hour', value: inMin(60) },
    { key: '2h', label: '2 Hours', value: inMin(120) },
    { key: 'tmrw', label: 'Tomorrow 10 AM', value: localValue(tomorrow) },
    { key: 'none', label: 'No Time', value: '' },
  ];
}

/**
 * Open / Closed switch for the public /order page. Closing asks when
 * Johnny will be back (optional); the sign flips back to Open by itself
 * at that time.
 */
/**
 * `compact`: smaller (dashboard card). `header`: full size on tablet/desktop,
 * compact on phones so it fits beside a page title; its picker opens to the
 * right edge.
 */
export default function StoreStatusToggle({ compact, header }: { compact?: boolean; header?: boolean }) {
  const [status, setStatus] = useState<StoreStatus | null>(null);
  const [picking, setPicking] = useState(false);
  const [backAt, setBackAt] = useState('');
  const [pick, setPick] = useState('1h');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef<HTMLDivElement>(null);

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

  // Close the picker on outside click / Escape.
  useEffect(() => {
    if (!picking) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setPicking(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicking(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [picking]);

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

  function startClosing() {
    const picks = quickPicks();
    setPick('1h');
    setBackAt(picks.find((p) => p.key === '1h')!.value);
    setPicking(true);
  }

  if (!status) return <div className={`rounded-2xl bg-white/[0.03] animate-pulse ${compact ? 'h-12 w-44' : 'h-14 w-64'}`} />;

  const open = status.isOpen;
  // Size classes: compact everywhere, full everywhere, or compact -> full at sm.
  const sz = compact
    ? { box: 'pl-2.5 pr-3 py-2 gap-3', icon: 'w-8 h-8', title: 'text-[13px]', sub: 'max-w-[160px]' }
    : header
    ? { box: 'pl-2 pr-2.5 py-1.5 gap-2 sm:pl-3 sm:pr-4 sm:py-2.5 sm:gap-3', icon: 'w-8 h-8 sm:w-9 sm:h-9', title: 'text-[13px] sm:text-sm', sub: 'max-w-[120px] sm:max-w-[160px]' }
    : { box: 'pl-3 pr-4 py-2.5 gap-3', icon: 'w-9 h-9', title: 'text-sm', sub: 'max-w-[160px]' };
  const sub = open ? 'Taking Orders' : status.backAt ? `Back ${formatBackAt(status.backAt)}` : 'No Return Time Set';

  return (
    <div ref={ref} className="relative">
      <div
        className={`flex items-center rounded-2xl border transition-colors ${sz.box} ${
          open ? 'border-jdgreen/25 bg-jdgreen/[0.07]' : 'border-jdred/30 bg-jdred/[0.08]'
        }`}
      >
        <span
          className={`relative rounded-xl flex items-center justify-center ${sz.icon} ${
            open ? 'bg-jdgreen/15 text-[#3ddc97]' : 'bg-jdred/15 text-[#ff6b6b]'
          }`}
        >
          <Icon name="store" size={compact ? 15 : 17} />
          <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#121417] ${open ? 'bg-jdgreen' : 'bg-jdred'}`} />
        </span>
        <div className="min-w-0 mr-0.5">
          <div className={`font-semibold leading-tight whitespace-nowrap ${sz.title}`}>{busy ? 'Saving...' : open ? 'Store Open' : 'Store Closed'}</div>
          <div className={`text-[11px] text-white/50 truncate ${sz.sub}`}>{sub}</div>
        </div>
        <Switch
          on={open}
          disabled={busy}
          label={open ? 'Store Is Open. Tap To Close' : 'Store Is Closed. Tap To Open'}
          onChange={() => (open ? (picking ? setPicking(false) : startClosing()) : save(true))}
        />
      </div>

      {picking && open && (
        <div className={`absolute ${compact ? 'left-0' : header ? 'right-0' : 'left-0 sm:left-auto sm:right-0'} top-full mt-2 z-40 w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-[#1B1E23] shadow-[0_20px_50px_-10px_rgba(0,0,0,.8)] p-4 animate-[fadeIn_.12s_ease-out]`}>
          <div className="flex items-center justify-between mb-1">
            <div className="font-semibold">Close The Store</div>
            <button onClick={() => setPicking(false)} aria-label="Cancel" className="text-white/40 hover:text-white p-1 -m-1">
              <Icon name="x" size={16} />
            </button>
          </div>
          <p className="text-xs text-white/50 mb-3">Customers can still order. The sign says when you&apos;re back and reopens on its own.</p>
          <div className="text-[11px] font-medium text-white/45 mb-1.5">Back In</div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {quickPicks().map((p) => (
              <button
                key={p.key}
                onClick={() => {
                  setPick(p.key);
                  setBackAt(p.value);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors ${
                  pick === p.key ? 'bg-white text-ink border-white' : 'border-white/10 text-white/70 hover:border-white/25'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="block mb-4">
            <span className="text-[11px] font-medium text-white/45">Or Pick A Time</span>
            <input
              type="datetime-local"
              value={backAt}
              onChange={(e) => {
                setBackAt(e.target.value);
                setPick(e.target.value ? 'custom' : 'none');
              }}
              className="block w-full mt-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm focus:outline-none focus:border-white/30"
            />
          </label>
          <button
            onClick={() => save(false)}
            disabled={busy}
            className="w-full rounded-xl bg-jdred text-white py-2.5 text-sm font-semibold disabled:opacity-50 hover:brightness-110 transition"
          >
            {busy ? 'Closing...' : backAt ? `Close Until ${formatBackAt(new Date(backAt).toISOString())}` : 'Close Store'}
          </button>
          {err && <div className="text-xs text-[#ff6b6b] mt-2">{err}</div>}
        </div>
      )}
    </div>
  );
}
