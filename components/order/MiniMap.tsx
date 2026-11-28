'use client';

import { useEffect, useState } from 'react';

/**
 * Small, non-interactive map preview of the delivery address (Google Maps
 * embed - no API key needed). Debounced so it doesn't reload on every
 * keystroke, and darkened to match the site.
 */
export default function MiniMap({ query, zoom }: { query: string; zoom: number }) {
  const [shown, setShown] = useState({ query, zoom });

  useEffect(() => {
    const t = setTimeout(() => setShown({ query, zoom }), 700);
    return () => clearTimeout(t);
  }, [query, zoom]);

  const src = `https://maps.google.com/maps?q=${encodeURIComponent(shown.query)}&z=${shown.zoom}&output=embed`;

  return (
    <div className="relative h-44 rounded-card overflow-hidden border border-line bg-paper">
      <iframe
        key={src}
        title="Delivery Map"
        src={src}
        referrerPolicy="no-referrer-when-downgrade"
        // Oversized and shifted up so Google's address card (top-left) and
        // map controls (bottom) fall outside the visible box, while the pin
        // stays centered: 150px hidden above, 150px hidden below.
        className="absolute left-0 top-[-150px] w-full h-[calc(100%+300px)] pointer-events-none"
        style={{ border: 0, filter: 'invert(0.9) hue-rotate(180deg) brightness(0.95) contrast(0.9)' }}
        tabIndex={-1}
        aria-hidden="true"
      />
      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-ink/90 to-transparent pointer-events-none" />
    </div>
  );
}
