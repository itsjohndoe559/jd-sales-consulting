'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money, todayInBusinessTz } from '@/lib/format';
import {
  colorMap,
  mdy,
  withBalances,
  type LedgerAccount,
  type LedgerAccountRow,
  type LedgerEntry,
} from '@/lib/financials';
import AccountManager from './AccountManager';
import {
  Button,
  Chip,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Input,
  Menu,
  MenuItem,
  Modal,
  Notice,
  PageHeader,
  Panel,
  PanelHeader,
  SearchInput,
  Select,
  Textarea,
  tableCls,
  tdCls,
  thCls,
  trCls,
} from '@/components/admin/ui';

function AccountChip({ account, color }: { account: LedgerAccount; color: string }) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0 text-sm">
      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
      <span className="truncate text-white/80">{account}</span>
    </span>
  );
}

/** '10/25/26' or '10/25/2026' or '2026-10-25' -> '2026-10-25' */
function toIsoDate(s: string) {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return '';
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

export default function LedgerClient({
  entries,
  accounts,
  loadError,
}: {
  entries: LedgerEntry[];
  accounts: LedgerAccountRow[];
  loadError: string;
}) {
  const router = useRouter();
  const rows = useMemo(() => withBalances(entries), [entries]);
  const colors = useMemo(() => colorMap(accounts), [accounts]);
  const activeNames = accounts.filter((a) => a.active).map((a) => a.name);
  const allNames = accounts.map((a) => a.name);
  // Filter chips: active accounts plus archived ones that still have rows.
  const chipNames = accounts
    .filter((a) => a.active || entries.some((e) => e.account === a.name))
    .map((a) => a.name);
  const colorOf = (name: string) => colors[name] ?? '#8A93A0';

  // Add form
  const [account, setAccount] = useState<LedgerAccount>(activeNames[0] ?? '');
  const [showAccounts, setShowAccounts] = useState(false);
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayInBusinessTz());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // View controls
  const [filter, setFilter] = useState<LedgerAccount | 'All'>('All');
  const [search, setSearch] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);

  // Inline edit
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ account: '', reference: '', amount: '', entry_date: '' });

  // Import
  const [showImport, setShowImport] = useState(false);
  const [pasted, setPasted] = useState('');

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError('');
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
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
    const ok = await call('/api/financials/ledger', 'POST', {
      account,
      reference,
      amount,
      entry_date: date,
    });
    if (ok) {
      setReference('');
      setAmount('');
    }
  }

  async function saveEdit() {
    if (!editId) return;
    if (await call(`/api/financials/ledger/${editId}`, 'PATCH', edit)) setEditId(null);
  }

  const parsedImport = useMemo(() => {
    return pasted
      .split('\n')
      .map((l) => l.split('\t'))
      .filter((c) => c.length >= 4 && allNames.includes(c[0].trim()))
      .map((c) => ({
        account: c[0].trim(),
        reference: c[1].trim(),
        amount: c[2].trim(),
        entry_date: toIsoDate(c[3]),
      }));
  }, [pasted, allNames.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runImport() {
    if (await call('/api/financials/ledger', 'POST', { rows: parsedImport })) {
      setPasted('');
      setShowImport(false);
    }
  }

  const visible = rows
    .filter((r) => filter === 'All' || r.account === filter)
    .filter((r) => !search || r.reference.toLowerCase().includes(search.toLowerCase()));
  const ordered = newestFirst ? [...visible].reverse() : visible;

  const moveUp = (id: string) => call(`/api/financials/ledger/${id}`, 'PATCH', { move: newestFirst ? 'down' : 'up' });
  const moveDown = (id: string) => call(`/api/financials/ledger/${id}`, 'PATCH', { move: newestFirst ? 'up' : 'down' });
  const startEdit = (r: (typeof rows)[number]) => {
    setEditId(r.id);
    setEdit({ account: r.account, reference: r.reference, amount: String(r.amount), entry_date: r.entry_date });
  };
  const remove = (r: (typeof rows)[number]) => {
    if (confirm(`Delete "${r.reference}" (${money(r.amount)}) from ${r.account}?`))
      call(`/api/financials/ledger/${r.id}`, 'DELETE');
  };
  const flagged = (ref: string) => ref.trim().startsWith('?');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ledger"
        sub={<span className="tabular">{entries.length} entries</span>}
        right={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={showAccounts ? 'x' : 'layers'} onClick={() => setShowAccounts((s) => !s)}>
              {showAccounts ? 'Close accounts' : 'Manage accounts'}
            </Button>
            <Button size="sm" icon={showImport ? 'x' : 'upload'} onClick={() => setShowImport((s) => !s)}>
              {showImport ? 'Close import' : 'Import from sheet'}
            </Button>
          </div>
        }
      />

      {loadError && (
        <Notice tone="red" icon="alert">
          Couldn&apos;t load the ledger ({loadError}). If this is the first time, run{' '}
          <code className="font-mono text-white/90">supabase/financials.sql</code> in the Supabase SQL Editor.
        </Notice>
      )}

      {showAccounts && <AccountManager accounts={accounts} entries={entries} />}

      {showImport && (
        <Panel>
          <PanelHeader
            title="Import from sheet"
            icon="upload"
            sub={<>In the sheet&apos;s Ledger tab, select the rows (account through date), copy, and paste here.</>}
          />
          <Textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={6}
            className="font-mono text-xs"
            placeholder={'Tucoemas Checking\tinitial deposit\t$1.00\t09/04/26'}
          />
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <Button variant="success" icon="check" disabled={busy || parsedImport.length === 0} onClick={runImport}>
              Import {parsedImport.length} rows
            </Button>
            <span className="text-xs text-white/45">Rows are added after anything already on the same date.</span>
          </div>
        </Panel>
      )}

      {/* Add entry */}
      <Panel>
        <div className="grid grid-cols-2 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_10rem_10rem_auto] gap-3 items-end">
          <Field
            className="col-span-2 md:col-span-1"
            label={
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ background: colorOf(account) }} />
                Account
              </span>
            }
          >
            <Select value={account} onChange={(e) => setAccount(e.target.value as LedgerAccount)}>
              {activeNames.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </Select>
          </Field>
          <Field label="Reference" className="col-span-2 md:col-span-1">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Reference (e.g. cash sales wk 8)" />
          </Field>
          <Field label="Amount">
            <Input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (-50.00 for out)"
              inputMode="decimal"
              className="tabular"
            />
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Button variant="primary" icon="plus" disabled={busy} onClick={add} className="col-span-2 md:col-span-1">
            Add
          </Button>
        </div>
        {error && !editId && (
          <Notice tone="red" icon="alert" className="mt-3">
            {error}
          </Notice>
        )}
      </Panel>

      {/* Controls */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap md:flex-1">
          {['All', ...chipNames].map((a) => (
            <Chip key={a} active={filter === a} onClick={() => setFilter(a)} dot={a === 'All' ? undefined : colorOf(a)}>
              {a}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2 items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search reference" className="flex-1 md:w-60" />
          <Button size="md" icon={newestFirst ? 'chevronDown' : 'chevronUp'} onClick={() => setNewestFirst((s) => !s)}>
            {newestFirst ? 'Newest first' : 'Oldest first'}
          </Button>
        </div>
      </div>

      {/* Entries (no overflow-hidden: the phone row menu must not be clipped) */}
      <Panel pad={false}>
        {ordered.length === 0 ? (
          <EmptyState icon="inbox" title="No entries." />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-hidden rounded-2xl">
              <table className={`${tableCls} tabular`}>
                <thead>
                  <tr>
                    <th className={thCls}>Account</th>
                    <th className={thCls}>Reference</th>
                    <th className={`${thCls} !text-right`}>Amount</th>
                    <th className={`${thCls} !text-right`}>Date</th>
                    <th className={`${thCls} !text-right`}>Balance</th>
                    <th className={thCls}></th>
                  </tr>
                </thead>
                <tbody>
                  {ordered.map((r) => (
                    <tr key={r.id} className={`${trCls} group ${editId === r.id ? 'bg-white/[0.04]' : ''}`}>
                      <td className={`${tdCls} whitespace-nowrap`}>
                        <AccountChip account={r.account} color={colorOf(r.account)} />
                      </td>
                      <td className={`${tdCls} ${flagged(r.reference) ? 'text-[#ff6b6b] font-medium' : 'text-white/90'}`}>{r.reference}</td>
                      <td className={`${tdCls} text-right whitespace-nowrap font-medium ${r.amount < 0 ? 'text-[#ff6b6b]' : 'text-[#3ddc97]'}`}>
                        {money(r.amount)}
                      </td>
                      <td className={`${tdCls} text-right whitespace-nowrap text-white/60`}>{mdy(r.entry_date)}</td>
                      <td className={`${tdCls} text-right whitespace-nowrap font-semibold`}>{money(r.balance)}</td>
                      <td className={`${tdCls} text-right whitespace-nowrap !py-1.5`}>
                        <span className="inline-flex gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                          <IconButton icon="chevronUp" label="Move up within the day" disabled={busy} onClick={() => moveUp(r.id)} />
                          <IconButton icon="chevronDown" label="Move down within the day" disabled={busy} onClick={() => moveDown(r.id)} />
                          <IconButton icon="edit" label="Edit" onClick={() => startEdit(r)} />
                          <IconButton icon="trash" label="Delete" tone="danger" disabled={busy} onClick={() => remove(r)} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone: stacked rows */}
            <div className="md:hidden tabular">
              {ordered.map((r) => (
                <div key={r.id} className="flex items-start gap-3 px-4 py-3 border-b border-white/[0.05] last:border-b-0">
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-medium break-words ${flagged(r.reference) ? 'text-[#ff6b6b]' : ''}`}>{r.reference}</div>
                    <div className="flex items-center gap-2 mt-1 text-xs text-white/45 min-w-0">
                      <span className="shrink-0">{mdy(r.entry_date)}</span>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(r.account) }} />
                      <span className="truncate">{r.account}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-sm font-semibold ${r.amount < 0 ? 'text-[#ff6b6b]' : 'text-[#3ddc97]'}`}>{money(r.amount)}</div>
                    <div className="text-xs text-white/45 mt-1">Bal {money(r.balance)}</div>
                  </div>
                  <Menu
                    trigger={(open, toggle) => (
                      <IconButton icon="more" label="Entry actions" size={36} onClick={toggle} className={`-mr-2 -mt-1 ${open ? 'bg-white/[0.07] text-white' : ''}`} />
                    )}
                  >
                    {(close) => (
                      <>
                        <MenuItem icon="chevronUp" disabled={busy} onClick={() => { close(); moveUp(r.id); }}>
                          Move up within the day
                        </MenuItem>
                        <MenuItem icon="chevronDown" disabled={busy} onClick={() => { close(); moveDown(r.id); }}>
                          Move down within the day
                        </MenuItem>
                        <MenuItem icon="edit" onClick={() => { close(); startEdit(r); }}>
                          Edit
                        </MenuItem>
                        <MenuItem icon="trash" danger disabled={busy} onClick={() => { close(); remove(r); }}>
                          Delete
                        </MenuItem>
                      </>
                    )}
                  </Menu>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>

      {editId && (
        <Modal
          onClose={() => setEditId(null)}
          title="Edit entry"
          icon="edit"
          size="md"
          footer={
            <>
              <Button full onClick={() => setEditId(null)}>Cancel</Button>
              <Button full variant="success" icon="check" disabled={busy} onClick={saveEdit}>Save</Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Field
              className="col-span-2"
              label={
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ background: colorOf(edit.account) }} />
                  Account
                </span>
              }
            >
              <Select value={edit.account} onChange={(e) => setEdit({ ...edit, account: e.target.value })}>
                {allNames.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reference" className="col-span-2">
              <Input value={edit.reference} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} />
            </Field>
            <Field label="Amount">
              <Input value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} className="text-right tabular" />
            </Field>
            <Field label="Date">
              <Input type="date" value={edit.entry_date} onChange={(e) => setEdit({ ...edit, entry_date: e.target.value })} />
            </Field>
          </div>
          {error && (
            <Notice tone="red" icon="alert" className="mt-3">
              {error}
            </Notice>
          )}
        </Modal>
      )}
    </div>
  );
}
