'use client';

// Small shared UI pieces for the customer /order screens.

import { useEffect } from 'react';
import { SHOP_PHONE, SHOP_SNAPCHAT, SHOP_SNAPCHAT_URL, formatPhone, formatBackAt as formatBackAtShared } from '@/lib/orders';

/** Bottom sheet (cart, flavors). Locks page scroll while open; Esc closes. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 animate-[fadeIn_.15s_ease-out]" />
      <div className="relative w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#16181C] border border-line rounded-t-2xl sm:rounded-2xl shadow-2xl animate-[sheetUp_.2s_ease-out]">
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          <div className="min-w-0 flex-1">{title}</div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-paper text-slate hover:text-white flex items-center justify-center shrink-0"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

/** Centered pop-up message (e.g. "We're Closed"). */
export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" role="dialog" aria-modal="true">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="relative w-full max-w-xs card p-6 text-center shadow-2xl animate-[sheetUp_.2s_ease-out]">{children}</div>
    </div>
  );
}

/** − qty + control. */
export function Stepper({
  qty,
  onChange,
  max,
  label,
  size = 'md',
}: {
  qty: number;
  onChange: (q: number) => void;
  max: number;
  label: string;
  size?: 'sm' | 'md';
}) {
  const btn = size === 'sm' ? 'w-8 h-8 text-base' : 'w-9 h-9 text-lg';
  return (
    <div className="flex items-center justify-between bg-paper rounded-full p-1 gap-1">
      <button
        onClick={() => onChange(qty - 1)}
        disabled={qty <= 0}
        aria-label={`Remove One ${label}`}
        className={`${btn} rounded-full bg-ink leading-none disabled:opacity-30`}
      >
        −
      </button>
      <span className="tabular font-semibold min-w-[1.5rem] text-center">{qty}</span>
      <button
        onClick={() => onChange(qty + 1)}
        disabled={qty >= max}
        aria-label={`Add One ${label}`}
        className={`${btn} rounded-full bg-ink leading-none disabled:opacity-30`}
      >
        +
      </button>
    </div>
  );
}

/**
 * Neon-style OPEN / CLOSED sign that swings on its string. Tappable in both
 * states (opens StoreSignModal) with a tiny "CLICK ME" under it.
 * `decorative` = static copy inside the pop-up itself.
 */
export function OpenSign({
  isOpen,
  onClick,
  decorative,
}: {
  isOpen: boolean;
  onClick?: () => void;
  decorative?: boolean;
}) {
  const plate = isOpen
    ? 'border-jdgreen text-jdgreen shadow-[0_0_14px_rgba(31,174,116,.45)] [text-shadow:0_0_8px_rgba(31,174,116,.8)]'
    : 'border-jdred text-jdred shadow-[0_0_14px_rgba(200,32,47,.45)] [text-shadow:0_0_8px_rgba(200,32,47,.8)]';
  const sign = (
    // Swings from the nail at the top of the string.
    <span
      className={`inline-flex flex-col items-center origin-top ${decorative ? '' : 'animate-[signSwing_2.6s_ease-in-out_infinite]'}`}
    >
      <svg viewBox="0 0 40 10" width="34" height="9" aria-hidden="true" className="text-slate">
        <path d="M4 10L20 1l16 9" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="20" cy="1.5" r="1.5" fill="currentColor" />
      </svg>
      <span
        className={`-mt-px px-1.5 min-[380px]:px-2 py-0.5 rounded-md border-2 bg-ink text-[10px] min-[380px]:text-[11px] font-extrabold tracking-[0.1em] min-[380px]:tracking-[0.15em] ${plate}`}
      >
        {isOpen ? 'OPEN' : 'CLOSED'}
      </span>
    </span>
  );
  if (decorative) return <span className="inline-flex flex-col items-center select-none">{sign}</span>;
  return (
    <button
      onClick={onClick}
      className="inline-flex flex-col items-center select-none active:scale-95 transition-transform"
      aria-label={isOpen ? "We're Open. Tap For Details" : "We're Closed. See When We're Back"}
    >
      {sign}
      <span className="mt-1 text-[8px] leading-[1.15] font-bold italic tracking-widest text-slate text-center whitespace-nowrap">
        CLICK HERE
        <br />
        FOR HOURS
      </span>
    </button>
  );
}

/** Pop-up behind the sign: open -> "We're Open!", closed -> when JD Sales is back. */
export function StoreSignModal({
  open,
  onClose,
  isOpen,
  backAt,
  closedNote,
  buttonLabel,
  onButton,
}: {
  open: boolean;
  onClose: () => void;
  isOpen: boolean;
  backAt: string | null;
  closedNote: React.ReactNode;
  buttonLabel: string;
  onButton: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose}>
      <div className="flex justify-center mb-3">
        <OpenSign isOpen={isOpen} decorative />
      </div>
      {isOpen ? (
        <>
          <div className="text-xl font-bold">We&apos;re Open!</div>
          <div className="text-slate mt-1">Browse The Menu &amp; Order Now</div>
          <div className="mt-3 text-xs font-bold tracking-widest text-jdgreen">OPEN EVERYDAY</div>
          <div className="mt-1 text-sm font-extrabold tracking-widest text-jdgreen">SERVING THE 559</div>
        </>
      ) : (
        <>
          <div className="text-xl font-bold">We&apos;re Closed Right Now</div>
          <div className="text-slate mt-2">
            {backAt ? (
              <>
                JD Sales Will Be Back
                <div className="text-white font-semibold text-lg mt-1">{formatBackAtShared(backAt)}</div>
              </>
            ) : (
              'JD Sales Will Be Back Soon'
            )}
          </div>
          {closedNote}
        </>
      )}
      {/* Customer service only on the OPEN pop-up. */}
      {isOpen && (
      <div className="mt-5 pt-4 border-t border-line">
          <div className="text-[11px] font-bold tracking-widest text-slate mb-2.5">CUSTOMER SERVICE</div>
          <div className="flex flex-col items-center gap-2">
            <a
              href={SHOP_SNAPCHAT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-paper pl-1 pr-3 py-1 text-sm font-semibold hover:border-slate transition-colors"
            >
              <SnapchatBadge size={24} />
              {SHOP_SNAPCHAT}
            </a>
            <a
              href={`tel:${SHOP_PHONE}`}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-paper pl-1 pr-3 py-1 text-sm font-semibold hover:border-slate transition-colors tabular"
            >
              <PhoneBadge size={24} />
              {formatPhone(SHOP_PHONE)}
            </a>
          </div>
        </div>
      )}
      <button onClick={onButton} className="mt-4 w-full bg-jdred text-white rounded-full py-2.5 font-semibold">
        {buttonLabel}
      </button>
    </Modal>
  );
}

export function ProductImage({ src, alt, dim, className = '' }: { src: string | null; alt: string; dim?: boolean; className?: string }) {
  if (!src) {
    return (
      <div className={`aspect-square bg-paper flex items-center justify-center text-4xl font-bold ${dim ? 'opacity-40' : ''} ${className}`}>
        <span className="text-jdred/60">J</span>
        <span className="text-jdgreen/60">D</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={`aspect-square w-full object-cover bg-paper ${dim ? 'grayscale opacity-40' : ''} ${className}`}
    />
  );
}

export function Price({ price, oldPrice, muted }: { price: number; oldPrice?: number | null; muted?: boolean }) {
  const fmt = (n: number) => `$${n.toFixed(2)}`;
  return (
    <span className="inline-flex items-baseline justify-center gap-1.5 tabular">
      <span className={oldPrice && !muted ? 'text-jdred font-semibold' : 'text-slate'}>{fmt(price)}</span>
      {oldPrice && (
        <s className="text-xs text-slate" aria-label={`Was ${fmt(oldPrice)}`}>
          {fmt(oldPrice)}
        </s>
      )}
    </span>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={typeof children === 'string' ? children : undefined}
      className={`min-w-0 h-9 px-1 min-[380px]:px-1.5 rounded-full text-[11px] min-[380px]:text-[13px] font-medium border truncate transition-colors ${
        active ? 'bg-jdred border-jdred text-white' : 'border-line text-slate hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] text-slate tracking-wide">{label.toUpperCase()}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export function Row({ label, value }: { label: React.ReactNode; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate">{label}</span>
      <span className="tabular">{value}</span>
    </div>
  );
}

const SNAPCHAT_PATH = 'M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z';

/** Snapchat app-style badge (ghost glyph from Simple Icons, CC0). */
export function SnapchatBadge({ size = 28 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-lg shrink-0"
      style={{ width: size, height: size, background: '#FFFC00' }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} fill="#fff" stroke="#000" strokeWidth={1.1}>
        <path d={SNAPCHAT_PATH} />
      </svg>
    </span>
  );
}

/** Green phone badge for the customer service number. */
export function PhoneBadge({ size = 28 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-lg shrink-0 bg-jdgreen"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="#fff">
        <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.6a1 1 0 0 1-.25 1z" />
      </svg>
    </span>
  );
}
