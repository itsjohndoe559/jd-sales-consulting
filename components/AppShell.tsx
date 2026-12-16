'use client';

import { useState } from 'react';
import Sidebar, { JdMark } from './Sidebar';
import { useAddSale } from './AddSaleContext';
import { Icon } from './admin/ui';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { setOpen: setAddSaleOpen } = useAddSale();

  return (
    <div className="md:flex min-h-screen">
      {/* Overlay behind the mobile drawer */}
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden animate-[fadeIn_.15s_ease-out]"
        />
      )}

      <Sidebar open={open} onNavigate={() => setOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky top bar (57px tall - sticky toolbars sit right under it).
            Hamburger + logo are mobile-only; Add Sale shows on every size. */}
        <div className="h-[57px] flex items-center justify-between md:justify-end gap-3 px-4 md:px-8 border-b border-white/[0.06] bg-[#0E1013]/85 backdrop-blur-md sticky top-0 z-30">
          <div className="md:hidden flex items-center gap-2.5">
            <button
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              className="w-9 h-9 -ml-1.5 rounded-lg flex items-center justify-center text-white/80 hover:bg-white/[0.06]"
            >
              <Icon name="menu" size={20} />
            </button>
            <JdMark size={30} />
          </div>
          <button
            onClick={() => setAddSaleOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 bg-jdred text-white rounded-xl pl-3 pr-3.5 text-sm font-semibold shadow-[0_1px_2px_rgba(0,0,0,.4)] hover:brightness-110 transition-all"
          >
            <Icon name="plus" size={16} strokeWidth={2.5} />
            Add Sale
          </button>
        </div>

        <main className="flex-1 px-4 pt-5 pb-10 md:p-8 min-w-0">{children}</main>
      </div>
    </div>
  );
}
