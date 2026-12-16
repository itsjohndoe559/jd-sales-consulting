'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  businessDayRange,
  businessDateStr,
  money,
  dateTime,
  longDate,
} from '@/lib/format';
import { elementToPdfBlob } from '@/lib/pdf';
import {
  Button,
  Chip,
  EmptyState,
  Icon,
  Input,
  PageHeader,
  Panel,
  SearchInput,
  SectionTitle,
  StatPill,
} from './admin/ui';
import CreateInvoice from './CreateInvoice';
import Receipt from './Receipt';
import type { Invoice } from '@/lib/types';

const STATUSES = ['Paid', 'Unpaid'];

export default function InvoicesClient({ invoices }: { invoices: Invoice[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [day, setDay] = useState<string | null>(() => searchParams.get('day'));
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [statuses, setStatuses] = useState<string[]>(() =>
    (searchParams.get('status') ?? '').split(',').filter(Boolean)
  );
  const [startDate, setStartDate] = useState(() => searchParams.get('start') ?? '');
  const [endDate, setEndDate] = useState(() => searchParams.get('end') ?? '');

  const [zipping, setZipping] = useState(false);
  const [zipInvoice, setZipInvoice] = useState<Invoice | null>(null);
  const zipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (day) params.set('day', day);
    if (search) params.set('search', search);
    if (statuses.length) params.set('status', statuses.join(','));
    if (startDate) params.set('start', startDate);
    if (endDate) params.set('end', endDate);
    const qs = params.toString();
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
  }, [day, search, statuses, startDate, endDate, pathname]);

  function toggleStatus(s: string) {
    setStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  function clearAll() {
    setSearch('');
    setStatuses([]);
    setStartDate('');
    setEndDate('');
  }

  const activeFilterCount =
    (search ? 1 : 0) + statuses.length + (startDate ? 1 : 0) + (endDate ? 1 : 0);

  // Grouped-by-day folders, shown when no filters are active.
  const dayGroups = useMemo(() => {
    const groups = new Map<string, { count: number; total: number }>();
    for (const inv of invoices) {
      const d = businessDateStr(inv.created_at);
      const g = groups.get(d) ?? { count: 0, total: 0 };
      g.count += 1;
      g.total += inv.total;
      groups.set(d, g);
    }
    return Array.from(groups.entries())
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [invoices]);

  // Flat filtered list, shown when search/status/date filters are active.
  const filtered = useMemo(() => {
    const startBoundary = startDate ? businessDayRange(startDate).start : null;
    const endBoundary = endDate ? businessDayRange(endDate).end : null;
    const q = search.trim().toLowerCase();

    return invoices.filter((inv) => {
      const isPaid = !!inv.paid_at;
      if (statuses.length > 0) {
        if (statuses.includes('Paid') && !statuses.includes('Unpaid') && !isPaid) return false;
        if (statuses.includes('Unpaid') && !statuses.includes('Paid') && isPaid) return false;
      }
      const created = new Date(inv.created_at);
      if (startBoundary && created < startBoundary) return false;
      if (endBoundary && created > endBoundary) return false;
      if (q) {
        const matches =
          inv.invoice_number.toLowerCase().includes(q) ||
          (inv.customer_name ?? '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [invoices, statuses, startDate, endDate, search]);

  // Invoices for the currently selected day folder.
  const dayInvoices = useMemo(() => {
    if (!day) return [];
    return invoices
      .filter((inv) => businessDateStr(inv.created_at) === day)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [invoices, day]);

  async function downloadZip() {
    if (dayInvoices.length === 0 || !day) return;
    setZipping(true);
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();

    for (const inv of dayInvoices) {
      setZipInvoice(inv);
      // Let the hidden Receipt re-render with this invoice's data before capturing.
      await new Promise((r) => setTimeout(r, 80));
      if (zipRef.current) {
        const blob = await elementToPdfBlob(zipRef.current);
        zip.file(`${inv.invoice_number}.pdf`, blob);
      }
    }

    setZipInvoice(null);
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoices-${day}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    setZipping(false);
  }

  function statusBadge(inv: Invoice) {
    return inv.paid_at ? <StatPill tone="green">Paid</StatPill> : <StatPill tone="red">Unpaid</StatPill>;
  }

  const ROW_GRID = 'md:grid-cols-[7rem_minmax(0,1fr)_9rem_5.5rem_6.5rem_1rem]';

  function rowsHeader() {
    return (
      <div className={`hidden md:grid ${ROW_GRID} gap-4 px-5 py-3 text-[11px] font-medium text-white/40 border-b border-white/[0.06]`}>
        <span>Invoice</span>
        <span>Customer</span>
        <span>Date</span>
        <span>Status</span>
        <span className="text-right">Total</span>
        <span />
      </div>
    );
  }

  function invoiceRow(inv: Invoice) {
    return (
      <Link
        key={inv.id}
        href={`/invoices/${inv.id}`}
        className={`grid grid-cols-[minmax(0,1fr)_auto] ${ROW_GRID} gap-x-4 gap-y-1 items-center px-4 md:px-5 py-3.5 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors text-sm`}
      >
        <span className="font-semibold tabular truncate">#{inv.invoice_number}</span>
        <span className="md:hidden text-right font-semibold tabular">{money(inv.total)}</span>
        <span className="text-white/60 truncate">{inv.customer_name ?? '—'}</span>
        <span className="md:hidden text-right">{statusBadge(inv)}</span>
        <span className="col-span-2 md:col-span-1 text-xs text-white/45">{dateTime(inv.created_at)}</span>
        <span className="hidden md:block">{statusBadge(inv)}</span>
        <span className="hidden md:block text-right font-semibold tabular">{money(inv.total)}</span>
        <Icon name="chevronRight" size={16} className="hidden md:block text-white/25" />
      </Link>
    );
  }

  return (
    <div>
      <PageHeader
        title="Invoices"
        sub="Create, send, and track invoices for buyers and consignors"
        right={<CreateInvoice />}
      />

      {/* Search + filters */}
      <Panel className="mb-6" pad={false}>
        <div className="p-4 flex flex-col gap-3">
          <div className="flex flex-col md:flex-row gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search invoice # or customer..."
              className="flex-1"
            />
            <div className="grid grid-cols-2 gap-2 md:flex">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="[color-scheme:dark] md:w-40 min-w-0"
                aria-label="Start date"
              />
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="[color-scheme:dark] md:w-40 min-w-0"
                aria-label="End date"
              />
            </div>
          </div>
          <div className="flex justify-between items-center gap-3 flex-wrap">
            <div className="flex gap-2 flex-wrap">
              {STATUSES.map((s) => (
                <Chip
                  key={s}
                  active={statuses.includes(s)}
                  onClick={() => toggleStatus(s)}
                  dot={s === 'Paid' ? '#22c55e' : '#C8202F'}
                >
                  {s}
                </Chip>
              ))}
            </div>
            {activeFilterCount > 0 && (
              <Button variant="ghost" size="xs" icon="x" onClick={clearAll}>
                Clear all ({activeFilterCount})
              </Button>
            )}
          </div>
        </div>
      </Panel>

      {activeFilterCount > 0 ? (
        <>
          <SectionTitle title="Results" count={filtered.length} />
          <Panel pad={false} className="overflow-hidden">
            {filtered.length === 0 ? (
              <EmptyState icon="search" title="No invoices match these filters." />
            ) : (
              <>
                {rowsHeader()}
                {filtered.map(invoiceRow)}
              </>
            )}
          </Panel>
        </>
      ) : dayGroups.length === 0 ? (
        <Panel>
          <EmptyState icon="receipt" title="No invoices yet." />
        </Panel>
      ) : (
        <>
          <SectionTitle title="By day" count={dayGroups.length} />
          <Panel pad={false} className="overflow-hidden">
            {dayGroups.map((g) => {
              const open = day === g.date;
              return (
                <div key={g.date} className="border-b border-white/[0.06] last:border-b-0">
                  <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 md:px-5 py-3 ${open ? 'bg-white/[0.02]' : ''}`}>
                    <button
                      onClick={() => setDay(open ? null : g.date)}
                      aria-expanded={open}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left min-h-[40px] group"
                    >
                      <Icon
                        name="chevronRight"
                        size={16}
                        className={`text-white/40 group-hover:text-white transition-transform ${open ? 'rotate-90' : ''}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-sm truncate">{longDate(g.date)}</span>
                        <span className="block text-xs text-white/45">
                          {g.count} invoice{g.count === 1 ? '' : 's'}
                        </span>
                      </span>
                      <span className="tabular font-semibold text-sm tracking-tight">{money(g.total)}</span>
                    </button>
                    {open && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="download"
                        onClick={downloadZip}
                        disabled={zipping || dayInvoices.length === 0}
                        className="w-full md:w-auto"
                      >
                        {zipping
                          ? `Zipping ${dayInvoices.length} invoices...`
                          : `Download ZIP (${dayInvoices.length})`}
                      </Button>
                    )}
                  </div>
                  {open && (
                    <div className="border-t border-white/[0.06]">
                      {dayInvoices.length === 0 ? (
                        <div className="text-sm text-white/45 py-6 text-center">No invoices on this day.</div>
                      ) : (
                        <>
                          {rowsHeader()}
                          {dayInvoices.map(invoiceRow)}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Panel>
        </>
      )}

      {/* Off-screen render target used to build each invoice's PDF for the ZIP */}
      {zipInvoice && (
        <div className="fixed -left-[9999px] top-0" ref={zipRef}>
          <Receipt
            invoiceNumber={zipInvoice.invoice_number}
            createdAt={zipInvoice.created_at}
            items={zipInvoice.items}
            subtotal={zipInvoice.subtotal}
            shipping={zipInvoice.shipping}
            total={zipInvoice.total}
            paymentMethod={zipInvoice.payment_method}
            customerName={zipInvoice.customer_name}
            customerContact={zipInvoice.customer_contact}
            paid={!!zipInvoice.paid_at}
          />
        </div>
      )}
    </div>
  );
}
