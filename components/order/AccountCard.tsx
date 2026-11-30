'use client';

import { useState } from 'react';
import Link from 'next/link';
import { money, BUSINESS_TIMEZONE } from '@/lib/format';
import { STATUS_LABELS, prettyContact, type ContactType, type OrderStatus } from '@/lib/orders';
import type { AccountView } from '@/lib/customers';
import { Avatar, ContactBadge, ContactInput, Sheet } from './OrderUI';

const STATUS_CHIP: Record<OrderStatus, string> = {
  new: 'bg-white/10 text-white',
  accepted: 'bg-white/10 text-white',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
  delivered: 'bg-jdgreen/20 text-jdgreen',
  cancelled: 'bg-white/5 text-slate',
};

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: BUSINESS_TIMEZONE });
}

/**
 * Profile card at the top of the menu. Logged out: avatar + Log In.
 * Logged in: avatar, name, contact, and their most recent order.
 * `account` undefined = still loading.
 */
export default function AccountCard({
  account,
  onLoggedIn,
}: {
  account: AccountView | null | undefined;
  onLoggedIn: (a: AccountView) => void;
}) {
  const [loginOpen, setLoginOpen] = useState(false);

  if (account === undefined) {
    return (
      <div className="card p-4 mb-5 flex items-center gap-3 animate-pulse">
        <span className="w-12 h-12 rounded-full bg-paper" />
        <span className="h-4 w-32 rounded bg-paper" />
      </div>
    );
  }

  if (!account) {
    return (
      <>
        <button
          onClick={() => setLoginOpen(true)}
          className="card w-full p-4 mb-5 flex items-center gap-3 text-left hover:border-slate transition-colors"
        >
          <Avatar size={48} />
          <span className="flex-1 font-semibold text-lg">Log In</span>
          <span className="text-slate" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </span>
        </button>
        <LoginSheet
          open={loginOpen}
          onClose={() => setLoginOpen(false)}
          onLoggedIn={(a) => {
            setLoginOpen(false);
            onLoggedIn(a);
          }}
        />
      </>
    );
  }

  const o = account.recentOrder;
  return (
    <section className="card mb-5 overflow-hidden">
      <div className="p-4 flex items-center gap-3">
        <Avatar size={48} />
        <div className="min-w-0">
          <div className="font-bold text-lg leading-tight truncate">{account.name || 'Welcome Back'}</div>
          <div className="flex items-center gap-1.5 text-sm text-slate mt-0.5 min-w-0">
            <ContactBadge type={account.contactType} size={16} />
            <span className="truncate">{prettyContact(account.contactType, account.contact)}</span>
          </div>
        </div>
      </div>
      {o && (
        <Link
          href={`/order/${o.token}?a=1`}
          className="flex items-start justify-between gap-3 px-4 py-3 border-t border-line hover:bg-white/5 transition-colors"
        >
          <div className="min-w-0">
            <div className="font-semibold">Order #{o.orderNumber}</div>
            <div className="text-sm text-slate truncate mt-0.5">{o.items.join(', ')}</div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-semibold tabular">{money(o.total)}</div>
            <span className={`inline-block mt-1 text-[11px] px-2 py-0.5 rounded-full ${STATUS_CHIP[o.status]}`}>
              {STATUS_LABELS[o.status]}
            </span>
            <div className="text-[11px] text-slate mt-0.5">{shortDate(o.createdAt)}</div>
          </div>
        </Link>
      )}
    </section>
  );
}

function LoginSheet({
  open,
  onClose,
  onLoggedIn,
}: {
  open: boolean;
  onClose: () => void;
  onLoggedIn: (a: AccountView) => void;
}) {
  const [type, setType] = useState<ContactType>('phone');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ notFound?: boolean; text: string } | null>(null);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/order/account/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactType: type, contact: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.account) {
        setValue('');
        onLoggedIn(data.account);
      } else {
        setError({ notFound: !!data.notFound, text: data.error ?? 'Something Went Wrong. Try Again.' });
      }
    } catch {
      setError({ text: 'Connection Problem. Try Again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={<div className="font-bold text-lg">Log In</div>}
      footer={
        <button
          onClick={() => submit()}
          disabled={busy || !value.trim()}
          className="w-full bg-jdred text-white rounded-full py-3 font-semibold disabled:opacity-40"
        >
          {busy ? 'LOGGING IN...' : 'Log In'}
        </button>
      }
    >
      <form onSubmit={submit} className="pt-1 pb-2">
        <ContactInput
          type={type}
          value={value}
          onType={(t) => {
            setType(t);
            setError(null);
          }}
          onValue={(v) => {
            setValue(v);
            setError(null);
          }}
          autoFocus
        />
        {error &&
          (error.notFound ? (
            <div className="mt-4 text-center">
              <div className="text-jdred font-extrabold tracking-widest">NO ACCOUNT FOUND</div>
              <div className="text-slate text-sm mt-1">Place An Order To Make One!</div>
            </div>
          ) : (
            <div className="mt-3 text-sm text-jdred text-center">{error.text}</div>
          ))}
      </form>
    </Sheet>
  );
}
