'use client';

import { SearchInput } from './admin/ui';

export default function SearchBar({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return <SearchInput value={value} onChange={onChange} placeholder={placeholder ?? 'Search...'} className="flex-1 min-w-[160px]" />;
}
