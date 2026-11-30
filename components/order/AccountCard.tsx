'use client';

import { useState } from 'react';
import Link from 'next/link';
import { money, BUSINESS_TIMEZONE } from '@/lib/format';
import { STATUS_LABELS, prettyContact, type ContactType, type OrderStatus } from '@/lib/orders';
import type { AccountOrder, AccountView } from '@/lib/customers';
import { ContactBadge, ContactInput, Sheet } from './OrderUI';

const STATUS_CHIP: Record<OrderStatus, string> = {
  new: 'bg-white/10 text-white',
  accepted: 'bg-white/10 text-white',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
  delivered: 'bg-jdgreen/20 text-jdgreen',
  cancelled: 'bg-white/5 text-slate',
};

/** "marcus lee" -> "Marcus Lee" (display only; the account keeps what they typed). */
function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: BUSINESS_TIMEZONE });
}

/** First letter of the name, black on the logo green (not editable). */
export function InitialAvatar({ name, size = 48 }: { name: string; size?: number }) {
  const letter = name.trim().charAt(0).toUpperCase();
  return (
    <span
      className="inline-flex items-center justify-center rounded-full shrink-0 bg-jdgreen text-black font-extrabold select-none"
      style={{ width: size, height: size, fontSize: size * 0.46 }}
      aria-hidden="true"
    >
      {letter || (
        <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="currentColor">
          <circle cx="12" cy="8" r="4.2" />
          <path d="M3.5 21c.8-4.4 4.2-7 8.5-7s7.7 2.6 8.5 7z" />
        </svg>
      )}
    </span>
  );
}

/**
 * One order line, used on the card and in Past Orders:
 *   Status                 Date
 *   Item Tag(s)           Price
 */
function OrderRow({ o, className = '' }: { o: AccountOrder; className?: string }) {
  return (
    <Link href={`/order/${o.token}?a=1`} className={`block hover:bg-white/5 transition-colors ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CHIP[o.status]}`}>{STATUS_LABELS[o.status]}</span>
        <span className="text-xs text-slate tabular">{shortDate(o.createdAt)}</span>
      </div>
      <div className="flex items-baseline justify-between gap-3 mt-1.5">
        <span className="text-sm min-w-0 truncate">{o.items.join(', ')}</span>
        <span className="font-semibold tabular shrink-0">{money(o.total)}</span>
      </div>
    </Link>
  );
}

/** Small red LOG IN pill for the header (logged out only). */
export function LogInButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="bg-jdred text-white rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-widest active:scale-95 transition-transform"
    >
      LOG IN
    </button>
  );
}

/** Profile card at the top of the menu (logged in only). */
export default function AccountCard({ account }: { account: AccountView }) {
  const [pastOpen, setPastOpen] = useState(false);
  const o = account.recentOrder;

  return (
    <>
      <section className="card mb-5 overflow-hidden">
        <div className="p-4 flex items-center gap-2.5 min-[380px]:gap-3">
          <span className="min-[380px]:hidden">
            <InitialAvatar name={account.name} size={40} />
          </span>
          <span className="hidden min-[380px]:inline-flex">
            <InitialAvatar name={account.name} size={48} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-base min-[380px]:text-lg leading-tight truncate">
              {titleCase(account.name) || 'Welcome Back'}
            </div>
            <div className="flex items-center gap-1.5 text-sm text-slate mt-0.5 min-w-0">
              <ContactBadge type={account.contactType} size={16} />
              <span className="truncate">{prettyContact(account.contactType, account.contact)}</span>
            </div>
          </div>
          <button
            onClick={() => setPastOpen(true)}
            className="shrink-0 text-right leading-tight rounded-lg px-2 py-1 -mr-2 hover:bg-white/5 transition-colors"
            aria-label={`${account.orderCount} Orders. See Past Orders`}
          >
            <div className="text-xl min-[380px]:text-2xl font-extrabold tabular">{account.orderCount}</div>
            <div className="text-[10px] min-[380px]:text-[11px] font-extrabold tracking-widest">ORDERS</div>
            <div className="text-[8px] min-[380px]:text-[9px] italic tracking-wide min-[380px]:tracking-wider text-jdgreen mt-0.5 whitespace-nowrap">
              SEE PAST ORDERS
            </div>
          </button>
        </div>
        {o && <OrderRow o={o} className="px-4 py-3 border-t border-line" />}
      </section>

      <Sheet
        open={pastOpen}
        onClose={() => setPastOpen(false)}
        title={
          <div className="font-bold text-lg">
            Past Orders <span className="text-slate font-normal">({account.orderCount})</span>
          </div>
        }
      >
        {account.orders.length === 0 ? (
          <div className="py-10 text-center text-slate">No Orders Yet</div>
        ) : (
          <div className="flex flex-col divide-y divide-line -mx-4">
            {account.orders.map((po) => (
              <OrderRow key={po.token} o={po} className="px-4 py-3" />
            ))}
          </div>
        )}
      </Sheet>
    </>
  );
}

export function LoginSheet({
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
      title={<div className="font-extrabold text-lg tracking-widest">LOG IN</div>}
      footer={
        <button
          onClick={() => submit()}
          disabled={busy || !value.trim()}
          className="w-full bg-jdred text-white rounded-full py-3 font-extrabold tracking-widest disabled:opacity-40"
        >
          {busy ? 'LOGGING IN...' : 'LOG IN'}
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
