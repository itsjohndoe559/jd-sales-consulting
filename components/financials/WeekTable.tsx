'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/format';
import { mdy, type DayRow, type WeekSummary } from '@/lib/financials';
import { Icon, PageHeader, Panel, PanelHeader, TableWrap, inputSmCls, tableCls, tdCls, thCls } from '@/components/admin/ui';

// Solid color matching the .panel surface, for the sticky first column.
const STICKY_BG = 'bg-[#16181b]';

type Row = {
  label: string;
  key: keyof DayRow;
  kind: 'money' | 'count';
  strong?: boolean;
};

// Same rows, same order as the sheet's weekly tabs.
const ROWS: Row[] = [
  { label: 'Revenue', key: 'revenue', kind: 'money', strong: true },
  { label: 'Actual Sales', key: 'actualSales', kind: 'money' },
  { label: 'Cash Sales', key: 'cash', kind: 'money' },
  { label: 'Digital Sales', key: 'digital', kind: 'money' },
  { label: 'Other Sales', key: 'other', kind: 'money' },
  { label: 'Cost of Goods', key: 'cogs', kind: 'money' },
  { label: 'Net Profit', key: 'netProfit', kind: 'money', strong: true },
  { label: 'Taxes', key: 'taxes', kind: 'money' },
  { label: 'Bank', key: 'bank', kind: 'money' },
  { label: 'Voided', key: 'voided', kind: 'money' },
  { label: 'Total', key: 'total', kind: 'money', strong: true },
  { label: 'Transactions', key: 'transactions', kind: 'count' },
  { label: 'Voided', key: 'voidedCount', kind: 'count' },
  { label: 'Units on Hand', key: 'unitsOnHand', kind: 'count' },
];

function VoidedInput({ day, value }: { day: string; value: number }) {
  const router = useRouter();
  const [v, setV] = useState(String(value));
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');

  async function save() {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) {
      setV(String(value));
      return;
    }
    if (n === value) return;
    setState('saving');
    const res = await fetch('/api/financials/manual', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day, voided_count: n }),
    });
    setState(res.ok ? 'idle' : 'error');
    if (res.ok) router.refresh();
  }

  return (
    <input
      value={v}
      inputMode="numeric"
      aria-label={`Voided count ${mdy(day)}`}
      onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className={`${inputSmCls} w-16 h-9 text-right tabular ${state === 'error' ? '!border-jdred' : ''} ${
        state === 'saving' ? 'opacity-50' : ''
      }`}
    />
  );
}

export default function WeekTable({ summary }: { summary: WeekSummary }) {
  const { week, days, totals, deposit } = summary;
  const fmt = (r: Row, v: number) => (r.kind === 'money' ? money(v) : v.toLocaleString('en-US'));

  const depositRows: [string, number][] = [
    ['Revenue', deposit.revenue],
    ['Actual Rev', deposit.actualRev],
    ['Digital Sales', deposit.digitalSales],
    ['Other Sales', deposit.otherSales],
    ['Digital Total', deposit.digitalTotal],
    ['Taxes Deposit', deposit.taxesDeposit],
    ['Cash Deposit', deposit.cashDeposit],
    ['Voided', deposit.voided],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={week.label}
        sub={
          <>
            <Icon name="calendar" size={14} className="text-white/40" />
            Week
          </>
        }
      />

      <Panel pad={false} className="overflow-hidden">
        <TableWrap>
          <table className={`${tableCls} tabular whitespace-nowrap`}>
            <thead>
              <tr>
                <th className={`${thCls} sticky left-0 z-10 ${STICKY_BG} border-r border-r-white/[0.06]`}></th>
                {days.map((d) => (
                  <th key={d.date} className={`${thCls} !text-right`}>{mdy(d.date)}</th>
                ))}
                <th className={`${thCls} !text-right !text-white/70 border-l border-l-white/[0.06] bg-white/[0.02]`}>Week</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label + r.key} className="border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors group">
                  <td
                    className={`${tdCls} sticky left-0 z-10 ${STICKY_BG} group-hover:bg-[#1a1c1f] border-r border-r-white/[0.06] ${
                      r.strong ? 'font-semibold text-white' : 'text-white/60'
                    }`}
                  >
                    {r.label}
                  </td>
                  {days.map((d) => (
                    <td
                      key={d.date}
                      className={`${tdCls} ${r.key === 'voidedCount' ? '!py-1.5' : ''} text-right ${r.strong ? 'font-semibold' : 'text-white/80'}`}
                    >
                      {r.key === 'voidedCount' ? (
                        <VoidedInput key={`${d.date}-${d.voidedCount}`} day={d.date} value={d.voidedCount} />
                      ) : (
                        fmt(r, d[r.key] as number)
                      )}
                    </td>
                  ))}
                  <td className={`${tdCls} text-right font-semibold border-l border-l-white/[0.06] bg-white/[0.02]`}>
                    {fmt(r, totals[r.key] as number)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>

      <div className="grid md:grid-cols-3 gap-4">
        <Panel className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-0.5 bg-jdred" />
          <div className="flex items-center gap-1.5 text-xs text-white/45">
            <span className="w-1.5 h-1.5 rounded-full bg-jdred" />
            Void Value
          </div>
          <div className="text-[30px] font-semibold tabular tracking-tight leading-none mt-2">{money(summary.voidValue)}</div>
        </Panel>

        <Panel pad={false} className="md:col-span-2 overflow-hidden">
          <PanelHeader title="Weekly Summary" icon="receipt" className="px-5 pt-5 !mb-3" />
          <div className="tabular">
            {depositRows.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 px-5 py-2.5 border-t border-white/[0.05] text-sm hover:bg-white/[0.025] transition-colors"
              >
                <span className="text-white/60">{label}</span>
                <span className="font-semibold">{money(value)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
