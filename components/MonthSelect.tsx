'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { last12Months } from '@/lib/analytics';
import { Icon, Select } from './admin/ui';

export default function MonthSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const months = last12Months();

  function onChange(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('month', next);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="relative">
      <Icon name="calendar" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="!w-auto pl-9 !py-2 font-medium">
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
