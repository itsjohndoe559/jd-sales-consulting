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

const inputCls = 'bg-paper border border-line rounded px-2 py-1.5 text-sm';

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
    <div className="card p-4 space-y-4">
      <div className="text-sm font-semibold">Accounts &amp; Cards</div>

      {usingDefaults && (
        <div className="text-sm text-jdred">
          Run supabase/financials-accounts.sql in Supabase to add or edit accounts.
        </div>
      )}

      <div className="divide-y divide-line">
        {accounts.map((a) => {
          const count = entries.filter((e) => e.account === a.name).length;
          return editId === a.id ? (
            <div key={a.id} className="py-2 flex flex-wrap gap-2 items-center">
              <input
                type="color"
                value={edit.color}
                onChange={(e) => setEdit({ ...edit, color: e.target.value })}
                className="w-9 h-8 bg-transparent"
              />
              <input
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                className={`${inputCls} flex-1 min-w-[180px]`}
              />
              <select
                value={edit.type}
                onChange={(e) => setEdit({ ...edit, type: e.target.value as AccountType })}
                className={inputCls}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>{ACCOUNT_TYPE_LABELS[t]}</option>
                ))}
              </select>
              <button disabled={busy} onClick={saveEdit} className="text-jdgreen text-xs">Save</button>
              <button onClick={() => setEditId(null)} className="text-slate text-xs">Cancel</button>
            </div>
          ) : (
            <div key={a.id} className={`py-2 flex items-center gap-3 text-sm ${a.active ? '' : 'opacity-50'}`}>
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: a.color }} />
              <span className="flex-1">{a.name}</span>
              <span className="text-[10px] uppercase tracking-wide text-slate">{ACCOUNT_TYPE_LABELS[a.type]}</span>
              <span className="text-xs text-slate w-16 text-right">{count} rows</span>
              {!usingDefaults && (
                <span className="text-xs text-slate">
                  <button
                    onClick={() => {
                      setEditId(a.id);
                      setEdit({ name: a.name, type: a.type, color: a.color });
                    }}
                    className="px-2 hover:text-white"
                  >
                    Edit
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => call(`/api/financials/accounts/${a.id}`, 'PATCH', { active: !a.active })}
                    className="px-1 hover:text-white"
                  >
                    {a.active ? 'Archive' : 'Restore'}
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {!usingDefaults && (
        <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-line">
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-9 h-8 bg-transparent"
            title="Chip color"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New account or card name"
            className={`${inputCls} flex-1 min-w-[200px]`}
          />
          <select value={type} onChange={(e) => setType(e.target.value as AccountType)} className={inputCls}>
            {ACCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>{ACCOUNT_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <button
            disabled={busy || !name.trim()}
            onClick={add}
            className="bg-jdred text-white rounded px-4 py-1.5 text-sm disabled:opacity-40"
          >
            Add account
          </button>
        </div>
      )}

      <div className="text-xs text-slate">
        Credit cards: enter charges as negative and payments as positive, so a negative balance is what&apos;s owed.
      </div>
      {error && <div className="text-jdred text-sm">{error}</div>}
    </div>
  );
}
