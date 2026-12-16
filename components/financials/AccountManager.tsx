'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  type AccountType,
  type LedgerAccountRow,
  type LedgerEntry,
} from '@/lib/financials';

import { Button, Field, IconButton, Input, Notice, Panel, PanelHeader, Select, StatPill, type Tone } from '@/components/admin/ui';

const TYPE_TONE: Record<AccountType, Tone> = {
  checking: 'blue',
  savings: 'green',
  credit: 'purple',
  debit: 'amber',
};

/** Round color swatch that opens the native color picker. */
function ColorSwatch({ value, onChange, title }: { value: string; onChange: (v: string) => void; title: string }) {
  return (
    <label
      title={title}
      className="relative w-10 h-10 shrink-0 rounded-xl border border-white/[0.08] bg-black/25 flex items-center justify-center cursor-pointer hover:border-white/25 transition-colors"
    >
      <span className="w-5 h-5 rounded-full ring-2 ring-white/10" style={{ background: value }} />
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={title}
        className="absolute inset-0 opacity-0 cursor-pointer"
      />
    </label>
  );
}

/**
 * Add accounts/cards, or rename / recolor / change type / archive them.
 * Accounts are never deleted - archiving hides them from the Add form but
 * keeps their ledger rows and history.
 */
export default function AccountManager({
  accounts,
  entries,
}: {
  accounts: LedgerAccountRow[];
  entries: LedgerEntry[];
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('credit');
  const [color, setColor] = useState('#B39DDB');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ name: '', type: 'checking' as AccountType, color: '#8A93A0' });
  const usingDefaults = accounts.some((a) => a.id.startsWith('default-'));

  async function call(url: string, method: string, body: unknown) {
    setBusy(true);
    setError('');
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(json.error ?? 'Something went wrong');
      return false;
    }
    router.refresh();
    return true;
  }

  async function add() {
    if (await call('/api/financials/accounts', 'POST', { name, type, color })) setName('');
  }

  async function saveEdit() {
    if (editId && (await call(`/api/financials/accounts/${editId}`, 'PATCH', edit))) setEditId(null);
  }

  return (
    <Panel>
      <PanelHeader title="Accounts & Cards" icon="layers" sub={`${accounts.length} accounts`} className="!mb-3" />

      {usingDefaults && (
        <Notice tone="red" icon="alert" className="mb-3">
          Run supabase/financials-accounts.sql in Supabase to add or edit accounts.
        </Notice>
      )}

      <div className="-mx-5 border-t border-white/[0.06]">
        {accounts.map((a) => {
          const count = entries.filter((e) => e.account === a.name).length;
          return editId === a.id ? (
            <div key={a.id} className="px-5 py-3 border-b border-white/[0.05] bg-white/[0.03] flex flex-wrap gap-2 items-end">
              <ColorSwatch value={edit.color} onChange={(c) => setEdit({ ...edit, color: c })} title="Chip color" />
              <Field label="Name" className="flex-1 min-w-[180px]">
                <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              </Field>
              <Field label="Type" className="w-full sm:w-44">
                <Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as AccountType })}>
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t} value={t}>{ACCOUNT_TYPE_LABELS[t]}</option>
                  ))}
                </Select>
              </Field>
              <div className="flex gap-2 w-full sm:w-auto">
                <Button className="flex-1 sm:flex-none" onClick={() => setEditId(null)}>Cancel</Button>
                <Button className="flex-1 sm:flex-none" variant="success" icon="check" disabled={busy} onClick={saveEdit}>Save</Button>
              </div>
            </div>
          ) : (
            <div
              key={a.id}
              className={`px-5 py-2.5 min-h-[52px] border-b border-white/[0.05] flex items-center gap-3 text-sm hover:bg-white/[0.025] transition-colors ${
                a.active ? '' : 'opacity-50'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: a.color }} />
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium truncate">{a.name}</span>
                <StatPill tone={TYPE_TONE[a.type]} dot={false}>{ACCOUNT_TYPE_LABELS[a.type]}</StatPill>
              </div>
              <span className="text-xs text-white/45 tabular whitespace-nowrap text-right">{count} rows</span>
              {!usingDefaults && (
                <span className="flex items-center gap-0.5 shrink-0">
                  <IconButton
                    icon="edit"
                    label="Edit"
                    size={36}
                    onClick={() => {
                      setEditId(a.id);
                      setEdit({ name: a.name, type: a.type, color: a.color });
                    }}
                  />
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => call(`/api/financials/accounts/${a.id}`, 'PATCH', { active: !a.active })}
                    className="h-9"
                  >
                    {a.active ? 'Archive' : 'Restore'}
                  </Button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {!usingDefaults && (
        <div className="flex flex-wrap gap-2 items-end pt-4">
          <ColorSwatch value={color} onChange={setColor} title="Chip color" />
          <Field label="New account" className="flex-1 min-w-[180px]">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New account or card name" />
          </Field>
          <Field label="Type" className="w-full sm:w-44">
            <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
              {ACCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>{ACCOUNT_TYPE_LABELS[t]}</option>
              ))}
            </Select>
          </Field>
          <Button variant="primary" icon="plus" disabled={busy || !name.trim()} onClick={add} className="w-full sm:w-auto">
            Add account
          </Button>
        </div>
      )}

      <div className="text-xs text-white/45 mt-4">
        Credit cards: enter charges as negative and payments as positive, so a negative balance is what&apos;s owed.
      </div>
      {error && (
        <Notice tone="red" icon="alert" className="mt-3">
          {error}
        </Notice>
      )}
    </Panel>
  );
}
