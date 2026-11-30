'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { money, BUSINESS_TIMEZONE } from '@/lib/format';
import { STATUS_LABELS, prettyContact, type ContactType, type OrderStatus } from '@/lib/orders';
import type { AccountOrder, AccountOrderLine, AccountView } from '@/lib/customers';
import { ContactBadge, ContactInput, Sheet } from './OrderUI';

/** Color-coded statuses for the profile + Past Orders (the confirmation page stays all green). */
const STATUS_CHIP: Record<OrderStatus, string> = {
  new: 'bg-[#F2A93B]/15 text-[#F2A93B]',
  accepted: 'bg-sky-500/15 text-sky-400',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
  delivered: 'bg-white/10 text-white',
  cancelled: 'bg-jdred/15 text-jdred',
};

/** "marcus lee" -> "Marcus Lee" (display only; the account keeps what they typed). */
function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
}

/** "Nov 29 | 7:47 PM" (Pacific). */
function dateTimeShort(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: BUSINESS_TIMEZONE });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: BUSINESS_TIMEZONE });
  return `${date} | ${time.replace(' ', '')}`;
}

/** Center-crops + shrinks a photo to a 400px square JPEG before upload. */
async function squareAvatar(file: File, size = 400): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could Not Read That Photo.'));
      i.src = url;
    });
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(size, side);
    canvas
      .getContext('2d')!
      .drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could Not Process Photo.'))), 'image/jpeg', 0.85)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Profile picture if set, else first letter of the name, black on the logo green. */
export function InitialAvatar({ name, size = 48, src }: { name: string; size?: number; src?: string | null }) {
  const letter = name.trim().charAt(0).toUpperCase();
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className="rounded-full shrink-0 object-cover bg-paper" style={{ width: size, height: size }} />
    );
  }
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
 * One order, used on the card and in Past Orders:
 *   Status                    Nov 29 | 7:47 PM
 *   2x Burberry Tee                     $45.00
 *      Black
 *                                [ORDER AGAIN]
 */
function OrderRow({
  o,
  onOrderAgain,
  className = '',
}: {
  o: AccountOrder;
  /** Past Orders only - the current order on the card has no Order Again. */
  onOrderAgain?: (lines: AccountOrderLine[]) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <Link href={`/order/${o.token}?a=1`} className="block group">
        <div className="flex items-center justify-between gap-3">
          <span className={`text-[10px] font-bold tracking-widest px-2 py-0.5 rounded-full ${STATUS_CHIP[o.status]}`}>
            {STATUS_LABELS[o.status].toUpperCase()}
          </span>
          <span className="text-xs text-slate tabular">{dateTimeShort(o.createdAt)}</span>
        </div>
        <div className="flex items-start justify-between gap-3 mt-2">
          <div className="min-w-0 flex flex-col gap-1">
            {o.lines.map((l, i) => (
              <div key={`${l.sku}::${l.flavor}::${i}`} className="min-w-0 text-sm leading-snug">
                <span className="text-slate tabular">{l.qty}x</span> <span className="font-semibold">{l.tag}</span>
                {l.flavor && <div className="text-xs text-slate pl-6 truncate">{l.flavor}</div>}
              </div>
            ))}
          </div>
          <span className="font-semibold tabular shrink-0 group-hover:text-white">{money(o.total)}</span>
        </div>
      </Link>
      {onOrderAgain && (
      <div className="flex justify-end mt-2.5">
        <button
          onClick={() => onOrderAgain(o.lines)}
          className="rounded-full border border-line px-3 py-1 text-[10px] font-extrabold tracking-widest hover:border-slate active:scale-95 transition-transform"
        >
          ORDER AGAIN
        </button>
      </div>
      )}
    </div>
  );
}

/** Small red LOG IN pill for the header (logged out only). */
export function LogInButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="relative inline-flex active:scale-95 transition-transform">
      {/* soft red pulse behind the pill (like the dashboard's OPEN dot) */}
      <span className="absolute inset-0 rounded-full bg-jdred/60 animate-ping" aria-hidden="true" />
      <span className="relative bg-jdred text-white rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-widest shadow-[0_0_12px_rgba(200,32,47,.55)]">
        LOG IN
      </span>
    </button>
  );
}

/** Profile card at the top of the menu (logged in only). */
export default function AccountCard({
  account,
  onAvatar,
  onOrderAgain,
}: {
  account: AccountView;
  onAvatar: (url: string) => void;
  onOrderAgain: (lines: AccountOrderLine[]) => void;
}) {
  const [pastOpen, setPastOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const o = account.recentOrder;
  const ordersWord = account.orderCount === 1 ? 'ORDER' : 'ORDERS';

  async function uploadPhoto(file: File) {
    setUploading(true);
    setPhotoError('');
    try {
      const blob = await squareAvatar(file);
      const form = new FormData();
      form.append('file', blob, 'avatar.jpg');
      const res = await fetch('/api/order/account/avatar', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.avatarUrl) throw new Error(data.error ?? 'Upload Failed. Try Again.');
      onAvatar(data.avatarUrl);
    } catch (e) {
      setPhotoError((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <>
      <section className="card mb-5 overflow-hidden">
        <div className="p-4 flex items-center gap-3">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            aria-label="Change Profile Picture"
            className="relative shrink-0 rounded-full active:scale-95 transition-transform"
          >
            <span className="min-[380px]:hidden">
              <InitialAvatar name={account.name} src={account.avatarUrl} size={44} />
            </span>
            <span className="hidden min-[380px]:inline-flex">
              <InitialAvatar name={account.name} src={account.avatarUrl} size={52} />
            </span>
            {/* camera badge */}
            <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-ink border border-line flex items-center justify-center text-white">
              {uploading ? (
                <span className="w-2.5 h-2.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              ) : (
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                  <circle cx="12" cy="13" r="3.2" />
                </svg>
              )}
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])}
          />
          <div className="min-w-0 flex-1">
            <div className="font-bold text-base min-[380px]:text-lg leading-tight truncate">
              {titleCase(account.name) || 'Welcome Back'}
            </div>
            <div className="flex items-center gap-1.5 text-sm text-slate mt-1 min-w-0">
              <ContactBadge type={account.contactType} size={16} />
              <span className="truncate">{prettyContact(account.contactType, account.contact)}</span>
            </div>
            {photoError && <div className="text-[11px] text-jdred mt-1">{photoError}</div>}
          </div>
          <button
            onClick={() => setPastOpen(true)}
            className="shrink-0 text-center leading-tight rounded-xl px-2.5 py-1.5 bg-paper/60 hover:bg-white/5 transition-colors"
            aria-label={`${account.orderCount} ${ordersWord}. View Past Orders`}
          >
            <div className="text-xl min-[380px]:text-2xl font-extrabold tabular">{account.orderCount}</div>
            <div className="text-[10px] min-[380px]:text-[11px] font-extrabold tracking-widest">{ordersWord}</div>
            <div className="text-[8px] min-[380px]:text-[9px] italic tracking-wide text-jdgreen mt-0.5 whitespace-nowrap">
              VIEW PAST ORDERS
            </div>
          </button>
        </div>
        {/* Current order = the single most recent one (no Order Again here). */}
        {o && <OrderRow o={o} className="px-4 py-3.5 border-t border-line" />}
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
              <OrderRow
                key={po.token}
                o={po}
                onOrderAgain={(lines) => {
                  setPastOpen(false);
                  onOrderAgain(lines);
                }}
                className="px-4 py-3.5"
              />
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
