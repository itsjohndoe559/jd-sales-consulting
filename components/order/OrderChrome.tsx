// Shared header + progress bar for the customer /order screens.

import { HOLIDAY_THEME } from '@/lib/orders';
import { ChristmasLights, SantaHat } from './Holiday';

// Menu -> Contact (address etc.) -> Payment -> Delivery (the order status page).
export const ORDER_STEPS = ['Menu', 'Contact', 'Payment', 'Delivery'] as const;

export function OrderHeader({ right, center }: { right?: React.ReactNode; center?: React.ReactNode }) {
  return (
    <>
    <ChristmasLights />
    <div className="relative max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
      {center && <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">{center}</div>}
      <div className="relative text-2xl font-bold leading-none" aria-label="JD">
        <SantaHat />
        <span className="text-jdred">J</span>
        <span className="text-jdgreen">D</span>
      </div>
      {right}
    </div>
    </>
  );
}

/**
 * `step` is 0-based. The current segment is half full, or all the way when
 * `currentDone` (e.g. address complete, payment picked). `full` fills it all.
 */
export function ProgressBar({ step, currentDone, full }: { step: number; currentDone?: boolean; full?: boolean }) {
  return (
    <div className="max-w-2xl mx-auto px-4 pb-3">
      <div className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={ORDER_STEPS.length} aria-valuenow={step + 1}>
        {ORDER_STEPS.map((label, i) => (
          <div key={label} className="flex-1">
            <div className="h-1.5 rounded-full bg-line overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${HOLIDAY_THEME ? 'holiday-candy' : 'bg-jdred'}`}
                style={{ width: full || i < step || (i === step && currentDone) ? '100%' : i === step ? '50%' : '0%' }}
              />
            </div>
            <div
              className={`text-[10px] tracking-wider min-[380px]:tracking-widest mt-1.5 ${
                full || i <= step ? 'text-white' : 'text-slate'
              }`}
            >
              {label.toUpperCase()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CartIcon({ count, size = 22 }: { count: number; size?: number }) {
  return (
    <span className="relative inline-flex">
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
        <circle cx="9.5" cy="20" r="1.3" />
        <circle cx="17.5" cy="20" r="1.3" />
      </svg>
      {count > 0 && (
        <span className="absolute -top-2 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-jdred text-white text-[10px] font-bold flex items-center justify-center">
          {count}
        </span>
      )}
    </span>
  );
}
