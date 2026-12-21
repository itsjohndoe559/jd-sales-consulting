// Order ETA for the customer's status page (/order/<token>). Only once the
// order is ACCEPTED. Deliberately padded - it's a promise Johnny can beat.
//
// Line position = orders Johnny accepted before this one that weren't yet
// delivered (or cancelled) when this one was accepted. Worked out from
// timestamps, so the target time never jumps around while the page polls.
//   1st in line -> 30 min, 2nd -> 45 min, 3rd -> 1 hr 15 min, then +30 min each.
// Farther cities add drive time on top (by delivery fee tier).

import { DELIVERY_AREAS } from './orders';

export const ETA_STEPS_MIN = [30, 45, 75]; // 1st, 2nd, 3rd in line
export const ETA_EACH_AFTER_MIN = 30; // every order beyond the 3rd
export const ETA_QUEUE_WINDOW_HOURS = 12; // ignore anything accepted longer ago than this

/** Extra drive minutes by delivery fee (free = in town). */
function driveExtra(city: string) {
  const fee = DELIVERY_AREAS.find((a) => a.city === city)?.fee ?? 0;
  return fee >= 20 ? 20 : fee >= 10 ? 10 : fee >= 5 ? 5 : 0;
}

export function etaMinutes(ahead: number, city: string) {
  const base =
    ahead < ETA_STEPS_MIN.length
      ? ETA_STEPS_MIN[ahead]
      : ETA_STEPS_MIN[ETA_STEPS_MIN.length - 1] + ETA_EACH_AFTER_MIN * (ahead - ETA_STEPS_MIN.length + 1);
  return base + driveExtra(city);
}

type QueueRow = { accepted_at: string | null; delivered_at: string | null; cancelled_at: string | null };

/** How many orders were still ahead of this one at the moment it was accepted. */
export function ordersAhead(acceptedAt: string, others: QueueRow[]) {
  const mine = new Date(acceptedAt).getTime();
  const windowStart = mine - ETA_QUEUE_WINDOW_HOURS * 3_600_000;
  return others.filter((o) => {
    if (!o.accepted_at) return false;
    const a = new Date(o.accepted_at).getTime();
    if (a >= mine || a < windowStart) return false;
    const done = [o.delivered_at, o.cancelled_at].filter(Boolean).map((t) => new Date(t as string).getTime());
    return done.every((t) => t > mine);
  }).length;
}

// ---------------------------------------------------------------------------
// Once ON THE WAY: switch to Johnny's real drive time.
// ETA = on-the-way time + his average On The Way -> Delivered time (same
// city if there are enough runs there, else every city), + a small buffer,
// rounded up to 5 minutes. Too little history = keep the queue estimate.
// ---------------------------------------------------------------------------

export const DRIVE_LOOKBACK_DAYS = 60;
export const DRIVE_MIN_SAMPLES = 5; // need this many delivered runs to trust an average
export const DRIVE_BUFFER_MIN = 10; // padding on top of the average
const DRIVE_VALID_MIN = [2, 180]; // ignore taps that weren't real drives (instant, or forgotten for hours)

export type DriveSample = { city: string; on_the_way_at: string | null; delivered_at: string | null };

function driveMinutes(rows: DriveSample[]) {
  return rows
    .map((r) => (r.on_the_way_at && r.delivered_at ? (new Date(r.delivered_at).getTime() - new Date(r.on_the_way_at).getTime()) / 60_000 : NaN))
    .filter((m) => m >= DRIVE_VALID_MIN[0] && m <= DRIVE_VALID_MIN[1]);
}

/** Minutes from On The Way to the padded ETA, or null if there isn't enough history yet. */
export function onTheWayMinutes(samples: DriveSample[], city: string): number | null {
  const sameCity = driveMinutes(samples.filter((s) => s.city === city));
  const all = driveMinutes(samples);
  const use = sameCity.length >= DRIVE_MIN_SAMPLES ? sameCity : all.length >= DRIVE_MIN_SAMPLES ? all : null;
  if (!use) return null;
  const avg = use.reduce((s, m) => s + m, 0) / use.length;
  return Math.ceil((avg + DRIVE_BUFFER_MIN) / 5) * 5;
}
