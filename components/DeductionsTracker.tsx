'use client';

import { useEffect, useState } from 'react';
import { money, todayInBusinessTz } from '@/lib/format';
import KpiTile from './KpiTile';
import {
  Button,
  Chip,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Input,
  MetricsBar,
  Modal,
  Notice,
  PageHeader,
  Panel,
  PanelHeader,
  Segmented,
  StatPill,
  type Tone,
} from './admin/ui';
import type { Deduction, DeductionCategory, DeductionType } from '@/lib/types';

const CATEGORIES: DeductionCategory[] = [
  'Subscriptions',
  'Services',
  'Equipment',
  'Gas',
  'Other',
];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function categoryTone(c: string): Tone {
  if (c === 'Gas') return 'red';
  if (c === 'Equipment') return 'green';
  return 'gray';
}

type GetResponse = {
  month: string;
  deductions: { recurring: Deduction[]; oneTime: Deduction[]; cogs: number };
  totals: { recurring: number; oneTime: number; cogs: number; total: number };
};

function AddDeductionModal({
  year,
  month,
  onAdded,
}: {
  year: number;
  month: number;
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<DeductionCategory>('Subscriptions');
  const [type, setType] = useState<DeductionType>('one-time');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [startDate, setStartDate] = useState(
    `${year}-${String(month).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function reset() {
    setName('');
    setAmount('');
    setCategory('Subscriptions');
    setType('one-time');
    setDayOfMonth('1');
    setStartDate(`${year}-${String(month).padStart(2, '0')}-01`);
    setEndDate('');
    setError('');
  }

  async function submit() {
    setError('');
    const amt = Number(amount);
    if (!name.trim()) return setError('Name is required.');
    if (!amt || amt <= 0) return setError('Amount must be greater than 0.');
    if (type === 'recurring' && (!dayOfMonth || Number(dayOfMonth) < 1 || Number(dayOfMonth) > 31)) {
      return setError('Day of month must be between 1 and 31.');
    }

    setSaving(true);
    const res = await fetch('/api/deductions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        amount: amt,
        category,
        type,
        dayOfMonth: type === 'recurring' ? Number(dayOfMonth) : undefined,
        startDate,
        endDate: type === 'recurring' && endDate ? endDate : null,
      }),
    });
    setSaving(false);

    if (res.ok) {
      reset();
      setOpen(false);
      onAdded();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Could not add that deduction.');
    }
  }

  function close() {
    reset();
    setOpen(false);
  }

  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>
        Add Deduction
      </Button>

      {open && (
        <Modal
          onClose={close}
          title="Add Deduction"
          sub={`${MONTH_NAMES[month - 1]} ${year}`}
          icon="receipt"
          size="md"
          footer={
            <>
              <Button variant="secondary" onClick={close} className="flex-1">
                Cancel
              </Button>
              <Button variant="primary" onClick={submit} disabled={saving} className="flex-1">
                {saving ? 'Adding...' : 'Add Deduction'}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Business Phone" />
            </Field>

            <Field label="Amount">
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-white/35 pointer-events-none">$</span>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="pl-7 tabular"
                />
              </div>
            </Field>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/50">Category</span>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                    {c}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/50">Type</span>
              <div>
                <Segmented<DeductionType>
                  options={[
                    { key: 'one-time', label: 'One-Time' },
                    { key: 'recurring', label: 'Recurring' },
                  ]}
                  value={type}
                  onChange={setType}
                />
              </div>
            </div>

            {type === 'recurring' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Day of month">
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={dayOfMonth}
                      onChange={(e) => setDayOfMonth(e.target.value)}
                    />
                  </Field>
                  <Field label="Start date">
                    <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </Field>
                </div>
                <Field label="End date (optional)">
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </Field>
              </>
            ) : (
              <Field label="Date">
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
            )}

            {error && (
              <Notice tone="red" icon="alert">
                {error}
              </Notice>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

export default function DeductionsTracker() {
  const today = todayInBusinessTz();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7))); // 1-indexed
  const [data, setData] = useState<GetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/deductions?year=${year}&month=${month}`);
    if (res.ok) setData(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  function prevMonth() {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  async function remove(id: string) {
    setDeletingId(id);
    const res = await fetch(`/api/deductions/${id}`, { method: 'DELETE' });
    setDeletingId(null);
    if (res.ok) load();
    else alert('Could not delete that deduction. Try again.');
  }

  const all = data
    ? [...data.deductions.recurring, ...data.deductions.oneTime]
    : [];

  return (
    <div>
      <PageHeader
        title="Deductions"
        sub="Recurring charges, one-time deductions, and COGS by month"
        right={<AddDeductionModal year={year} month={month} onAdded={load} />}
      />

      <div className="mb-4 inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] p-1">
        <IconButton icon="chevronLeft" label="Previous month" onClick={prevMonth} size={36} />
        <div className="min-w-[150px] px-2 text-center text-sm font-semibold tabular">
          {MONTH_NAMES[month - 1]} {year}
        </div>
        <IconButton icon="chevronRight" label="Next month" onClick={nextMonth} size={36} />
      </div>

      {loading || !data ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="panel overflow-hidden">
            <div className="grid grid-cols-2 lg:grid-cols-4 -ml-px -mt-px">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="p-4 md:p-5 border-l border-t border-white/[0.06]">
                  <div className="h-3 w-20 rounded bg-white/[0.06] animate-pulse" />
                  <div className="h-6 w-24 rounded bg-white/[0.08] animate-pulse mt-2.5" />
                </div>
              ))}
            </div>
          </div>
          <div className="panel px-5 py-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-3.5 border-b border-white/[0.05] last:border-0">
                <div className="flex flex-col gap-2">
                  <div className="h-3.5 w-36 rounded bg-white/[0.07] animate-pulse" />
                  <div className="h-3 w-24 rounded bg-white/[0.05] animate-pulse" />
                </div>
                <div className="h-4 w-16 rounded bg-white/[0.07] animate-pulse" />
              </div>
            ))}
            <span className="sr-only">Loading...</span>
          </div>
        </div>
      ) : (
        <>
          <MetricsBar cols={4} className="mb-4">
            <KpiTile label="Recurring Charges" value={money(data.totals.recurring)} />
            <KpiTile label="One-Time Deductions" value={money(data.totals.oneTime)} />
            <KpiTile label="Cost of Goods" value={money(data.totals.cogs)} />
            <KpiTile label="Total Deductions" value={money(data.totals.total)} accent="red" />
          </MetricsBar>

          <Panel pad={false}>
            <div className="px-5 pt-5">
              <PanelHeader
                title="This month"
                icon="receipt"
                sub={`${all.length} ${all.length === 1 ? 'deduction' : 'deductions'} · ${MONTH_NAMES[month - 1]} ${year}`}
                className="mb-2"
              />
            </div>
            {all.length === 0 ? (
              <EmptyState icon="receipt" title="No deductions logged for this month." />
            ) : (
              <div className="pb-1">
                {all.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 border-t border-white/[0.05] hover:bg-white/[0.025] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="hidden sm:flex w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.06] items-center justify-center text-white/60 shrink-0">
                        <Icon name={d.type === 'recurring' ? 'repeat' : 'receipt'} size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{d.name}</div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <StatPill tone={categoryTone(d.category)} dot={false}>
                            {d.category}
                          </StatPill>
                          {d.type === 'recurring' ? (
                            <StatPill tone="blue">Recurring (Day {d.day_of_month})</StatPill>
                          ) : (
                            <span className="text-xs text-white/45">One-Time · {d.start_date}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-semibold tabular mr-1">{money(d.amount)}</span>
                      <IconButton
                        icon="trash"
                        label="Delete"
                        tone="danger"
                        size={36}
                        onClick={() => remove(d.id)}
                        disabled={deletingId === d.id}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
