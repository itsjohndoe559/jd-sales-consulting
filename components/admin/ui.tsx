'use client';

// Shared look for the admin pages (Order Admin, Customer Admin, Trends,
// dashboard order card). Visual only - no data logic lives here.

import { useEffect, useRef, useState } from 'react';

// ---------------------------------------------------------------------------
// Icons (24px stroke icons, drawn inline so there's no icon package)
// ---------------------------------------------------------------------------

const PATHS: Record<string, string> = {
  check: 'M20 6 9 17l-5-5',
  checkCircle: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3',
  truck: 'M10 17h4V5H2v12h3m15 0h2v-3.3a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14v8.7M7.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  bag: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2',
  phone:
    'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z',
  pin: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Zm-8 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  navigation: 'm3 11 19-9-9 19-2-8-8-2Z',
  more: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm7 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2ZM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  x: 'M18 6 6 18M6 6l12 12',
  xCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm3-13-6 6m0-6 6 6',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2m7-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Zm0-14v4m0 4h.01',
  store: 'M3 9 4.5 4h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6',
  flame: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.2 1.3 2.3 2.5 2.8Z',
  crown: 'm2 4 3 12h14l3-12-6 7-4-7-4 7-6-7Zm3 16h14',
  calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  trophy: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6m12 5h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2-1.2.5-2 2-2 3.8m7-7.3V17c0 .6.5 1 1 1.2 1.2.5 2 2 2 3.8M18 2H6v7a6 6 0 0 0 12 0V2Z',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9l1-8Z',
  repeat: 'm17 2 4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4m14-1v2a4 4 0 0 1-4 4H3',
  star: 'm12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1Z',
  dollar: 'M12 2v20m5-17H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  trendUp: 'm22 7-8.5 8.5-5-5L2 17M16 7h6v6',
  receipt: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1ZM16 8H8m8 4H8m5 4H8',
  external: 'M15 3h6v6m-11 5L21 3m-3 10v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 18 6-6-6-6',
  search: 'm21 21-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2m3.5-6.9L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z',
  card: 'M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20',
  tag: 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4ZM7.5 8a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1Z',
  note: 'M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3ZM15 3v6h6',
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className = '', strokeWidth = 2 }: { name: IconName; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Surfaces + type
// ---------------------------------------------------------------------------

export function Panel({
  children,
  className = '',
  pad = true,
  as: Tag = 'section',
}: {
  children: React.ReactNode;
  className?: string;
  pad?: boolean;
  as?: 'section' | 'div';
}) {
  return <Tag className={`panel ${pad ? 'p-5' : ''} ${className}`}>{children}</Tag>;
}

export function PanelHeader({
  title,
  sub,
  icon,
  right,
  className = '',
}: {
  title: string;
  sub?: React.ReactNode;
  icon?: IconName;
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 mb-4 ${className}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.06] flex items-center justify-center text-white/70">
            <Icon name={icon} size={15} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-white leading-tight">{title}</h2>
          {sub && <div className="text-xs text-white/45 mt-0.5">{sub}</div>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight leading-none">{title}</h1>
        {sub && <div className="text-sm text-white/50 mt-2 flex items-center gap-2">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

/** Green "live" dot with a soft ping. */
export function LiveDot({ color = 'bg-jdgreen' }: { color?: string }) {
  return (
    <span className="relative flex w-2 h-2">
      <span className={`absolute inline-flex h-full w-full rounded-full ${color} opacity-60 animate-ping`} />
      <span className={`relative inline-flex rounded-full w-2 h-2 ${color}`} />
    </span>
  );
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

/** Segmented control (iOS / Shopify style). Scrolls sideways on small screens. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: { key: NoInfer<K>; label: React.ReactNode; disabled?: boolean }[];
  value: K;
  onChange: (k: NoInfer<K>) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-xl bg-white/[0.04] border border-white/[0.06] p-1 gap-0.5">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            disabled={o.disabled}
            onClick={() => onChange(o.key)}
            aria-pressed={on}
            className={`whitespace-nowrap rounded-lg font-medium transition-all ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-[13px]'} ${
              on
                ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,.4)]'
                : o.disabled
                ? 'text-white/20 cursor-not-allowed'
                : 'text-white/55 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Underline tabs with counts. */
export function Tabs<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: NoInfer<K>; label: string; count?: number }[];
  value: K;
  onChange: (k: NoInfer<K>) => void;
}) {
  return (
    <div className="flex gap-6 border-b border-white/[0.07]">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            onClick={() => onChange(o.key)}
            className={`relative pb-3 text-sm font-medium flex items-center gap-2 transition-colors ${on ? 'text-white' : 'text-white/45 hover:text-white/80'}`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`text-[11px] tabular rounded-full px-1.5 py-px ${on ? 'bg-white text-ink' : 'bg-white/[0.08] text-white/60'}`}>{o.count}</span>
            )}
            {on && <span className="absolute left-0 right-0 -bottom-px h-0.5 rounded-full bg-jdred" />}
          </button>
        );
      })}
    </div>
  );
}

/** iOS-style switch. */
export function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative w-11 h-6 rounded-full transition-colors duration-200 disabled:opacity-50 shrink-0 ${on ? 'bg-jdgreen' : 'bg-white/15'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.4)] transition-transform duration-200 ${on ? 'translate-x-5' : ''}`}
      />
    </button>
  );
}

/** Small popover menu anchored to a button (closes on outside click / Escape). */
export function Menu({
  trigger,
  children,
  align = 'right',
  up = false,
}: {
  trigger: (open: boolean, toggle: () => void) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <div
          className={`absolute z-40 min-w-[190px] rounded-xl border border-white/10 bg-[#1B1E23] shadow-[0_16px_40px_-8px_rgba(0,0,0,.7)] p-1.5 animate-[fadeIn_.12s_ease-out] ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${up ? 'bottom-full mb-2' : 'top-full mt-2'}`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  icon,
  children,
  onClick,
  danger,
  disabled,
}: {
  icon: IconName;
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-left transition-colors disabled:opacity-40 ${
        danger ? 'text-[#ff6b6b] hover:bg-jdred/15' : 'text-white/85 hover:bg-white/[0.06]'
      }`}
    >
      <Icon name={icon} size={15} className={danger ? '' : 'text-white/50'} />
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Data bits
// ---------------------------------------------------------------------------

/** ▲ 12% pill. `good` decides the color (so "lower is better" metrics work). */
export function DeltaPill({ value, good, suffix = '%' }: { value: number | 'new' | null; good?: boolean; suffix?: string }) {
  if (value === null) return null;
  if (value === 'new') {
    return <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold bg-white/[0.06] text-white/60">New</span>;
  }
  if (value === 0) {
    return <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold bg-white/[0.06] text-white/50">0{suffix}</span>;
  }
  const up = value > 0;
  const isGood = good ?? up;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular ${
        isGood ? 'bg-jdgreen/15 text-[#3ddc97]' : 'bg-jdred/15 text-[#ff6b6b]'
      }`}
    >
      <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true" className={up ? '' : 'rotate-180'}>
        <path d="M5 1 9 8H1Z" fill="currentColor" />
      </svg>
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

/** Tiny trend line for KPI tiles (decorative - the big chart has the details). */
export function Sparkline({ values, color = '#C8202F', height = 32 }: { values: number[]; color?: string; height?: number }) {
  if (values.length < 2) return <div style={{ height }} />;
  const w = 100;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 3 - ((v - min) / span) * (height - 6)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
  const id = `sg${color.replace('#', '')}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Thin horizontal bar used inside list rows. */
export function MeterBar({ pct, color = 'bg-jdred' }: { pct: number; color?: string }) {
  return (
    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%` }} />
    </div>
  );
}

/** Round initial / photo avatar. */
export function Avatar({ name, src, size = 36, tone = 'green' }: { name: string; src?: string | null; size?: number; tone?: 'green' | 'red' | 'gold' | 'gray' }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className="rounded-full object-cover shrink-0 bg-white/5" style={{ width: size, height: size }} />;
  }
  const bg = {
    green: 'from-[#2bd48b] to-[#139a63] text-black',
    red: 'from-[#ff5a66] to-[#b3121f] text-white',
    gold: 'from-[#ffd86b] to-[#d9a520] text-black',
    gray: 'from-[#4b5260] to-[#2c3038] text-white',
  }[tone];
  return (
    <span
      className={`rounded-full bg-gradient-to-br ${bg} font-bold flex items-center justify-center shrink-0`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

export function EmptyState({ icon, title, sub }: { icon: IconName; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <span className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/[0.07] flex items-center justify-center text-white/50 mb-3">
        <Icon name={icon} size={22} />
      </span>
      <div className="font-semibold">{title}</div>
      {sub && <div className="text-sm text-white/45 mt-1">{sub}</div>}
    </div>
  );
}
