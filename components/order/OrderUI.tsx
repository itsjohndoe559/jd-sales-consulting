'use client';

// Small shared UI pieces for the customer /order screens.

import { forwardRef, useEffect, useRef, useState } from 'react';
import { SHOP_PHONE, SHOP_SNAPCHAT, SHOP_SNAPCHAT_URL, formatPhone, formatBackAt as formatBackAtShared } from '@/lib/orders';

/**
 * Bottom sheet (cart, flavors). Slides with CSS transitions (so it reverses
 * smoothly if tapped again mid-way), drag the grabber / header down to
 * dismiss like iOS. Locks page scroll while open; Esc closes.
 */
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
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [dragY, setDragY] = useState(0);
  const drag = useRef<{ y: number; t: number; lastY: number; lastT: number } | null>(null);
  // Keep showing the last content while it slides away (callers often clear their data on close).
  const last = useRef({ title, children, footer });
  if (open) last.current = { title, children, footer };
  const view = open ? { title, children, footer } : last.current;

  useEffect(() => {
    if (open) {
      setMounted(true);
      setDragY(0);
      // Two frames so the closed position paints first, then it slides up.
      let r2 = 0;
      const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => setShown(true))));
      return () => {
        cancelAnimationFrame(r1);
        cancelAnimationFrame(r2);
      };
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 320);
    return () => clearTimeout(t);
  }, [open]);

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

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return; // the X still taps normally
    drag.current = { y: e.clientY, t: e.timeStamp, lastY: e.clientY, lastT: e.timeStamp };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    // Pulling up past the top resists; down follows the finger.
    setDragY(dy > 0 ? dy : dy / 6);
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dy = e.clientY - d.y;
    const velocity = (e.clientY - d.lastY) / Math.max(1, e.timeStamp - d.lastT); // px per ms
    if (dy > 110 || (dy > 30 && velocity > 0.45)) onClose();
    else setDragY(0);
  };

  if (!mounted) return null;
  const dragging = drag.current !== null;
  const ease = 'cubic-bezier(.32,.72,0,1)';
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
      <button
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/60"
        style={{ opacity: shown ? Math.max(0.35, 1 - dragY / 500) : 0, transition: dragging ? 'none' : `opacity .3s ${ease}` }}
      />
      <div
        className="tabular relative w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#16181C] border border-line rounded-t-2xl sm:rounded-2xl shadow-2xl will-change-transform"
        style={{
          transform: shown ? `translateY(${dragY}px)` : 'translateY(calc(100% + 24px))',
          transition: dragging ? 'none' : `transform .32s ${ease}`,
        }}
      >
        <div
          className="touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
            <span className="w-10 h-1.5 rounded-full bg-white/20" />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 pt-2 sm:pt-3 pb-2">
            <div className="min-w-0 flex-1">{view.title}</div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 -mr-1 rounded-full bg-paper text-slate hover:text-white flex items-center justify-center shrink-0"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-4">{view.children}</div>
        {view.footer && <div className="border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{view.footer}</div>}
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
        className={`${btn} relative rounded-full bg-ink leading-none disabled:opacity-30 after:absolute after:-inset-1.5 after:content-[''] active:scale-90 transition-transform`}
      >
        −
      </button>
      <span className="tabular font-semibold min-w-[1.5rem] text-center">{qty}</span>
      <button
        onClick={() => onChange(qty + 1)}
        disabled={qty >= max}
        aria-label={`Add One ${label}`}
        className={`${btn} relative rounded-full bg-ink leading-none disabled:opacity-30 after:absolute after:-inset-1.5 after:content-[''] active:scale-90 transition-transform`}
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

export const Chip = forwardRef<
  HTMLButtonElement,
  { active: boolean; onClick: () => void; children: React.ReactNode; glide?: boolean }
>(function Chip({ active, onClick, children, glide }, ref) {
  // With `glide`, the red fill is a separate pill (GlidePill) that slides between chips.
  return (
    <button
      ref={ref}
      onClick={onClick}
      aria-pressed={active}
      title={typeof children === 'string' ? children : undefined}
      className={`relative z-[1] min-w-0 h-9 px-1 min-[380px]:px-1.5 rounded-full text-[11px] min-[380px]:text-[13px] font-medium border truncate transition-colors duration-300 ${
        active
          ? glide
            ? 'border-transparent text-white'
            : 'bg-jdred border-jdred text-white'
          : 'border-line text-slate hover:text-white'
      }`}
    >
      {children}
    </button>
  );
});

/** The red pill behind the active chip; glides to the next one instead of jumping. */
export function GlidePill({ rect }: { rect: { left: number; width: number; on: boolean } | null }) {
  return (
    <span
      aria-hidden="true"
      className="absolute top-0 h-9 rounded-full bg-jdred pointer-events-none"
      style={{
        left: rect?.left ?? 0,
        width: rect?.width ?? 0,
        opacity: rect?.on ? 1 : 0,
        transition: 'left .35s cubic-bezier(.32,.72,0,1), width .35s cubic-bezier(.32,.72,0,1), opacity .2s ease',
      }}
    />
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

const INSTAGRAM_PATH = 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077';

/** Instagram app-style badge (glyph from Simple Icons, CC0) - customer contact option only. */
export function InstagramBadge({ size = 28 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-lg shrink-0"
      style={{
        width: size,
        height: size,
        background: 'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="#fff">
        <path d={INSTAGRAM_PATH} />
      </svg>
    </span>
  );
}


export function ContactBadge({ type, size = 28 }: { type: 'phone' | 'ig' | 'snap'; size?: number }) {
  if (type === 'ig') return <InstagramBadge size={size} />;
  if (type === 'snap') return <SnapchatBadge size={size} />;
  return <PhoneBadge size={size} />;
}

/** (559) 555-1234 as you type. */
export function formatPhoneTyping(raw: string) {
  const d = raw.replace(/\D/g, '').replace(/^1(?=\d{10})/, '').slice(0, 10);
  if (d.length <= 3) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/**
 * Contact input with Phone / Instagram / Snapchat logos on the right.
 * Phone formats as (559) 555-1234; Instagram / Snap take a @username.
 */
export function ContactInput({
  type,
  value,
  onType,
  onValue,
  className = '',
  autoFocus,
}: {
  type: 'phone' | 'ig' | 'snap';
  value: string;
  onType: (t: 'phone' | 'ig' | 'snap') => void;
  onValue: (v: string) => void;
  className?: string;
  autoFocus?: boolean;
}) {
  const isPhone = type === 'phone';
  const opts: { t: 'phone' | 'ig' | 'snap'; label: string }[] = [
    { t: 'phone', label: 'Phone' },
    { t: 'ig', label: 'Instagram' },
    { t: 'snap', label: 'Snapchat' },
  ];
  return (
    <div className={`flex items-center gap-1 bg-paper border border-line rounded-lg pl-3 pr-1.5 focus-within:border-slate ${className}`}>
      {!isPhone && <span className="text-slate text-base select-none">@</span>}
      <input
        value={value}
        onChange={(e) =>
          onValue(isPhone ? formatPhoneTyping(e.target.value) : e.target.value.replace(/^@+/, '').replace(/\s+/g, ''))
        }
        type={isPhone ? 'tel' : 'text'}
        inputMode={isPhone ? 'tel' : 'text'}
        autoComplete={isPhone ? 'tel' : 'username'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder={isPhone ? '(559) 555-1234' : 'Username'}
        aria-label={isPhone ? 'Phone Number' : type === 'ig' ? 'Instagram Username' : 'Snapchat Username'}
        className="flex-1 min-w-0 bg-transparent py-3 text-base focus:outline-none"
      />
      <div className="flex items-center gap-1 shrink-0" role="radiogroup" aria-label="Contact Type">
        {opts.map((o) => (
          <button
            key={o.t}
            type="button"
            role="radio"
            aria-checked={type === o.t}
            aria-label={o.label}
            onClick={() => {
              if (o.t !== type) {
                onType(o.t);
                onValue('');
              }
            }}
            className={`rounded-lg p-0.5 transition-all ${
              type === o.t ? 'ring-2 ring-white/80 scale-105' : 'opacity-35 grayscale hover:opacity-70'
            }`}
          >
            <ContactBadge type={o.t} size={28} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Payment happens in person - shown on the payment step and the order status page. */
export function PayAtDeliveryNotice({ className = '' }: { className?: string }) {
  return (
    <div className={`rounded-xl border-2 border-jdgreen/60 bg-jdgreen/10 px-4 py-3 text-center ${className}`}>
      <div className="font-extrabold tracking-wide text-jdgreen">PAYMENT IS ACCEPTED AT DELIVERY!</div>
      <div className="text-xs font-bold tracking-widest text-white/80 mt-1">YOU DO NOT PAY ON THE APP</div>
    </div>
  );
}
