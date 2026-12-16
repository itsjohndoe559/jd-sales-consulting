'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import SearchBar from './SearchBar';
import FilterChips from './FilterChips';
import InventoryTable from './InventoryTable';
import { matchScore } from '@/lib/search';
import { Button, EmptyState, Input, Panel } from './admin/ui';
import type { Product } from '@/lib/types';

type Row = Product & { onHand: number };

const STOCK_STATUSES = ['In Stock', 'Low Stock'];

export default function InventorySearchFilter({ rows, categories }: { rows: Row[]; categories: string[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [stockStatuses, setStockStatuses] = useState<string[]>(() =>
    (searchParams.get('stock') ?? '').split(',').filter(Boolean)
  );
  const [minPrice, setMinPrice] = useState(() => searchParams.get('min') ?? '');
  const [maxPrice, setMaxPrice] = useState(() => searchParams.get('max') ?? '');

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (stockStatuses.length) params.set('stock', stockStatuses.join(','));
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    const qs = params.toString();
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
  }, [search, stockStatuses, minPrice, maxPrice, pathname]);

  function toggleStock(s: string) {
    setStockStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  function clearAll() {
    setSearch('');
    setStockStatuses([]);
    setMinPrice('');
    setMaxPrice('');
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;

    const withScore = rows
      .map((r) => ({ row: r, score: q ? matchScore(q, r.sku, r.name) : 0 }))
      .filter(({ row: r, score }) => {
        if (q && score === null) return false;
        if (stockStatuses.length > 0) {
          const isLow = r.onHand <= 10;
          if (stockStatuses.includes('Low Stock') && !stockStatuses.includes('In Stock') && !isLow) {
            return false;
          }
          if (stockStatuses.includes('In Stock') && !stockStatuses.includes('Low Stock') && isLow) {
            return false;
          }
        }
        if (min !== null && r.price < min) return false;
        if (max !== null && r.price > max) return false;
        return true;
      });

    // SKU matches first (lower score = better), but only when a search is
    // active - without a query everything scores 0 and original order holds.
    if (q) {
      withScore.sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
    }

    return withScore.map((x) => x.row);
  }, [rows, search, stockStatuses, minPrice, maxPrice]);

  const activeFilterCount =
    (search ? 1 : 0) + stockStatuses.length + (minPrice ? 1 : 0) + (maxPrice ? 1 : 0);

  return (
    <div>
      <div className="flex flex-col gap-3 mb-4">
        <div className="flex gap-2 flex-wrap">
          <SearchBar value={search} onChange={setSearch} placeholder="Search SKU or name..." />
          <div className="flex gap-2">
            <Input
              type="number"
              inputMode="decimal"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="Min $"
              aria-label="Min price"
              className="!w-24 tabular"
            />
            <Input
              type="number"
              inputMode="decimal"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max $"
              aria-label="Max price"
              className="!w-24 tabular"
            />
          </div>
        </div>
        <div className="flex justify-between items-center gap-3">
          <div className="min-w-0">
            <FilterChips options={STOCK_STATUSES} selected={stockStatuses} onToggle={toggleStock} />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-white/40 tabular whitespace-nowrap">
              {filtered.length} of {rows.length}
            </span>
            {activeFilterCount > 0 && (
              <Button variant="ghost" size="xs" icon="x" onClick={clearAll}>
                Clear all ({activeFilterCount})
              </Button>
            )}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Panel pad={false}>
          <EmptyState icon="search" title="No SKUs match these filters." sub="Try a different search or clear the filters." />
        </Panel>
      ) : (
        <InventoryTable rows={filtered} categories={categories} />
      )}
    </div>
  );
}
