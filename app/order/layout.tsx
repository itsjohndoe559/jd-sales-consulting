import type { Metadata, Viewport } from 'next';
import { HolidayBackdrop } from '@/components/order/Holiday';

export const metadata: Metadata = {
  title: 'Order Delivery | JD Sales',
  description: 'Order From JD Sales For Delivery.',
};

// Draw edge to edge on notched iPhones; the bottom bars pad themselves with
// env(safe-area-inset-*) so nothing sits under the home bar.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <HolidayBackdrop />
      {children}
    </div>
  );
}
