'use client';

import { useMemo, useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { money, businessWeekday, channelFor3 } from '@/lib/format';
import PnlChart from './PnlChart';
import {
  Panel,
  PanelHeader,
  Segmented,
  EmptyState,
  Select,
  MeterBar,
  Icon,
  LegendDot,
  TableWrap,
  tableCls,
  thCls,
  tdCls,
  trCls,
  chartTip,
} from '@/components/admin/ui';
import type { Product, Transaction } from '@/lib/types';

const TABS = ['By Product', 'By Day of Week', 'By Sales Channel'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = {
  'By Product': 'Product',
  'By Day of Week': 'Day of week',
  'By Sales Channel': 'Sales channel',
};

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const CHANNEL_COLORS = { Cash: '#C8202F', Digital: '#1FAE74', Other: '#8A93A0' } as const;

type ProductRow = {
  sku: string;
  name: string;
  units: number;
  revenue: number;
  cogs: number | null;
  profit: number | null;
  margin: number | null; // percent
};

type SortKey = 'name' | 'units' | 'revenue' | 'cogs' | 'profit' | 'margin';

function computeByProduct(transactions: Transaction[], products: Product[]): ProductRow[] {
  const costBySku = new Map(products.map((p) => [p.sku, p.cost]));
  // Seed every known product first (units/revenue 0), then accumulate
  // sales on top - otherwise a SKU that sold out earlier and had zero
  // sales in the selected period, or one that's never sold at all,
  // silently disappears from this table instead of showing $0.
  const bySku = new Map<string, { name: string; units: number; revenue: number }>();
  for (const p of products) {
    bySku.set(p.sku, { name: p.name, units: 0, revenue: 0 });
  }

  for (const t of transactions) {
    if (t.voided) continue;
    for (const item of t.items) {
      const existing = bySku.get(item.sku) ?? { name: item.name, units: 0, revenue: 0 };
      existing.units += item.qty;
      existing.revenue += item.price * item.qty;
      bySku.set(item.sku, existing);
    }
  }

  return Array.from(bySku.entries()).map(([sku, v]) => {
    const cost = costBySku.get(sku);
    const known = cost !== null && cost !== undefined;
    const cogs = known ? (cost as number) * v.units : null;
    const profit = known ? v.revenue - (cogs as number) : null;
    const margin = known && v.revenue > 0 ? ((profit as number) / v.revenue) * 100 : null;
    return { sku, name: v.name, units: v.units, revenue: v.revenue, cogs, profit, margin };
  });
}

export default function MarginAnalysis({
  transactions,
  products,
}: {
  transactions: Transaction[];
  products: Product[];
}) {
  const [tab, setTab] = useState<Tab>('By Product');
  const [sortKey, setSortKey] = useState<SortKey>('revenue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const productRows = useMemo(
    () => computeByProduct(transactions, products),
    [transactions, products]
  );

  const sortedRows = useMemo(() => {
    const rows = [...productRows];
    rows.sort((a, b) => {
      const av = a[sortKey] ?? -Infinity;
      const bv = b[sortKey] ?? -Infinity;
      if (typeof av === 'string' || typeof bv === 'string') {
        return sortDir === 'asc'
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      }
      return sortDir === 'asc' ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return rows;
  }, [productRows, sortKey, sortDir]);

  const top3MarginSkus = useMemo(() => {
    return new Set(
      [...productRows]
        .filter((r) => r.margin !== null)
        .sort((a, b) => (b.margin as number) - (a.margin as number))
        .slice(0, 3)
        .map((r) => r.sku)
    );
  }, [productRows]);

  const totals = useMemo(() => {
    const units = productRows.reduce((s, r) => s + r.units, 0);
    const revenue = productRows.reduce((s, r) => s + r.revenue, 0);
    const incomplete = productRows.some((r) => r.cogs === null);
    const cogs = incomplete ? null : productRows.reduce((s, r) => s + (r.cogs ?? 0), 0);
    const profit = incomplete ? null : revenue - (cogs ?? 0);
    return { units, revenue, cogs, profit };
  }, [productRows]);

  function sortBy(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const byWeekday = useMemo(() => {
    const buckets = new Map<string, { revenue: number; cogs: number; incomplete: boolean }>();
    for (const day of WEEKDAYS) buckets.set(day, { revenue: 0, cogs: 0, incomplete: false });
    const costBySku = new Map(products.map((p) => [p.sku, p.cost]));

    for (const t of transactions) {
      if (t.voided) continue;
      const day = businessWeekday(t.created_at);
      const bucket = buckets.get(day)!;
      bucket.revenue += t.total;
      for (const item of t.items) {
        const cost = costBySku.get(item.sku);
        if (cost === null || cost === undefined) bucket.incomplete = true;
        else bucket.cogs += cost * item.qty;
      }
    }

    return WEEKDAYS.map((day) => {
      const b = buckets.get(day)!;
      return {
        label: day.slice(0, 3),
        revenue: b.revenue,
        profit: b.incomplete ? null : b.revenue - b.cogs,
      };
    });
  }, [transactions, products]);

  const bestDay = useMemo(() => {
    const withProfit = byWeekday.filter((d) => d.profit !== null);
    if (withProfit.length === 0) return null;
    return withProfit.reduce((best, d) => ((d.profit ?? 0) > (best.profit ?? 0) ? d : best));
  }, [byWeekday]);

  const byChannel = useMemo(() => {
    const channels = {
      Cash: { units: 0, revenue: 0, cogs: 0, incomplete: false, count: 0 },
      Digital: { units: 0, revenue: 0, cogs: 0, incomplete: false, count: 0 },
      Other: { units: 0, revenue: 0, cogs: 0, incomplete: false, count: 0 },
    };
    const costBySku = new Map(products.map((p) => [p.sku, p.cost]));

    for (const t of transactions) {
      if (t.voided) continue;
      const ch = channelFor3(t.payment_method);
      const bucket = channels[ch];
      bucket.revenue += t.total;
      bucket.count += 1;
      for (const item of t.items) {
        bucket.units += item.qty;
        const cost = costBySku.get(item.sku);
        if (cost === null || cost === undefined) bucket.incomplete = true;
        else bucket.cogs += cost * item.qty;
      }
    }

    return channels;
  }, [transactions, products]);

  const pieData = [
    { name: 'Cash', value: byChannel.Cash.revenue },
    { name: 'Digital', value: byChannel.Digital.revenue },
    { name: 'Other', value: byChannel.Other.revenue },
  ].filter((d) => d.value > 0);

  const columns: { key: SortKey; label: string; align?: 'right' }[] = [
    { key: 'name', label: 'Product' },
    { key: 'units', label: 'Units', align: 'right' },
    { key: 'revenue', label: 'Revenue', align: 'right' },
    { key: 'cogs', label: 'COGS', align: 'right' },
    { key: 'profit', label: 'Profit', align: 'right' },
    { key: 'margin', label: 'Margin %', align: 'right' },
  ];

  const arrow = (key: SortKey) => (sortKey === key ? (sortDir === 'asc' ? '↑' : '↓') : '');
  const totalMargin =
    totals.profit === null || totals.revenue === 0
      ? '—'
      : `${Math.round((totals.profit / totals.revenue) * 100)}%`;

  return (
    <Panel pad={false}>
      <div className="p-5 pb-4">
        <PanelHeader title="Analysis" icon="receipt" className="mb-3" />
        <Segmented
          options={TABS.map((t) => ({ key: t, label: TAB_LABEL[t] }))}
          value={tab}
          onChange={(t) => setTab(t)}
        />
      </div>

      {tab === 'By Product' && (
        <div className="border-t border-white/[0.06]">
          {sortedRows.length === 0 ? (
            <EmptyState icon="inbox" title="No sales in this period." />
          ) : (
            <>
              {/* Phone: sort picker + stacked rows */}
              <div className="md:hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/[0.06]">
                  <span className="text-xs text-white/45 shrink-0">Sort by</span>
                  <Select
                    small
                    value={sortKey}
                    onChange={(e) => {
                      setSortKey(e.target.value as SortKey);
                      setSortDir('desc');
                    }}
                    className="flex-1 min-w-0 h-9"
                  >
                    {columns.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                  <button
                    type="button"
                    onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                    aria-label="Flip sort direction"
                    className="h-9 min-w-[44px] px-3 rounded-lg border border-white/[0.08] bg-white/[0.03] text-sm text-white/80 hover:bg-white/[0.07]"
                  >
                    {sortDir === 'asc' ? '↑' : '↓'}
                  </button>
                </div>
                {sortedRows.map((r) => {
                  const top = top3MarginSkus.has(r.sku);
                  return (
                    <div
                      key={r.sku}
                      className={`px-4 py-3 border-b border-white/[0.05] ${top ? 'bg-jdgreen/[0.08]' : ''}`}
                    >
                      <div className="grid grid-cols-[1fr_auto] gap-3 items-start">
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{r.name}</div>
                          <div className="text-xs text-white/40 truncate">
                            {r.sku} · {r.units} units
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold tabular">{money(r.revenue)}</div>
                          <div className="text-xs text-white/40">revenue</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 mt-2.5 text-xs">
                        <div>
                          <div className="text-white/40">COGS</div>
                          <div className="tabular text-white/80">{r.cogs === null ? '—' : money(r.cogs)}</div>
                        </div>
                        <div>
                          <div className="text-white/40">Profit</div>
                          <div className="tabular text-white/80">{r.profit === null ? '—' : money(r.profit)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-white/40">Margin</div>
                          <div className={`tabular font-semibold ${top ? 'text-[#3ddc97]' : 'text-white/90'}`}>
                            {r.margin === null ? '—' : `${r.margin.toFixed(0)}%`}
                          </div>
                        </div>
                      </div>
                      {r.margin !== null && (
                        <div className="mt-2">
                          <MeterBar pct={r.margin / 100} color={top ? 'bg-jdgreen' : 'bg-white/30'} />
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="px-4 py-3.5 bg-white/[0.02]">
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <div>
                      <div className="text-sm font-semibold">Total</div>
                      <div className="text-xs text-white/40 tabular">{totals.units} units</div>
                    </div>
                    <div className="text-sm font-semibold tabular text-right">{money(totals.revenue)}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2.5 text-xs">
                    <div>
                      <div className="text-white/40">COGS</div>
                      <div className="tabular font-semibold">{totals.cogs === null ? '—' : money(totals.cogs)}</div>
                    </div>
                    <div>
                      <div className="text-white/40">Profit</div>
                      <div className="tabular font-semibold">{totals.profit === null ? '—' : money(totals.profit)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-white/40">Margin</div>
                      <div className="tabular font-semibold">{totalMargin}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Desktop: sortable table */}
              <TableWrap className="hidden md:block">
                <table className={`${tableCls} min-w-[640px]`}>
                  <thead>
                    <tr>
                      {columns.map((c) => (
                        <th key={c.key} className={`${thCls} ${c.align === 'right' ? 'text-right' : ''}`}>
                          <button
                            type="button"
                            onClick={() => sortBy(c.key)}
                            className={`select-none hover:text-white/80 transition-colors ${
                              sortKey === c.key ? 'text-white/80' : ''
                            }`}
                          >
                            {c.label} {arrow(c.key)}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map((r) => {
                      const top = top3MarginSkus.has(r.sku);
                      return (
                        <tr key={r.sku} className={`${trCls} ${top ? 'bg-jdgreen/[0.08] hover:bg-jdgreen/[0.12]' : ''}`}>
                          <td className={tdCls}>
                            <span className="font-medium">{r.name}</span>{' '}
                            <span className="text-white/40 text-xs">({r.sku})</span>
                          </td>
                          <td className={`${tdCls} text-right tabular text-white/80`}>{r.units}</td>
                          <td className={`${tdCls} text-right tabular font-medium`}>{money(r.revenue)}</td>
                          <td className={`${tdCls} text-right tabular text-white/80`}>
                            {r.cogs === null ? '—' : money(r.cogs)}
                          </td>
                          <td className={`${tdCls} text-right tabular text-white/80`}>
                            {r.profit === null ? '—' : money(r.profit)}
                          </td>
                          <td className={`${tdCls} text-right`}>
                            <div className="flex items-center justify-end gap-2.5">
                              {r.margin !== null && (
                                <div className="w-14 hidden lg:block">
                                  <MeterBar pct={r.margin / 100} color={top ? 'bg-jdgreen' : 'bg-white/30'} />
                                </div>
                              )}
                              <span className={`tabular font-semibold inline-block w-10 text-right ${top ? 'text-[#3ddc97]' : ''}`}>
                                {r.margin === null ? '—' : `${r.margin.toFixed(0)}%`}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-white/[0.1] bg-white/[0.02] font-semibold">
                      <td className={tdCls}>Total</td>
                      <td className={`${tdCls} text-right tabular`}>{totals.units}</td>
                      <td className={`${tdCls} text-right tabular`}>{money(totals.revenue)}</td>
                      <td className={`${tdCls} text-right tabular`}>
                        {totals.cogs === null ? '—' : money(totals.cogs)}
                      </td>
                      <td className={`${tdCls} text-right tabular`}>
                        {totals.profit === null ? '—' : money(totals.profit)}
                      </td>
                      <td className={`${tdCls} text-right tabular`}>{totalMargin}</td>
                    </tr>
                  </tfoot>
                </table>
              </TableWrap>
              <div className="px-5 py-3 border-t border-white/[0.06] flex items-center gap-1.5 text-xs text-white/45">
                <span className="w-2 h-2 rounded-full bg-jdgreen" /> Top 3 by margin highlighted
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'By Day of Week' && (
        <div className="px-5 pb-5">
          <PnlChart data={byWeekday} />
          <div className="mt-4 pt-4 border-t border-white/[0.06] text-sm">
            {bestDay ? (
              <span className="inline-flex items-center gap-2 text-white/60">
                <Icon name="trophy" size={15} className="text-[#3ddc97]" />
                Most profitable day: <span className="font-semibold text-white">{bestDay.label}</span>
              </span>
            ) : (
              <span className="text-white/45">
                Not enough cost data yet to identify the most profitable day.
              </span>
            )}
          </div>
        </div>
      )}

      {tab === 'By Sales Channel' && (
        <div className="border-t border-white/[0.06]">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.06]">
            {(['Cash', 'Digital', 'Other'] as const).map((ch) => {
              const c = byChannel[ch];
              const profit = c.incomplete ? null : c.revenue - c.cogs;
              const margin = profit !== null && c.revenue > 0 ? (profit / c.revenue) * 100 : null;
              return (
                <div key={ch} className="p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-2 h-2 rounded-full" style={{ background: CHANNEL_COLORS[ch] }} />
                    <span className="text-sm font-semibold">{ch}</span>
                  </div>
                  {c.count === 0 ? (
                    <div className="text-sm text-white/40">No sales yet.</div>
                  ) : (
                    <div className="flex flex-col text-sm">
                      <div className="flex justify-between py-1.5">
                        <span className="text-white/45">Units Sold</span>
                        <span className="tabular">{c.units}</span>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <span className="text-white/45">Revenue</span>
                        <span className="tabular">{money(c.revenue)}</span>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <span className="text-white/45">COGS</span>
                        <span className="tabular">{c.incomplete ? '—' : money(c.cogs)}</span>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <span className="text-white/45">Profit</span>
                        <span className="tabular">{profit === null ? '—' : money(profit)}</span>
                      </div>
                      <div className="flex justify-between pt-2.5 mt-1 border-t border-white/[0.06] font-semibold">
                        <span>Margin</span>
                        <span className="tabular">{margin === null ? '—' : `${margin.toFixed(0)}%`}</span>
                      </div>
                      {margin !== null && (
                        <div className="mt-2">
                          <MeterBar pct={margin / 100} color="bg-jdgreen" />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-5 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="text-sm font-semibold">Revenue Split</div>
              {pieData.length > 0 && (
                <div className="flex items-center gap-4">
                  {pieData.map((d) => (
                    <LegendDot
                      key={d.name}
                      color={CHANNEL_COLORS[d.name as keyof typeof CHANNEL_COLORS]}
                      label={d.name}
                    />
                  ))}
                </div>
              )}
            </div>
            {pieData.length === 0 ? (
              <div className="text-sm text-white/40">No sales yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    outerRadius={80}
                    innerRadius={48}
                    paddingAngle={2}
                    stroke="none"
                    label
                  >
                    {pieData.map((d) => (
                      <Cell key={d.name} fill={CHANNEL_COLORS[d.name as keyof typeof CHANNEL_COLORS]} />
                    ))}
                  </Pie>
                  <Tooltip {...chartTip} cursor={false} formatter={(v: number) => money(v)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
