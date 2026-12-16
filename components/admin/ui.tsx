'use client';

// Shared look for the admin pages (Order Admin, Customer Admin, Trends,
// dashboard order card). Visual only - no data logic lives here.

import { createContext, useContext, useEffect, useRef, useState } from 'react';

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
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m14-7-5-5-5 5m5-5v12',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5m-5 5V3',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M16 13H8m8 4H8m2-8H8',
  folder: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
  box: 'M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7ZM3.3 7 12 12l8.7-5M12 22V12',
  chart: 'M3 3v18h18M18 17V9m-5 8V5M8 17v-3',
  pie: 'M21.2 15.9A10 10 0 1 1 8 2.8M22 12A10 10 0 0 0 12 2v10Z',
  home: 'm3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9',
  bot: 'M12 8V4H8m-2 4h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Zm-4 6h2m16 0h2m-7-1v2m-6-2v2',
  refresh: 'M21 12a9 9 0 0 1-15 6.7L3 16m0 5v-5h5M3 12a9 9 0 0 1 15-6.7L21 8m0-5v5h-5',
  filter: 'M22 3H2l8 9.5V19l4 2v-8.5Z',
  chevronLeft: 'm15 18-6-6 6-6',
  chevronUp: 'm18 15-6-6-6 6',
  arrowRight: 'M5 12h14m-7-7 7 7-7 7',
  arrowLeft: 'M19 12H5m7 7-7-7 7-7',
  wallet: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
  bank: 'M3 22h18M6 18v-7m4 7v-7m4 7v-7m4 7v-7M12 2l8 5H4Z',
  percent: 'M19 5 5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm11 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  alert: 'm21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3ZM12 9v4m0 4h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-6v-4m0-4h.01',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6Z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 2-10 7L2 6',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0V7a5 5 0 0 1 10 0v4',
  layers: 'm12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  send: 'M22 2 11 13m11-11-7 20-4-9-9-4Z',
  sparkles: 'M12 3 10.1 8.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3ZM5 3v4M19 17v4M3 5h4m10 14h4',
  undo: 'M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13',
  image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm4 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12 4-3.1-3.1a2 2 0 0 0-2.8 0L6 21',
  hash: 'M4 9h16M4 15h16M10 3 8 21m8-18-2 18',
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

// ---------------------------------------------------------------------------
// Buttons + form fields (12/16 - shared by every dashboard page)
// ---------------------------------------------------------------------------

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'white';

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-jdred text-white hover:brightness-110 shadow-[0_1px_2px_rgba(0,0,0,.4)]',
  secondary: 'border border-white/10 bg-white/[0.03] text-white/85 hover:bg-white/[0.07] hover:text-white',
  ghost: 'text-white/60 hover:text-white hover:bg-white/[0.06]',
  danger: 'bg-jdred/15 text-[#ff6b6b] hover:bg-jdred/25',
  success: 'bg-jdgreen text-white hover:brightness-110 shadow-[0_1px_2px_rgba(0,0,0,.4)]',
  white: 'bg-white text-ink hover:bg-white/90 shadow-[0_1px_2px_rgba(0,0,0,.4)]',
};
const BTN_SIZE = {
  xs: 'h-7 px-2.5 text-xs gap-1 rounded-lg',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
};

/** Class string for a button look (use on <a>/<Link> or a <label> that should look like a button). */
export function btnCls(variant: ButtonVariant = 'secondary', size: keyof typeof BTN_SIZE = 'md', extra = '') {
  return `inline-flex items-center justify-center font-semibold whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:brightness-100 ${BTN_VARIANT[variant]} ${BTN_SIZE[size]} ${extra}`;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  full,
  className = '',
  children,
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: keyof typeof BTN_SIZE;
  icon?: IconName;
  iconRight?: IconName;
  full?: boolean;
}) {
  const ic = size === 'lg' ? 18 : size === 'md' ? 16 : 14;
  return (
    <button type={type} className={btnCls(variant, size, `${full ? 'w-full' : ''} ${className}`)} {...rest}>
      {icon && <Icon name={icon} size={ic} />}
      {children}
      {iconRight && <Icon name={iconRight} size={ic} />}
    </button>
  );
}

/** Square icon-only button (✕, ⋯, edit pencil, trash). */
export function IconButton({
  icon,
  label,
  tone = 'default',
  size = 32,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; tone?: 'default' | 'danger'; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${
        tone === 'danger' ? 'text-white/40 hover:text-[#ff6b6b] hover:bg-jdred/15' : 'text-white/45 hover:text-white hover:bg-white/[0.07]'
      } ${className}`}
      style={{ width: size, height: size }}
      {...rest}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </button>
  );
}

/** Dark input look. Works on <input>, <select>, <textarea>. */
export const inputCls =
  'w-full bg-black/25 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 focus:bg-black/35 transition-colors disabled:opacity-50';
/** Smaller inline-edit input (table cells). */
export const inputSmCls =
  'bg-black/25 border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 transition-colors disabled:opacity-50';

export function Input({ className = '', small, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { small?: boolean }) {
  return <input className={`${small ? inputSmCls : inputCls} ${className}`} {...rest} />;
}

export function Select({ className = '', small, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { small?: boolean }) {
  return (
    <select className={`${small ? inputSmCls : inputCls} appearance-none bg-no-repeat pr-9 cursor-pointer ${className}`} style={SELECT_ARROW} {...rest}>
      {children}
    </select>
  );
}
const SELECT_ARROW: React.CSSProperties = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.45)' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
  backgroundPosition: 'right 0.75rem center',
};

export function Textarea({ className = '', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${inputCls} resize-y min-h-[80px] ${className}`} {...rest} />;
}

/** Label + control + optional hint. */
export function Field({ label, hint, children, className = '' }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className="text-xs font-medium text-white/50">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-white/35">{hint}</span>}
    </label>
  );
}

/** Search box with the magnifier (Customer Admin directory look). */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  className = '',
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className={`relative block min-w-0 ${className}`}>
      <Icon name="search" size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35 pointer-events-none" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={`${inputCls} pl-10 ${value ? 'pr-9' : ''}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-white/40 hover:text-white hover:bg-white/[0.08]"
        >
          <Icon name="x" size={14} />
        </button>
      )}
    </label>
  );
}

/** Filter pill (white when selected) - Customer Admin tier filter look. */
export function Chip({
  active,
  onClick,
  children,
  count,
  dot,
  className = '',
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  count?: number | string;
  dot?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
        active ? 'bg-white text-ink border-white' : 'border-white/10 text-white/65 hover:border-white/25 hover:text-white'
      } ${className}`}
    >
      {dot && <span className="w-2 h-2 rounded-full" style={{ background: dot }} />}
      {children}
      {count !== undefined && <span className="tabular opacity-60">{count}</span>}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Status pill
// ---------------------------------------------------------------------------

export type Tone = 'green' | 'red' | 'amber' | 'blue' | 'gray' | 'purple';
const TONE: Record<Tone, { pill: string; dot: string }> = {
  green: { pill: 'bg-jdgreen/15 text-[#3ddc97]', dot: 'bg-[#22c55e]' },
  red: { pill: 'bg-jdred/15 text-[#ff6b6b]', dot: 'bg-jdred' },
  amber: { pill: 'bg-[#f5b342]/12 text-[#f7c56a]', dot: 'bg-[#f5b342]' },
  blue: { pill: 'bg-[#338ced]/15 text-[#6cb0ff]', dot: 'bg-[#338ced]' },
  gray: { pill: 'bg-white/[0.07] text-white/60', dot: 'bg-white/40' },
  purple: { pill: 'bg-[#a78bfa]/15 text-[#c4b5fd]', dot: 'bg-[#a78bfa]' },
};
export const TONE_DOT = (t: Tone) => TONE[t].dot;

/** Small colored status pill ("Paid", "Void", "Recurring"). */
export function StatPill({ tone = 'gray', children, dot = true, className = '' }: { tone?: Tone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TONE[tone].pill} ${className}`}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${TONE[tone].dot}`} />}
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Metrics bar (one row of stats split by thin dividers, no boxed tiles)
// ---------------------------------------------------------------------------

const MetricsCtx = createContext(false);
export const useInMetricsBar = () => useContext(MetricsCtx);

const COLS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
};

/**
 * Panel holding Metric cells in a grid with hairline dividers between them.
 * Works with any count / column number (borders come from a -1px offset).
 */
export function MetricsBar({ children, cols = 4, className = '' }: { children: React.ReactNode; cols?: 2 | 3 | 4 | 5 | 6; className?: string }) {
  return (
    <div className={`panel overflow-hidden ${className}`}>
      <div className={`grid ${COLS[cols]} -ml-px -mt-px`}>
        <MetricsCtx.Provider value={true}>{children}</MetricsCtx.Provider>
      </div>
    </div>
  );
}

/** One stat. Inside MetricsBar it's a divided cell; on its own it's a small panel. */
export function Metric({
  label,
  value,
  sub,
  icon,
  accent,
  delta,
  children,
  className = '',
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: IconName;
  accent?: 'red' | 'green' | 'blue' | 'amber';
  delta?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const inBar = useContext(MetricsCtx);
  const dot = accent ? { red: 'bg-jdred', green: 'bg-jdgreen', blue: 'bg-[#338ced]', amber: 'bg-[#f5b342]' }[accent] : null;
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-xs text-white/45 min-w-0">
        {icon ? <Icon name={icon} size={13} /> : dot ? <span className={`w-1.5 h-1.5 rounded-full ${dot}`} /> : null}
        <span className="truncate">{label}</span>
      </div>
      <div className="flex items-center gap-2 flex-wrap mt-1.5">
        <span className="text-[22px] md:text-[26px] font-semibold tabular tracking-tight leading-none break-words">{value}</span>
        {delta}
      </div>
      {sub && <div className="text-xs text-white/45 mt-2">{sub}</div>}
      {children}
    </>
  );
  if (inBar) return <div className={`p-4 md:p-5 border-l border-t border-white/[0.06] min-w-0 ${className}`}>{body}</div>;
  return <div className={`panel p-4 md:p-5 min-w-0 ${className}`}>{body}</div>;
}

// ---------------------------------------------------------------------------
// Tables (Completed-orders list look)
// ---------------------------------------------------------------------------

/** Wrapper that lets a wide table scroll sideways on phones. */
export function TableWrap({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`overflow-x-auto no-scrollbar ${className}`}>{children}</div>;
}
/** <table> class. */
export const tableCls = 'w-full text-sm border-collapse';
/** <th> class (header row). */
export const thCls = 'px-4 py-3 text-left text-[11px] font-medium text-white/40 whitespace-nowrap border-b border-white/[0.06] first:pl-5 last:pr-5';
/** <td> class. */
export const tdCls = 'px-4 py-3 align-middle first:pl-5 last:pr-5';
/** <tr> class for body rows. */
export const trCls = 'border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors';

/** Small section label with a count ("Needs Action  3"). */
export function SectionTitle({ title, count, right, dot }: { title: React.ReactNode; count?: number | string; right?: React.ReactNode; dot?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <div className="flex items-center gap-2 min-w-0">
        {dot && <span className={`w-2 h-2 rounded-full ${dot}`} />}
        <h2 className="text-sm font-semibold truncate">{title}</h2>
        {count !== undefined && <span className="text-xs text-white/40 tabular">{count}</span>}
      </div>
      {right}
    </div>
  );
}

/** Full-width "See more" / collapse button (Customer Admin look). */
export function ShowMore({ onClick, label, up }: { onClick: () => void; label: string; up?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] py-2 text-xs font-semibold text-white/70 hover:bg-white/[0.05] hover:text-white transition-colors"
    >
      {label}
      <Icon name="chevronDown" size={14} className={up ? 'rotate-180' : ''} />
    </button>
  );
}

/** Callout strip (warnings, notes). */
export function Notice({ tone = 'amber', icon, children, className = '' }: { tone?: 'amber' | 'red' | 'green' | 'blue' | 'gray'; icon?: IconName; children: React.ReactNode; className?: string }) {
  const t = {
    amber: 'bg-[#f5b342]/10 text-[#f7c56a] border-[#f5b342]/20',
    red: 'bg-jdred/10 text-[#ff8a8a] border-jdred/25',
    green: 'bg-jdgreen/10 text-[#3ddc97] border-jdgreen/25',
    blue: 'bg-[#338ced]/10 text-[#8cc2ff] border-[#338ced]/25',
    gray: 'bg-white/[0.03] text-white/70 border-white/[0.08]',
  }[tone];
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${t} ${className}`}>
      {icon && <Icon name={icon} size={16} className="mt-0.5" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modal / sheet (CancelModal look: bottom sheet on phones, centered on desktop)
// ---------------------------------------------------------------------------

export function Modal({
  onClose,
  title,
  sub,
  icon,
  iconTone = 'gray',
  children,
  footer,
  size = 'sm',
  closeButton = true,
}: {
  onClose: () => void;
  title?: React.ReactNode;
  sub?: React.ReactNode;
  icon?: IconName;
  iconTone?: 'gray' | 'red' | 'green' | 'amber' | 'blue';
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  closeButton?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const w = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-2xl' }[size];
  const tone = {
    gray: 'bg-white/[0.06] text-white/75',
    red: 'bg-jdred/15 text-[#ff6b6b]',
    green: 'bg-jdgreen/15 text-[#3ddc97]',
    amber: 'bg-[#f5b342]/12 text-[#f7c56a]',
    blue: 'bg-[#338ced]/15 text-[#6cb0ff]',
  }[iconTone];
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-[fadeIn_.15s_ease-out] cursor-default" />
      <div
        className={`relative w-full ${w} max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-white/10 bg-[#1B1E23] shadow-[0_24px_60px_-10px_rgba(0,0,0,.9)] animate-[sheetUp_.2s_ease-out]`}
      >
        {(title || closeButton) && (
          <div className="flex items-start gap-3 px-5 pt-5 pb-1">
            {icon && (
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                <Icon name={icon} size={20} />
              </span>
            )}
            <div className="flex-1 min-w-0">
              {title && <div className="text-lg font-semibold leading-tight">{title}</div>}
              {sub && <div className="text-xs text-white/50 mt-1">{sub}</div>}
            </div>
            {closeButton && <IconButton icon="x" label="Close" onClick={onClose} className="-mr-1.5 -mt-1" />}
          </div>
        )}
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 pt-1 flex gap-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Charts (Recharts styling shared with Trends)
// ---------------------------------------------------------------------------

export const CHART = {
  red: '#C8202F', // single money series
  green: '#1FAE74', // profit
  blue: '#338ced', // two-series comparison A
  orange: '#e76624', // two-series comparison B
  gray: '#6b7280', // previous period / muted
  grid: 'rgba(255,255,255,0.06)',
  axis: 'rgba(255,255,255,0.4)',
};

/** Spread onto <Tooltip {...chartTip} />. Same as Trends' `tip`. */
export const chartTip = {
  contentStyle: {
    background: '#1B1E23',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 12,
    color: '#EDEEF0',
    fontSize: 12,
    boxShadow: '0 12px 32px -8px rgba(0,0,0,.7)',
    padding: '8px 12px',
  },
  labelStyle: { color: 'rgba(255,255,255,0.6)', fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: '#EDEEF0', padding: 0 },
  cursor: { stroke: 'rgba(255,255,255,0.25)', strokeWidth: 1 },
};
/** Tooltip cursor for bar charts (soft band instead of a line). */
export const barCursor = { fill: 'rgba(255,255,255,0.04)' };
/** Spread onto <XAxis /> / <YAxis />. */
export const axisProps = { tick: { fontSize: 11, fill: 'rgba(255,255,255,0.4)' }, axisLine: false, tickLine: false } as const;

/** Small legend dot + label. */
export function LegendDot({ color, label, dashed }: { color: string; label: React.ReactNode; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-white/50">
      {dashed ? <span className="w-3 border-t border-dashed" style={{ borderColor: color }} /> : <span className="w-2 h-2 rounded-full" style={{ background: color }} />}
      {label}
    </span>
  );
}

/** Sticky toolbar under the app top bar (Trends look). */
export function Toolbar({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2.5 sticky top-[57px] z-20 -mx-4 px-4 md:-mx-1 md:px-1 py-2 bg-[#0E1013]/85 backdrop-blur-md ${className}`}>
      {children}
    </div>
  );
}
