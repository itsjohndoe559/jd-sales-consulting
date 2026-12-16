'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Icon, type IconName } from './admin/ui';

const NAV: { section: string; items: { href: string; label: string; icon: IconName }[] }[] = [
  { section: '', items: [{ href: '/', label: 'Dashboard', icon: 'home' }] },
  {
    section: 'Orders',
    items: [
      { href: '/order-adminJD', label: 'Order Admin', icon: 'bag' },
      { href: '/customer-adminJD', label: 'Customer Admin', icon: 'users' },
    ],
  },
  {
    section: 'Business',
    items: [
      { href: '/transactions', label: 'Transactions', icon: 'receipt' },
      { href: '/inventory', label: 'Inventory', icon: 'box' },
      { href: '/pnl', label: 'P&L', icon: 'chart' },
      { href: '/invoices', label: 'Invoices', icon: 'file' },
      { href: '/reports', label: 'Reports', icon: 'layers' },
      { href: '/deductions', label: 'Deductions', icon: 'percent' },
    ],
  },
  {
    section: 'Tools',
    items: [
      { href: '/files', label: 'Files', icon: 'folder' },
      { href: '/chat', label: 'JD Sales Bot', icon: 'bot' },
    ],
  },
];

export function JdMark({ size = 34 }: { size?: number }) {
  return (
    <span
      className="rounded-xl bg-gradient-to-br from-white/[0.10] to-white/[0.02] border border-white/[0.08] flex items-center justify-center font-extrabold tracking-tight shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,.06)]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }}
    >
      <span className="text-jdred">J</span>
      <span className="text-jdgreen">D</span>
    </span>
  );
}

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
      className={`fixed inset-y-0 left-0 w-[260px] md:w-60 bg-[#0B0D10] border-r border-white/[0.06] text-white flex flex-col z-50 transform transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 md:shrink-0 ${
        open ? 'translate-x-0 shadow-[0_0_60px_rgba(0,0,0,.8)]' : '-translate-x-full'
      }`}
    >
      <div className="px-4 pt-5 pb-4 flex items-center gap-3">
        <JdMark />
        <div className="min-w-0">
          <div className="text-sm font-semibold leading-tight">JD Sales</div>
          <div className="text-[11px] text-white/40 leading-tight mt-0.5">&amp; Consulting</div>
        </div>
      </div>

      <nav className="flex-1 px-3 overflow-y-auto no-scrollbar">
        {NAV.map((group) => (
          <div key={group.section || 'top'} className="mb-3">
            {group.section && <div className="px-2.5 pt-2 pb-1.5 text-[11px] font-medium text-white/30">{group.section}</div>}
            {group.items.map((item) => {
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center gap-2.5 px-2.5 py-2 mb-0.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                    active ? 'bg-white/[0.07] text-white' : 'text-white/55 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-jdred" />}
                  <Icon name={item.icon} size={16} className={active ? 'text-white' : 'text-white/45'} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="px-3 pb-3 pt-2 border-t border-white/[0.06]">
        <Link
          href="/financials"
          onClick={onNavigate}
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-jdgreen/30 bg-jdgreen/[0.08] text-[#3ddc97] text-[13px] font-semibold hover:bg-jdgreen/15 transition-colors"
        >
          <Icon name="wallet" size={16} />
          <span className="flex-1">Financials</span>
          <Icon name="chevronRight" size={14} className="opacity-60" />
        </Link>
        <button
          onClick={logout}
          className="mt-1.5 w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-white/45 hover:text-white hover:bg-white/[0.04] transition-colors"
        >
          <Icon name="logout" size={15} />
          Log out
        </button>
      </div>
    </aside>
  );
}
