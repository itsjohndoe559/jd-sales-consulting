// Seasonal decorations for the customer /order site, picked by HOLIDAY_THEME
// in lib/orders.ts ('newyear' | 'christmas' | null). Purely visual: no
// pointer events, no layout changes beyond the thin strip under the header
// top and the New Year countdown line.

import { activeTheme } from '@/lib/orders';
import NewYearCountdown from './NewYearCountdown';

// ---------------------------------------------------------------------------
// Pickers used by the layout / header (they choose the right theme's piece)
// ---------------------------------------------------------------------------

/** Thin strip across the very top of the header. */
export function HolidayStrip() {
  const t = activeTheme();
  if (t === 'christmas') return <ChristmasLights />;
  if (t === 'newyear')
    return (
      <>
        <NewYearStars />
        <NewYearCountdown />
      </>
    );
  return null;
}

/** Full-page layer (snow, or fireworks + confetti). */
export function HolidayBackdrop() {
  const t = activeTheme();
  if (t === 'christmas') return <Snowfall />;
  if (t === 'newyear') return <NewYearSky />;
  return null;
}

/** Little hat on the J of the logo. */
export function HolidayHat() {
  const t = activeTheme();
  if (t === 'christmas') return <SantaHat />;
  if (t === 'newyear') return <PartyHat />;
  return null;
}

/** Progress bar fill class. */
export function holidayBarClass() {
  const t = activeTheme();
  return t === 'christmas' ? 'holiday-candy' : t === 'newyear' ? 'ny-gold' : 'bg-jdred';
}

// ---------------------------------------------------------------------------
// New Year
// ---------------------------------------------------------------------------

const NY_COLORS = ['#F5C542', '#FFE9A8', '#E5E7EB', '#C8202F', '#1FAE74', '#7FB2FF'];
const rand = (i: number, n: number) => ((i * 9301 + n * 49297) % 233280) / 233280;

/** Row of twinkling gold + silver stars across the top of the header. */
function NewYearStars() {
  const stars = Array.from({ length: 22 });
  return (
    <div className="relative h-4 overflow-hidden pointer-events-none" aria-hidden="true">
      <div className="absolute inset-x-0 top-0.5 flex justify-between px-2">
        {stars.map((_, i) => {
          const gold = i % 3 !== 1;
          const size = 7 + Math.round(rand(i, 1) * 5);
          return (
            <svg
              key={i}
              viewBox="0 0 10 10"
              width={size}
              height={size}
              className="holiday-bulb"
              style={{
                animationDelay: `${(i * 0.41) % 2}s`,
                marginTop: Math.round(rand(i, 2) * 4),
                filter: `drop-shadow(0 0 3px ${gold ? '#F5C542' : '#E5E7EB'})`,
              }}
            >
              <path d="M5 0 6.2 3.8 10 5 6.2 6.2 5 10 3.8 6.2 0 5 3.8 3.8Z" fill={gold ? '#F5C542' : '#E5E7EB'} />
            </svg>
          );
        })}
      </div>
    </div>
  );
}

/** Fireworks bursting up top + slow confetti over the page. */
function NewYearSky() {
  const bursts = [
    { left: 14, top: 18, size: 90, color: '#F5C542', dur: 6.5, delay: 0.4 },
    { left: 78, top: 12, size: 110, color: '#7FB2FF', dur: 7.5, delay: 2.6 },
    { left: 52, top: 30, size: 80, color: '#FF6B6B', dur: 8.5, delay: 4.8 },
    { left: 30, top: 8, size: 70, color: '#E5E7EB', dur: 9, delay: 6.4 },
    { left: 88, top: 34, size: 75, color: '#3DDC97', dur: 7, delay: 3.7 },
  ];
  const confetti = Array.from({ length: 30 }, (_, i) => ({
    left: rand(i, 1) * 100,
    w: 4 + rand(i, 2) * 4,
    h: 6 + rand(i, 3) * 6,
    duration: 10 + rand(i, 4) * 10,
    delay: -rand(i, 5) * 20,
    drift: (rand(i, 6) - 0.5) * 80,
    spin: (rand(i, 7) > 0.5 ? 1 : -1) * (360 + Math.round(rand(i, 8) * 540)),
    color: NY_COLORS[i % NY_COLORS.length],
    round: i % 4 === 0,
  }));
  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden" aria-hidden="true">
      {bursts.map((b, i) => (
        <div
          key={`b${i}`}
          className="ny-burst absolute"
          style={
            {
              left: `${b.left}%`,
              top: `${b.top}%`,
              '--r': `${b.size / 2}px`,
              '--c': b.color,
              animationDuration: `${b.dur}s`,
              animationDelay: `${b.delay}s`,
            } as React.CSSProperties
          }
        >
          <span className="ny-flash" style={{ animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }} />
          {Array.from({ length: 14 }).map((_, k) => (
            <span
              key={k}
              className="ny-spark"
              style={
                {
                  '--a': `${(360 / 14) * k}deg`,
                  animationDuration: `${b.dur}s`,
                  animationDelay: `${b.delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ))}
      {confetti.map((c, i) => (
        <span
          key={`c${i}`}
          className={`ny-confetti absolute -top-4 ${c.round ? 'rounded-full' : 'rounded-[1px]'}`}
          style={
            {
              left: `${c.left}%`,
              width: c.round ? c.w : c.w,
              height: c.round ? c.w : c.h,
              background: c.color,
              opacity: 0.75,
              animationDuration: `${c.duration}s`,
              animationDelay: `${c.delay}s`,
              '--drift': `${c.drift}px`,
              '--spin': `${c.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Gold party hat that sits on the J of the JD logo. */
function PartyHat() {
  return (
    <svg
      className="absolute -top-[17px] -left-[4px] w-[20px] h-[22px] -rotate-[16deg] pointer-events-none"
      viewBox="0 0 20 22"
      aria-hidden="true"
    >
      <path d="M10 2 18 20H2Z" fill="#F5C542" />
      <path d="M6.6 9.6 14.2 12.4M4.6 14.2 16 18.3" stroke="#C8202F" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M1.5 20.2h17" stroke="#FFE9A8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="10" cy="2.4" r="2.2" fill="#FFFFFF" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Christmas (kept for next year: HOLIDAY_THEME = 'christmas')
// ---------------------------------------------------------------------------

const BULB_COLORS = ['#E53935', '#43A047', '#FDD835', '#1E88E5', '#FB8C00'];

/** A wire of twinkling bulbs across the top of the header. */
function ChristmasLights() {
  const bulbs = Array.from({ length: 28 });
  return (
    <div className="relative h-4 overflow-hidden pointer-events-none" aria-hidden="true">
      <svg className="absolute inset-x-0 top-0 w-full h-3" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 2 Q 2.5 6 5 2 T 10 2 T 15 2 T 20 2 T 25 2 T 30 2 T 35 2 T 40 2 T 45 2 T 50 2 T 55 2 T 60 2 T 65 2 T 70 2 T 75 2 T 80 2 T 85 2 T 90 2 T 95 2 T 100 2" fill="none" stroke="#2E3B2F" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-x-0 top-0 flex justify-between px-1">
        {bulbs.map((_, i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          return (
            <span
              key={i}
              className="holiday-bulb block w-1.5 h-2.5 rounded-full mt-1"
              style={{
                background: color,
                boxShadow: `0 0 6px 1px ${color}`,
                animationDelay: `${(i * 0.37) % 2}s`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Gentle falling snow over the whole page (under the header and pop-ups). */
function Snowfall() {
  // Fixed pseudo-random layout so server and client render the same thing.
  const flakes = Array.from({ length: 36 }, (_, i) => {
    const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280;
    return {
      left: r(1) * 100,
      size: 2 + r(2) * 3,
      duration: 9 + r(3) * 10,
      delay: -r(4) * 19,
      drift: (r(5) - 0.5) * 60,
      opacity: 0.35 + r(6) * 0.45,
    };
  });
  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="holiday-flake absolute -top-3 rounded-full bg-white"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              '--drift': `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Little Santa hat that sits on the J of the JD logo. */
function SantaHat() {
  return (
    <svg
      className="absolute -top-[13px] -left-[7px] w-[26px] h-[20px] -rotate-[18deg] pointer-events-none"
      viewBox="0 0 26 20"
      aria-hidden="true"
    >
      <path d="M3 15 C 6 5, 13 1, 20 5 C 22 7, 23 10, 23 12 L 21 12 C 20 9, 18 8, 16 8 C 13 9, 12 12, 11 15 Z" fill="#D32F2F" />
      <rect x="1.5" y="13.5" width="14" height="4.5" rx="2.25" fill="#FFFFFF" />
      <circle cx="22" cy="13.5" r="2.6" fill="#FFFFFF" />
    </svg>
  );
}
