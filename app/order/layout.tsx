import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Order Delivery | JD Sales',
  description: 'Order from JD Sales and get it delivered in Visalia and nearby cities.',
};

export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-ink">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="text-2xl font-bold leading-none">
            <span className="text-jdred">J</span>
            <span className="text-jdgreen">D</span>
          </div>
          <div className="text-[11px] tracking-wide text-slate">JD SALES &amp; CONSULTING</div>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-6 pb-32">{children}</main>
    </div>
  );
}
