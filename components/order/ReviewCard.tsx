'use client';

import { useState } from 'react';

export type ReviewView = { rating: number; feedback: string | null; createdAt: string };

function Star({ filled, size = 34 }: { filled: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"
        fill={filled ? '#F2A93B' : 'none'}
        stroke={filled ? '#F2A93B' : '#5A616B'}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${rating} Out Of 5 Stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} filled={n <= rating} size={size} />
      ))}
    </span>
  );
}

/** "How Was Your Order?" - 1-5 stars + optional feedback, once delivered. */
export default function ReviewCard({
  token,
  review,
  onSaved,
}: {
  token: string;
  review: ReviewView | null;
  onSaved: (r: ReviewView) => void;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (review) {
    return (
      <section className="card p-5 text-center">
        <div className="text-sm font-extrabold tracking-widest text-jdgreen">THANKS FOR THE FEEDBACK!</div>
        <div className="mt-2 flex justify-center">
          <Stars rating={review.rating} size={26} />
        </div>
        {review.feedback && <p className="mt-2 text-sm text-slate italic">&ldquo;{review.feedback}&rdquo;</p>}
      </section>
    );
  }

  async function submit() {
    if (!rating || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/order/${token}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, feedback }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.review) throw new Error(data.error ?? 'Could Not Save Your Review. Try Again.');
      onSaved(data.review);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = hover || rating;
  return (
    <section className="card p-5">
      <div className="text-center">
        <div className="text-lg font-bold">How Was Your Order?</div>
        <div className="mt-3 flex justify-center gap-1.5" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} Star${n === 1 ? '' : 's'}`}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="active:scale-90 transition-transform"
            >
              <Star filled={n <= shown} />
            </button>
          ))}
        </div>
      </div>
      <label className="block mt-4">
        <span className="text-[11px] text-slate tracking-wide">APP / DELIVERY FEEDBACK (OPTIONAL)</span>
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="Tell Us How We Did..."
          className="mt-1 w-full bg-paper border border-line rounded-lg px-3 py-3 text-base focus:outline-none focus:border-slate"
        />
      </label>
      {error && <p className="text-sm text-jdred text-center mt-2">{error}</p>}
      <button
        onClick={submit}
        disabled={!rating || busy}
        className="mt-3 w-full bg-jdred text-white rounded-full py-3 font-extrabold tracking-widest disabled:opacity-40"
      >
        {busy ? 'SENDING...' : 'SUBMIT'}
      </button>
    </section>
  );
}
