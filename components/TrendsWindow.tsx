'use client';

// TRENDS - pick any past window and what it's compared to.
//   WindowBar     = the ‹ dates › control + the ‹ vs dates › control in the toolbar
//   WindowPicker  = the calendar sheet (main dates, or compare dates)
//   CompareTable  = side-by-side numbers, shown only when compare dates are hand-picked
// All dates are Pacific calendar days ('YYYY-MM-DD'). The compare window is
// always the same length as the main one (so the chart lines up day by day);
// by default it's the window right before.

import { useState } from 'react';
import { addDaysToDateStr, money, todayInBusinessTz } from '@/lib/format';
import {
  EARLIEST_DATE,
  change,
  daysBetween,
  fitWindow,
  md,
  orderSize,
  points,
  previousDates,
  weekdayOf,
  WEEKDAYS,
  type Delta,
  type Range,
  type TOrder,
  type Totals,
  type Window,
} from '@/lib/trendsMath';
import { Button, Chip, DeltaPill, Icon, IconButton, Modal, Panel, PanelHeader } from './admin/ui';

/** "Dec 1 – Dec 7", with the year once the dates are old enough to be unclear. */
export function span(w: Window) {
  const old = daysBetween(w.start, todayInBusinessTz()) > 330;
  const f = (d: string) => (old ? `${md(d)}, ${d.slice(0, 4)}` : md(d));
  return w.start === w.end ? f(w.start) : `${f(w.start)} – ${f(w.end)}`;
}

const shift = (w: Window, n: number): Window => ({ start: addDaysToDateStr(w.start, n), end: addDaysToDateStr(w.end, n) });

export function WindowBar({
  range,
  start,
  end,
  cmp,
  cmpHasOrders,
  cmpPicked,
  firstOrder,
  onPick,
  onCompare,
  onOpen,
  onOpenCompare,
}: {
  range: Range | 'custom';
  start: string;
  end: string;
  /** The compare window (null on All Time). */
  cmp: Window | null;
  cmpHasOrders: boolean;
  /** True when the compare dates were hand-picked (not just "right before"). */
  cmpPicked: boolean;
  firstOrder: string | null;
  onPick: (w: Window) => void;
  onCompare: (w: Window | null) => void;
  onOpen: () => void;
  onOpenCompare: () => void;
}) {
  const days = daysBetween(start, end) + 1;
  const all = range === 'all';
  const today = todayInBusinessTz();
  const partial = cmp && cmpHasOrders && firstOrder && cmp.start < firstOrder;
  return (
    <div className="lg:ml-auto flex flex-wrap items-center gap-2 text-xs">
      <div className={`inline-flex items-center rounded-xl border p-0.5 ${range === 'custom' ? 'border-white/25 bg-white/[0.07]' : 'border-white/[0.06] bg-white/[0.04]'}`}>
        <IconButton icon="chevronLeft" label="Earlier" disabled={all || start <= EARLIEST_DATE} onClick={() => onPick(fitWindow(addDaysToDateStr(start, -days), days))} />
        <button onClick={onOpen} className="h-8 px-1.5 inline-flex items-center gap-1.5 font-semibold text-white/80 hover:text-white tabular whitespace-nowrap">
          <Icon name="calendar" size={13} className="text-white/45" />
          {range === 'today' ? 'Today' : span({ start, end })}
          <Icon name="chevronDown" size={12} className="text-white/45" />
        </button>
        <IconButton icon="chevronRight" label="Later" disabled={all || end >= today} onClick={() => onPick(fitWindow(addDaysToDateStr(start, days), days))} />
      </div>
      {cmp && (
        <div className={`inline-flex items-center rounded-xl border p-0.5 ${cmpPicked ? 'border-[#338ced]/50 bg-[#338ced]/10' : 'border-white/[0.06] bg-white/[0.02]'}`}>
          <IconButton icon="chevronLeft" label="Compare earlier" disabled={cmp.start <= EARLIEST_DATE} onClick={() => onCompare(fitWindow(addDaysToDateStr(cmp.start, -days), days))} />
          <button onClick={onOpenCompare} className={`h-8 px-1.5 inline-flex items-center gap-1.5 font-semibold tabular whitespace-nowrap ${cmpPicked ? 'text-[#8cc2ff]' : 'text-white/50 hover:text-white'}`}>
            <span className="font-normal opacity-70">vs</span>
            {span(cmp)}
            <Icon name="chevronDown" size={12} className="opacity-60" />
          </button>
          <IconButton icon="chevronRight" label="Compare later" disabled={cmp.end >= today} onClick={() => onCompare(fitWindow(addDaysToDateStr(cmp.start, days), days))} />
          {cmpPicked && <IconButton icon="x" label="Compare to the dates right before" onClick={() => onCompare(null)} />}
        </div>
      )}
      {cmp && !cmpHasOrders && <span className="text-white/35">No Orders In Those Dates</span>}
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
  compareFor,
  onClose,
  onApply,
}: {
  start: string;
  end: string;
  /** Opened from All Time: start from the last 30 days instead. */
  all: boolean;
  /** Set when picking compare dates: the main window (fixes the length and is marked on the calendar). */
  compareFor?: Window;
  onClose: () => void;
  onApply: (w: Window) => void;
}) {
  const today = todayInBusinessTz();
  const cmpMode = !!compareFor;
  const initial = all && !cmpMode ? fitWindow(today, 30) : { start, end };
  const initialDays = daysBetween(initial.start, initial.end) + 1;
  /** Fixed length in days, or null = tap a start and an end. */
  const [length, setLength] = useState<number | null>(cmpMode || LENGTHS.includes(initialDays) ? initialDays : null);
  const [win, setWin] = useState<Window>(initial);
  /** True after the start was tapped and before the end is. */
  const [needEnd, setNeedEnd] = useState(false);
  const [month, setMonth] = useState(firstOf(initial.start));

  const lastDay = addDaysToDateStr(nextMonth(month), -1);
  const cells = Array.from({ length: daysBetween(month, lastDay) + 1 }, (_, i) => addDaysToDateStr(month, i));
  const days = daysBetween(win.start, win.end) + 1;
  const other = compareFor ?? previousDates(win.start, win.end);

  function go(w: Window) {
    setWin(w);
    setMonth(firstOf(w.start));
  }
  function pickLength(n: number | null) {
    setLength(n);
    setNeedEnd(false);
    if (n !== null) go(fitWindow(win.start, n));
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

  // Quick picks for compare dates, all the same length as the main window.
  const quick: { label: string; w: Window }[] = [];
  if (compareFor) {
    const n = daysBetween(compareFor.start, compareFor.end) + 1;
    quick.push({ label: 'Right Before', w: previousDates(compareFor.start, compareFor.end) });
    if (n <= 7) {
      quick.push({ label: '2 Weeks Before', w: shift(compareFor, -14) });
      quick.push({ label: '4 Weeks Before', w: shift(compareFor, -28) });
    }
    if (n <= 31) quick.push({ label: '8 Weeks Before', w: shift(compareFor, -56) });
    if (n <= 90) quick.push({ label: 'Year Before', w: shift(compareFor, -364) });
  }
  const okQuick = quick.filter((q) => q.w.start >= EARLIEST_DATE);
  const lengthText = length === 1 ? 'Day' : `${length} Days`;

  return (
    <Modal
      onClose={onClose}
      title={cmpMode ? 'Compare To' : 'Choose Dates'}
      sub={
        cmpMode
          ? `Tap The First Day To Compare Against ${span(compareFor!)}`
          : length === null
          ? needEnd
            ? 'Now Tap The Last Day'
            : 'Tap The First Day, Then The Last Day'
          : length === 1
          ? 'Tap A Day'
          : `Tap The First Day Of Your ${length} Days`
      }
      icon={cmpMode ? 'refresh' : 'calendar'}
      iconTone={cmpMode ? 'blue' : 'gray'}
      size="md"
      footer={
        <Button variant="white" size="lg" full disabled={needEnd} onClick={() => onApply(win)}>
          {needEnd ? 'Tap The Last Day' : cmpMode ? `Compare To ${span(win)}` : `Show ${span(win)}`}
        </Button>
      }
    >
      {cmpMode ? (
        <div className="flex flex-wrap gap-2">
          {okQuick.map((q) => (
            <Chip key={q.label} active={q.w.start === win.start} onClick={() => go(q.w)}>
              {q.label}
            </Chip>
          ))}
        </div>
      ) : (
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
      )}

      <div className="flex items-center justify-between mt-4 mb-1">
        <IconButton icon="chevronLeft" label="Previous month" size={40} disabled={month <= firstOf(EARLIEST_DATE)} onClick={() => setMonth(firstOf(addDaysToDateStr(month, -1)))} />
        <div className="text-center">
          <div className="text-sm font-semibold">
            {MONTH_NAMES[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}
          </div>
          {cmpMode ? (
            <div className="text-[11px] text-white/40 px-2 py-1">{lengthText} · Same Length</div>
          ) : (
            <button onClick={wholeMonth} className="text-[11px] text-white/50 hover:text-white underline underline-offset-2 px-2 py-1">
              Whole Month
            </button>
          )}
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
          // In compare mode, the main dates get a small red dot so you can see both.
          const mainDay = cmpMode && d >= compareFor!.start && d <= compareFor!.end;
          return (
            <button
              key={d}
              disabled={off}
              onClick={() => tap(d)}
              aria-label={md(d)}
              aria-pressed={inside}
              style={i === 0 ? { gridColumnStart: weekdayOf(d) + 1 } : undefined}
              className={`relative h-10 text-sm tabular ${
                edge
                  ? `${cmpMode ? 'bg-[#338ced] text-white' : 'bg-white text-ink'} font-semibold ${win.start === win.end ? 'rounded-xl' : d === win.start ? 'rounded-l-xl' : 'rounded-r-xl'}`
                  : inside
                  ? cmpMode
                    ? 'bg-[#338ced]/25 text-white'
                    : 'bg-white/[0.12] text-white'
                  : off
                  ? 'text-white/15'
                  : 'text-white/75 hover:bg-white/[0.06] rounded-xl'
              } ${d === today && !edge ? 'font-bold text-[#ff6b6b]' : ''}`}
            >
              {Number(d.slice(8))}
              {mainDay && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-jdred" />}
            </button>
          );
        })}
      </div>

      {/* Always two lines so the sheet doesn't jump between taps */}
      <div className="mt-3 text-center text-xs tabular leading-relaxed">
        <div className="text-white/80 font-semibold">
          {cmpMode ? span(compareFor!) : span(win)} · {days} Day{days === 1 ? '' : 's'}
          {cmpMode && days === 7 && ` · ${WEEKDAYS[weekdayOf(compareFor!.start)]}-${WEEKDAYS[weekdayOf(compareFor!.end)]}`}
        </div>
        <div className={cmpMode ? 'text-[#8cc2ff]' : 'text-white/40'}>Compared To {cmpMode ? span(win) : span(other)}</div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

/** "Dec 26 –" over "Jan 1" (table headers). */
function twoLine(w: Window) {
  if (w.start === w.end) return span(w);
  const [a, b] = span(w).split(' – ');
  return (
    <>
      <span className="block whitespace-nowrap">{a} –</span>
      <span className="block whitespace-nowrap">{b}</span>
    </>
  );
}

type Row = { label: string; a: string; b: string; delta: Delta; unit?: string; lowerIsBetter?: boolean };

/** This window and the picked window, number by number. */
export function CompareTable({
  now,
  prev,
  nowLive,
  prevLive,
  win,
  cmp,
  hasOrders,
}: {
  now: Totals;
  prev: Totals;
  nowLive: TOrder[];
  prevLive: TOrder[];
  win: Window;
  cmp: Window;
  hasOrders: boolean;
}) {
  const sa = orderSize(nowLive);
  const sb = orderSize(prevLive);
  const avg = (t: Totals) => (t.orders ? t.revenue / t.orders : 0);
  const cancel = (t: Totals) => (t.placed ? t.cancelled / t.placed : 0);
  const margin = (t: Totals) => (t.costedRevenue ? t.profit / t.costedRevenue : null);
  /** Whole dollars for totals so both columns fit on a phone. */
  const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
  const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)}%`);
  const ma = margin(now);
  const mb = margin(prev);
  const rows: Row[] = [
    { label: 'Revenue', a: usd(now.revenue), b: usd(prev.revenue), delta: change(now.revenue, prev.revenue, hasOrders) },
    { label: 'Profit', a: usd(now.profit), b: usd(prev.profit), delta: change(now.profit, prev.profit, hasOrders) },
    { label: 'Margin', a: pct(ma), b: pct(mb), delta: ma !== null && mb !== null ? points(ma, mb, hasOrders) : null, unit: ' pts' },
    { label: 'Orders', a: String(now.orders), b: String(prev.orders), delta: change(now.orders, prev.orders, hasOrders) },
    { label: 'Customers', a: String(now.customers), b: String(prev.customers), delta: change(now.customers, prev.customers, hasOrders) },
    { label: 'New Customers', a: String(now.newCustomers), b: String(prev.newCustomers), delta: change(now.newCustomers, prev.newCustomers, hasOrders) },
    { label: 'Avg Order', a: money(avg(now)), b: money(avg(prev)), delta: change(avg(now), avg(prev), hasOrders && prev.orders > 0) },
    { label: 'Median Order', a: money(sa.median ?? 0), b: money(sb.median ?? 0), delta: sa.median !== null && sb.median !== null ? change(sa.median, sb.median, hasOrders) : null },
    { label: 'Items Sold', a: String(now.units), b: String(prev.units), delta: change(now.units, prev.units, hasOrders) },
    { label: 'Discounts', a: usd(now.discount), b: usd(prev.discount), delta: change(now.discount, prev.discount, hasOrders), lowerIsBetter: true },
    { label: 'Delivery + Fees', a: usd(now.fees), b: usd(prev.fees), delta: change(now.fees, prev.fees, hasOrders) },
    { label: 'Cancel Rate', a: now.placed ? pct(cancel(now)) : '—', b: prev.placed ? pct(cancel(prev)) : '—', delta: now.placed && prev.placed ? points(cancel(now), cancel(prev), hasOrders) : null, unit: ' pts', lowerIsBetter: true },
  ];
  const cols = 'grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_3.5rem] gap-2 items-end';
  return (
    <Panel>
      <PanelHeader title="Side By Side" sub="Your dates vs the dates you picked to compare" icon="layers" />
      <div className={`${cols} text-[11px] pb-2 border-b border-white/[0.06]`}>
        <span />
        <span className="text-right font-semibold text-white/80 leading-tight">{twoLine(win)}</span>
        <span className="text-right font-semibold text-[#8cc2ff] leading-tight">{twoLine(cmp)}</span>
        <span />
      </div>
      {rows.map((r) => {
        const good = typeof r.delta === 'number' && r.lowerIsBetter ? r.delta < 0 : undefined;
        return (
          <div key={r.label} className={`${cols} text-xs tabular py-2 border-b border-white/[0.05] last:border-b-0`}>
            <span className="text-white/60 truncate">{r.label}</span>
            <span className="text-right font-semibold">{r.a}</span>
            <span className="text-right text-white/55">{r.b}</span>
            <span className="text-right">
              <DeltaPill value={r.delta} good={good} suffix={r.unit ?? '%'} />
            </span>
          </div>
        );
      })}
    </Panel>
  );
}
