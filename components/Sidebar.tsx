'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

const NAV = [
  { href: '/', label: 'Dashboard' },
  { href: '/order-adminJD', label: 'Order Admin' },
  { href: '/customer-adminJD', label: 'Customer Admin' },
  { href: '/transactions', label: 'Transactions' },
  { href: '/inventory', label: 'Inventory' },
  { href: '/pnl', label: 'P&L' },
  { href: '/invoices', label: 'Invoices' },
  { href: '/reports', label: 'Reports' },
  { href: '/deductions', label: 'Deductions' },
  { href: '/files', label: 'Files' },
  { href: '/chat', label: 'JD Sales Bot' },
];

export default function Sidebar({
  open,
  onNavigate,
}: {
  open: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <aside
      className={`fixed inset-y-0 left-0 w-64 bg-ink text-white flex flex-col z-50 transform transition-transform duration-200 md:static md:translate-x-0 md:shrink-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="px-5 py-6">
        <div className="text-2xl font-bold leading-none">
          <span className="text-jdred">J</span>
          <span className="text-jdgreen">D</span>
        </div>
        <div className="text-[10px] tracking-wide text-slate mt-1">
          JD SALES &amp; CONSULTING
        </div>
      </div>

      <nav className="flex-1 px-2">
        {NAV.map((item) => {
          const active =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`block px-3 py-2 mb-1 rounded text-sm border-l-2 ${
                active
                  ? 'bg-white/10 border-jdred text-white'
                  : 'border-transparent text-slate hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-2 pb-2">
        <Link
          href="/financials"
          onClick={onNavigate}
          className="block text-center px-3 py-2 rounded text-xs font-bold tracking-widest border border-jdgreen text-jdgreen hover:bg-jdgreen hover:text-white"
        >
          FINANCIALS
        </Link>
      </div>

      <div className="px-5 py-4">
        <button
          onClick={logout}
          className="text-[11px] text-slate hover:text-white"
        >
          Log out
        </button>
      </div>
    </aside>
  );
}
