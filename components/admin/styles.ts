// Plain style constants for the admin kit. NOT a client module, so server
// components (app/**/page.tsx) can import these strings/objects directly.
// (Importing a constant from the 'use client' ui.tsx into a server file gives
// a client reference, not the value - it renders as "[object Object]".)
// ui.tsx re-exports everything here, so client files can keep importing from it.

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'white';

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-jdred text-white hover:brightness-110 shadow-[0_1px_2px_rgba(0,0,0,.4)]',
  secondary: 'border border-white/10 bg-white/[0.03] text-white/85 hover:bg-white/[0.07] hover:text-white',
  ghost: 'text-white/60 hover:text-white hover:bg-white/[0.06]',
  danger: 'bg-jdred/15 text-[#ff6b6b] hover:bg-jdred/25',
  success: 'bg-jdgreen text-white hover:brightness-110 shadow-[0_1px_2px_rgba(0,0,0,.4)]',
  white: 'bg-white text-ink hover:bg-white/90 shadow-[0_1px_2px_rgba(0,0,0,.4)]',
};
export const BTN_SIZE = {
  xs: 'h-7 px-2.5 text-xs gap-1 rounded-lg',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
};

/** Class string for a button look (use on <a>/<Link> or a <label> that should look like a button). */
export function btnCls(variant: ButtonVariant = 'secondary', size: keyof typeof BTN_SIZE = 'md', extra = '') {
  return `inline-flex items-center justify-center font-semibold whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:brightness-100 ${BTN_VARIANT[variant]} ${BTN_SIZE[size]} ${extra}`;
}

/** Dark input look. Works on <input>, <select>, <textarea>. */
export const inputCls =
  'w-full bg-black/25 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 focus:bg-black/35 transition-colors disabled:opacity-50';
/** Smaller inline-edit input (table cells). */
export const inputSmCls =
  'bg-black/25 border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 transition-colors disabled:opacity-50';

/** <table> class. */
export const tableCls = 'w-full text-sm border-collapse';
/** <th> class (header row). */
export const thCls = 'px-4 py-3 text-left text-[11px] font-medium text-white/40 whitespace-nowrap border-b border-white/[0.06] first:pl-5 last:pr-5';
/** <td> class. */
export const tdCls = 'px-4 py-3 align-middle first:pl-5 last:pr-5';
/** <tr> class for body rows. */
export const trCls = 'border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors';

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
