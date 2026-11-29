'use client';

// Small shared UI pieces for the customer /order screens.

import { useEffect } from 'react';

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

/** Neon-style OPEN / CLOSED sign. Only clickable when closed. */
export function OpenSign({ isOpen, onClosedClick }: { isOpen: boolean; onClosedClick: () => void }) {
  const cls = `relative inline-flex flex-col items-center select-none`;
  const plate = isOpen
    ? 'border-jdgreen text-jdgreen shadow-[0_0_14px_rgba(31,174,116,.45)] [text-shadow:0_0_8px_rgba(31,174,116,.8)]'
    : 'border-jdred text-jdred shadow-[0_0_14px_rgba(200,32,47,.45)] [text-shadow:0_0_8px_rgba(200,32,47,.8)]';
  const inner = (
    <>
      {/* hanging string */}
      <svg viewBox="0 0 40 10" width="34" height="9" aria-hidden="true" className="text-slate">
        <path d="M4 10L20 1l16 9" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="20" cy="1.5" r="1.5" fill="currentColor" />
      </svg>
      <span className={`-mt-px px-1.5 min-[380px]:px-2 py-0.5 rounded-md border-2 bg-ink text-[10px] min-[380px]:text-[11px] font-extrabold tracking-[0.1em] min-[380px]:tracking-[0.15em] ${plate}`}>
        {isOpen ? 'OPEN' : 'CLOSED'}
      </span>
    </>
  );
  if (isOpen) {
    return (
      <span className={cls} role="status" aria-label="We're Open">
        {inner}
      </span>
    );
  }
  return (
    <button onClick={onClosedClick} className={`${cls} active:scale-95 transition-transform`} aria-label="We're Closed. See When We're Back">
      {inner}
    </button>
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
