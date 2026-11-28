import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Order Delivery | JD Sales',
  description: 'Order From JD Sales For Delivery.',
};

export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen">{children}</div>;
}
