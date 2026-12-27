'use client';

// New Year countdown panel for /order: red LED digits counting down to
// midnight Jan 1 Pacific (NEW_YEAR_AT in lib/orders.ts). Last minute pulses, last 10 seconds shake. At zero it turns
// into HAPPY NEW YEAR and fires the fireworks finale ('jd-new-year').
// Clock is the visitor's, so it renders after mount; the panel keeps its
// height from the first paint so nothing jumps.

import { useEffect, useRef, useState } from 'react';
import { NEW_YEAR_AT, activeTheme } from '@/lib/orders';

const TARGET = new Date(NEW_YEAR_AT).getTime();
const YEAR = new Date(TARGET + 86_400_000).getUTCFullYear();
const pad = (n: number) => String(n).padStart(2, '0');

function Digits({ value, label, hot }: { value: string; label: string; hot: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <div className="relative font-mono font-bold text-[26px] min-[380px]:text-[30px] leading-none tracking-[0.06em]">
        {/* unlit segments behind, like a real LED display */}
        <span className="text-[#ff2a3d]/[0.09] select-none" aria-hidden="true">
          88
        </span>
        <span
          className={`absolute inset-0 text-[#ff3347] ${hot ? 'ny-hot' : ''}`}
          style={{ textShadow: '0 0 6px rgba(255,51,71,.85), 0 0 18px rgba(255,51,71,.45)' }}
        >
          {value}
        </span>
      </div>
      <div className="text-[9px] font-bold tracking-[0.2em] text-white/35 mt-1">{label}</div>
    </div>
  );
}

function Colon({ on }: { on: boolean }) {
  return (
    <div
      className="font-mono font-bold text-[24px] min-[380px]:text-[28px] leading-none -mt-3.5 text-[#ff3347] transition-opacity duration-150"
      style={{ opacity: on ? 1 : 0.15, textShadow: '0 0 8px rgba(255,51,71,.8)' }}
      aria-hidden="true"
    >
      :
    </div>
  );
}

export default function NewYearTimer() {
  const [now, setNow] = useState<number | null>(null);
  const fired = useRef(false);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const left = now === null ? null : Math.max(0, Math.ceil((TARGET - now) / 1000));
  useEffect(() => {
    if (left === 0 && now !== null && !fired.current && now - TARGET < 60_000) {
      fired.current = true;
      window.dispatchEvent(new Event('jd-new-year'));
    }
  }, [left, now]);

  if (activeTheme() !== 'newyear') return null;

  const shell =
    'relative overflow-hidden rounded-2xl border border-[#ff3347]/25 bg-[#07080a] mb-5 px-3 py-3 shadow-[inset_0_0_24px_rgba(255,51,71,.08),0_0_0_1px_rgba(0,0,0,.6)]';

  if (left === null) return <div className={`${shell} h-[92px]`} aria-hidden="true" />;

  if (left === 0) {
    return (
      <div className={`${shell} h-[92px] flex flex-col items-center justify-center border-[#F5C542]/40`}>
        <div
          className="text-2xl min-[380px]:text-[28px] font-extrabold tracking-wider text-[#F5C542] ny-hot"
          style={{ textShadow: '0 0 10px rgba(245,197,66,.8), 0 0 28px rgba(245,197,66,.4)' }}
        >
          HAPPY NEW YEAR
        </div>
        <div className="text-[11px] font-bold tracking-[0.35em] text-white/70 mt-1">{YEAR}</div>
      </div>
    );
  }

  const d = Math.floor(left / 86_400);
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const tick = (now ?? 0) % 1000 < 500;
  const lastMinute = left <= 60;
  const lastTen = left <= 10;

  return (
    <div className={`${shell} h-[92px] ${lastTen ? 'ny-shake' : ''}`} role="timer" aria-label={`New Year in ${d} days ${h} hours ${m} minutes ${s} seconds`}>
      {/* faint scanlines for the screen look */}
      <div
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,.025) 0 1px, transparent 1px 3px)' }}
        aria-hidden="true"
      />

      <div className="relative flex items-center justify-between gap-3 h-full pl-2 pr-1">
        <div className="shrink-0 text-[10px] font-extrabold tracking-[0.15em] text-[#F5C542] leading-tight">
          NEW YEAR
          <br />
          {YEAR}
        </div>

        <div className={`flex items-center gap-1 min-[380px]:gap-1.5 ${lastMinute ? 'ny-pulse' : ''}`}>
          <Digits value={pad(d)} label="DAYS" hot={lastTen} />
          <Colon on={tick} />
          <Digits value={pad(h)} label="HRS" hot={lastTen} />
          <Colon on={tick} />
          <Digits value={pad(m)} label="MIN" hot={lastTen} />
          <Colon on={tick} />
          <Digits value={pad(s)} label="SEC" hot={lastTen} />
        </div>
      </div>
    </div>
  );
}
