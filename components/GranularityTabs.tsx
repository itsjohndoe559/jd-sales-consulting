'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Segmented } from './admin/ui';

const OPTIONS: { key: string; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
];

export default function GranularityTabs({
  paramName,
  value,
}: {
  paramName: string;
  value: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function select(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set(paramName, next);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return <Segmented size="sm" options={OPTIONS} value={value} onChange={select} />;
}
