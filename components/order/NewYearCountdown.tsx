'use client';

// One gold line under the header's star strip: a live countdown to midnight
// Jan 1 Pacific (NEW_YEAR_AT in lib/orders.ts), then HAPPY NEW YEAR for the
// rest of New Year's Day. Renders after mount (clock is the visitor's), but
// keeps its height from the first paint so nothing jumps.

import { useEffect, useState } from 'react';
import { NEW_YEAR_AT } from '@/lib/orders';

const TARGET = new Date(NEW_YEAR_AT).getTime();
const YEAR = new Date(TARGET + 86_400_000).getUTCFullYear();

export default function NewYearCountdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  let text = '';
  if (now !== null) {
    const left = Math.max(0, Math.floor((TARGET - now) / 1000));
    if (left === 0) {
      text = `HAPPY NEW YEAR ${YEAR}`;
    } else {
      const d = Math.floor(left / 86_400);
      const h = Math.floor((left % 86_400) / 3600);
      const m = Math.floor((left % 3600) / 60);
      const s = left % 60;
      const pad = (n: number) => String(n).padStart(2, '0');
      text = `NEW YEAR IN ${d ? `${d}D ` : ''}${pad(h)}:${pad(m)}:${pad(s)}`;
    }
  }

  return (
    <div className="h-5 flex items-center justify-center pointer-events-none" aria-live="off">
      <span
        className="text-[11px] font-bold tracking-widest tabular text-[#F5C542]"
        style={{ textShadow: '0 0 10px rgba(245, 197, 66, .45)' }}
      >
        {text}
      </span>
    </div>
  );
}
