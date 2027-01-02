'use client';

// TRENDS - pick any past window. WindowBar = the ‹ dates › control in the
// toolbar, WindowPicker = the calendar sheet. All dates are Pacific calendar
// days ('YYYY-MM-DD'); the comparison is always the same-length window before.

import { useState } from 'react';
import { addDaysToDateStr, todayInBusinessTz } from '@/lib/format';
import {
  EARLIEST_DATE,
  daysBetween,
  fitWindow,
  md,
  previousDates,
  weekdayOf,
  type Range,
  type Window,
} from '@/lib/trendsMath';
import { Button, Chip, Icon, IconButton, Modal } from './admin/ui';

/** "Dec 1 – Dec 7", with the year once the dates are old enough to be unclear. */
function span(w: Window) {
  const old = daysBetween(w.start, todayInBusinessTz()) > 330;
  const f = (d: string) => (old ? `${md(d)}, ${d.slice(0, 4)}` : md(d));
  return w.start === w.end ? f(w.start) : `${f(w.start)} – ${f(w.end)}`;
}

export function WindowBar({
  range,
  start,
  end,
  prev,
  firstOrder,
  onPick,
  onOpen,
}: {
  range: Range | 'custom';
  start: string;
  end: string;
  /** The compared window, or null when it had no orders. */
  prev: Window | null;
  firstOrder: string | null;
  onPick: (w: Window) => void;
  onOpen: () => void;
}) {
  const days = daysBetween(start, end) + 1;
  const all = range === 'all';
  const custom = range === 'custom';
  const partial = custom && prev && firstOrder && prev.start < firstOrder;
  return (
    <div className="lg:ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
      <div className={`inline-flex items-center rounded-xl border p-0.5 ${custom ? 'border-white/25 bg-white/[0.07]' : 'border-white/[0.06] bg-white/[0.04]'}`}>
        <IconButton icon="chevronLeft" label="Earlier" disabled={all || start <= EARLIEST_DATE} onClick={() => onPick(fitWindow(addDaysToDateStr(start, -days), days))} />
        <button onClick={onOpen} className="h-8 px-1.5 inline-flex items-center gap-1.5 font-semibold text-white/80 hover:text-white tabular whitespace-nowrap">
          <Icon name="calendar" size={13} className="text-white/45" />
          {range === 'today' ? 'Today' : span({ start, end })}
          <Icon name="chevronDown" size={12} className="text-white/45" />
        </button>
        <IconButton icon="chevronRight" label="Later" disabled={all || end >= todayInBusinessTz()} onClick={() => onPick(fitWindow(addDaysToDateStr(start, days), days))} />
      </div>
      {prev && <span className="text-white/35 whitespace-nowrap">vs {span(prev)}</span>}
      {custom && !prev && <span className="text-white/35">No Earlier Orders To Compare</span>}
      {partial && <span className="text-[#f7c56a] w-full lg:w-auto">Partial Compare - First Order Was {md(firstOrder)}</span>}
    </div>
  );
}

const LENGTHS = [1, 7, 30, 90];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const firstOf = (date: string) => `${date.slice(0, 7)}-01`;
const nextMonth = (first: string) => firstOf(addDaysToDateStr(first, 31));

export function WindowPicker({
  start,
  end,
  all,
  onClose,
  onApply,
}: {
  start: string;
  end: string;
  /** Opened from All Time: start from the last 30 days instead. */
  all: boolean;
  onClose: () => void;
  onApply: (w: Window) => void;
}) {
  const today = todayInBusinessTz();
  const initial = all ? fitWindow(today, 30) : { start, end };
  const initialDays = daysBetween(initial.start, initial.end) + 1;
  /** Fixed length in days, or null = tap a start and an end. */
  const [length, setLength] = useState<number | null>(LENGTHS.includes(initialDays) ? initialDays : null);
  const [win, setWin] = useState<Window>(initial);
  /** True after the start was tapped and before the end is. */
  const [needEnd, setNeedEnd] = useState(false);
  const [month, setMonth] = useState(firstOf(initial.start));

  const lastDay = addDaysToDateStr(nextMonth(month), -1);
  const cells = Array.from({ length: daysBetween(month, lastDay) + 1 }, (_, i) => addDaysToDateStr(month, i));
  const days = daysBetween(win.start, win.end) + 1;
  const prev = previousDates(win.start, win.end);

  function pickLength(n: number | null) {
    setLength(n);
    setNeedEnd(false);
    if (n !== null) {
      const w = fitWindow(win.start, n);
      setWin(w);
      setMonth(firstOf(w.start));
    }
  }
  function tap(d: string) {
    if (length !== null) return setWin(fitWindow(d, length));
    if (!needEnd) {
      setWin({ start: d, end: d });
      setNeedEnd(true);
      return;
    }
    setWin(d < win.start ? { start: d, end: win.start } : { start: win.start, end: d });
    setNeedEnd(false);
  }
  function wholeMonth() {
    setLength(null);
    setNeedEnd(false);
    setWin({ start: month < EARLIEST_DATE ? EARLIEST_DATE : month, end: lastDay > today ? today : lastDay });
  }

  return (
    <Modal
      onClose={onClose}
      title="Choose Dates"
      sub={length === null ? (needEnd ? 'Now Tap The Last Day' : 'Tap The First Day, Then The Last Day') : length === 1 ? 'Tap A Day' : `Tap The First Day Of Your ${length} Days`}
      icon="calendar"
      size="md"
      footer={
        <Button variant="white" size="lg" full disabled={needEnd} onClick={() => onApply(win)}>
          {needEnd ? 'Tap The Last Day' : `Show ${span(win)}`}
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2">
        {LENGTHS.map((n) => (
          <Chip key={n} active={length === n} onClick={() => pickLength(n)}>
            {n === 1 ? '1 Day' : `${n} Days`}
          </Chip>
        ))}
        <Chip active={length === null} onClick={() => pickLength(null)}>
          Start + End
        </Chip>
      </div>

      <div className="flex items-center justify-between mt-4 mb-1">
        <IconButton icon="chevronLeft" label="Previous month" size={40} disabled={month <= firstOf(EARLIEST_DATE)} onClick={() => setMonth(firstOf(addDaysToDateStr(month, -1)))} />
        <div className="text-center">
          <div className="text-sm font-semibold">
            {MONTH_NAMES[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}
          </div>
          <button onClick={wholeMonth} className="text-[11px] text-white/50 hover:text-white underline underline-offset-2 px-2 py-1">
            Whole Month
          </button>
        </div>
        <IconButton icon="chevronRight" label="Next month" size={40} disabled={month >= firstOf(today)} onClick={() => setMonth(nextMonth(month))} />
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <div key={i} className="text-[11px] text-white/35 pb-1">
            {d}
          </div>
        ))}
        {cells.map((d, i) => {
          const off = d < EARLIEST_DATE || d > today;
          const inside = d >= win.start && d <= win.end;
          const edge = d === win.start || d === win.end;
          return (
            <button
              key={d}
              disabled={off}
              onClick={() => tap(d)}
              aria-label={md(d)}
              aria-pressed={inside}
              style={i === 0 ? { gridColumnStart: weekdayOf(d) + 1 } : undefined}
              className={`h-10 text-sm tabular ${
                edge
                  ? `bg-white text-ink font-semibold ${win.start === win.end ? 'rounded-xl' : d === win.start ? 'rounded-l-xl' : 'rounded-r-xl'}`
                  : inside
                  ? 'bg-white/[0.12] text-white'
                  : off
                  ? 'text-white/15'
                  : 'text-white/75 hover:bg-white/[0.06] rounded-xl'
              } ${d === today && !edge ? 'font-bold text-[#ff6b6b]' : ''}`}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>

      {/* Always two lines so the sheet doesn't jump between taps */}
      <div className="mt-3 text-center text-xs tabular leading-relaxed">
        <div className="text-white/80 font-semibold">
          {span(win)} · {days} Day{days === 1 ? '' : 's'}
        </div>
        <div className="text-white/40">Compared To {span(prev)}</div>
      </div>
    </Modal>
  );
}
