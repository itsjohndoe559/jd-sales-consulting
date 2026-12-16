'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { businessDayRange } from '@/lib/format';
import SearchBar from './SearchBar';
import FilterChips from './FilterChips';
import TransactionRow from './TransactionRow';
import { matchScore } from '@/lib/search';
import { PageHeader, MetricsBar, Metric, Button, EmptyState, inputCls } from './admin/ui';
import type { Transaction, PaymentMethod } from '@/lib/types';

const METHODS: PaymentMethod[] = [
  'Cash',
  'Zelle',
  'Apple Pay',
  'Cash App',
  'Square',
  'PayPal',
  'Other',
];

export default function TransactionsClient({
  transactions,
}: {
  transactions: Transaction[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [methods, setMethods] = useState<string[]>(() =>
    (searchParams.get('methods') ?? '').split(',').filter(Boolean)
  );
  const [startDate, setStartDate] = useState(() => searchParams.get('start') ?? '');
  const [endDate, setEndDate] = useState(() => searchParams.get('end') ?? '');

  // Keep the URL in sync (for reload/bookmark) without triggering a
  // Next.js server re-render on every keystroke.
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (methods.length) params.set('methods', methods.join(','));
    if (startDate) params.set('start', startDate);
    if (endDate) params.set('end', endDate);
    const qs = params.toString();
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
  }, [search, methods, startDate, endDate, pathname]);

  function toggleMethod(m: string) {
    setMethods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  }

  function clearAll() {
    setSearch('');
    setMethods([]);
    setStartDate('');
    setEndDate('');
  }

  const filtered = useMemo(() => {
    const startBoundary = startDate ? businessDayRange(startDate).start : null;
    const endBoundary = endDate ? businessDayRange(endDate).end : null;
    const q = search.trim().toLowerCase();

    const withScore = transactions
      .map((t) => {
        let bestScore: number | null = q ? null : 0;
        if (q) {
          for (const i of t.items) {
            const s = matchScore(q, i.sku, i.name);
            if (s !== null && (bestScore === null || s < bestScore)) bestScore = s;
          }
        }
        return { t, score: bestScore };
      })
      .filter(({ t, score }) => {
        if (methods.length > 0 && !methods.includes(t.payment_method)) return false;
        const created = new Date(t.created_at);
        if (startBoundary && created < startBoundary) return false;
        if (endBoundary && created > endBoundary) return false;
        if (q && score === null) return false;
        return true;
      });

    // SKU matches first (lower score = better); only reorders while a
    // search query is active, otherwise everything scores 0 and the
    // existing (most-recent-first) order holds.
    if (q) {
      withScore.sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
    }

    return withScore.map((x) => x.t);
  }, [transactions, methods, startDate, endDate, search]);

  const totalUnits = filtered.reduce(
    (s, t) => s + t.items.reduce((s2, i) => s2 + i.qty, 0),
    0
  );
  const totalAmount = filtered.reduce((s, t) => s + t.total, 0);
  const activeFilterCount =
    (search ? 1 : 0) + methods.length + (startDate ? 1 : 0) + (endDate ? 1 : 0);

  return (
    <div>
      <PageHeader
        title="Transaction Log"
        sub={
          <>
            Every logged sale
            <span className="text-white/25">·</span>
            <span className="tabular">{filtered.length} shown</span>
          </>
        }
      />

      <MetricsBar cols={2} className="mb-4">
        <Metric label="Units" icon="bag" value={totalUnits} />
        <Metric label="Amount" icon="dollar" value={`$${totalAmount.toFixed(0)}`} />
      </MetricsBar>

      <div className="flex flex-col gap-3 mb-4">
        <div className="flex gap-2 flex-wrap">
          <SearchBar value={search} onChange={setSearch} placeholder="Search item or SKU..." />
          <div className="flex gap-2 w-full sm:w-auto">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`${inputCls} flex-1 min-w-0 sm:w-[150px] [color-scheme:dark]`}
              aria-label="Start date"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`${inputCls} flex-1 min-w-0 sm:w-[150px] [color-scheme:dark]`}
              aria-label="End date"
            />
          </div>
        </div>
        <div className="flex justify-between items-center gap-3">
          <div className="min-w-0 flex-1">
            <FilterChips options={METHODS} selected={methods} onToggle={toggleMethod} />
          </div>
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" icon="x" onClick={clearAll} className="shrink-0 text-[#ff6b6b]">
              Clear all ({activeFilterCount})
            </Button>
          )}
        </div>
      </div>

      <div className="panel overflow-hidden" style={{ padding: 0 }}>
        {filtered.length === 0 ? (
          <EmptyState icon="receipt" title="Nothing Here" sub="No transactions match these filters." />
        ) : (
          <>
            <div className="hidden md:grid grid-cols-[10rem_1fr_7rem_6rem_6rem] gap-4 px-5 py-3 text-xs font-medium text-white/40 border-b border-white/[0.06]">
              <span>Date</span>
              <span>Items sold</span>
              <span>Channel</span>
              <span className="text-right">Amount</span>
              <span />
            </div>
            {filtered.map((t) => (
              <TransactionRow key={t.id} t={t} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
