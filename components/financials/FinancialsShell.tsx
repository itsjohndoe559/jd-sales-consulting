'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Week } from '@/lib/financials';
import { JdMark } from '../Sidebar';
import { Icon, Select, type IconName } from '../admin/ui';

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: '/financials', label: 'Dashboard', icon: 'home' },
  { href: '/financials/ledger', label: 'Ledger', icon: 'bank' },
  { href: '/financials/deductions', label: 'Deductions', icon: 'percent' },
];

export default function FinancialsShell({
  weeks,
  children,
}: {
  weeks: Week[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const activeWeek = pathname.startsWith('/financials/week/')
    ? pathname.split('/')[3]
    : '';

  return (
    <div className="md:flex min-h-screen">
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden animate-[fadeIn_.15s_ease-out]"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 w-[260px] md:w-60 bg-[#0B0D10] border-r border-white/[0.06] text-white flex flex-col z-50 transform transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 md:shrink-0 ${
          open ? 'translate-x-0 shadow-[0_0_60px_rgba(0,0,0,.8)]' : '-translate-x-full'
        }`}
      >
        <div className="px-4 pt-5 pb-4 flex items-center gap-3">
          <JdMark />
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-tight">Financials</div>
            <div className="text-[11px] text-white/40 leading-tight mt-0.5">JD Sales books</div>
          </div>
        </div>

        <nav className="flex-1 px-3 overflow-y-auto no-scrollbar">
          {NAV.map((item) => {
            const active =
              item.href === '/financials' ? pathname === '/financials' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-2.5 px-2.5 py-2 mb-0.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                  active ? 'bg-white/[0.07] text-white' : 'text-white/55 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-jdgreen" />}
                <Icon name={item.icon} size={16} className={active ? 'text-white' : 'text-white/45'} />
                {item.label}
              </Link>
            );
          })}

          <div className="px-1 mt-5">
            <div className="px-1.5 pb-1.5 text-[11px] font-medium text-white/30 flex items-center gap-1.5">
              <Icon name="calendar" size={12} /> Week
            </div>
            <Select
              small
              value={activeWeek}
              onChange={(e) => {
                if (!e.target.value) return;
                setOpen(false);
                router.push(`/financials/week/${e.target.value}`);
              }}
              className={`w-full ${activeWeek ? '!border-jdgreen/50 text-white' : 'text-white/60'}`}
            >
              <option value="">Choose a week</option>
              {[...weeks].reverse().map((w) => (
                <option key={w.start} value={w.start}>
                  {w.label}
                </option>
              ))}
            </Select>
          </div>
        </nav>

        <div className="px-3 pb-3 pt-2 border-t border-white/[0.06]">
          <Link
            href="/"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-white/50 hover:text-white hover:bg-white/[0.04] transition-colors"
          >
            <Icon name="arrowLeft" size={15} />
            Back to site
          </Link>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="md:hidden h-[57px] flex items-center gap-2.5 px-4 border-b border-white/[0.06] bg-[#0E1013]/85 backdrop-blur-md sticky top-0 z-30">
          <button
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="w-9 h-9 -ml-1.5 rounded-lg flex items-center justify-center text-white/80 hover:bg-white/[0.06]"
          >
            <Icon name="menu" size={20} />
          </button>
          <JdMark size={30} />
          <div className="text-sm font-semibold">Financials</div>
        </div>
        <main className="flex-1 px-4 pt-5 pb-10 md:p-8 min-w-0">{children}</main>
      </div>
    </div>
  );
}
