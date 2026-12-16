'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import SearchBar from './SearchBar';
import { shortDate } from '@/lib/format';
import FilterChips from './FilterChips';
import UploadFileModal from './UploadFileModal';
import type { BusinessFile, FileCategory } from '@/lib/types';
import { EmptyState, Icon, IconButton, PageHeader, Panel, StatPill, type IconName, type Tone } from './admin/ui';

const CATEGORIES: FileCategory[] = ['Paperwork', 'Invoice', 'Receipt', 'Bank Info', 'Other'];

function fileIcon(mime: string | null): { icon: IconName; cls: string } {
  if (mime?.startsWith('image/')) return { icon: 'image', cls: 'bg-[#338ced]/12 text-[#6cb0ff]' };
  if (mime === 'application/pdf') return { icon: 'file', cls: 'bg-jdred/12 text-[#ff6b6b]' };
  return { icon: 'note', cls: 'bg-white/[0.06] text-white/60' };
}

function categoryTone(c: string): Tone {
  if (c === 'Invoice') return 'blue';
  if (c === 'Receipt') return 'green';
  if (c === 'Bank Info') return 'purple';
  if (c === 'Paperwork') return 'amber';
  return 'gray';
}

function formatSize(bytes: number | null) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FilesClient({ files }: { files: BusinessFile[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [categories, setCategories] = useState<string[]>(() =>
    (searchParams.get('category') ?? '').split(',').filter(Boolean)
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (categories.length) params.set('category', categories.join(','));
    const qs = params.toString();
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
  }, [search, categories, pathname]);

  function toggleCategory(c: string) {
    setCategories((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  function clearAll() {
    setSearch('');
    setCategories([]);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      if (categories.length > 0 && !categories.includes(f.category)) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, search, categories]);

  async function view(f: BusinessFile) {
    // Open the tab synchronously, in direct response to the tap - if we
    // wait for the fetch first, mobile browsers no longer treat the
    // window.open() as user-initiated and silently block it (no error,
    // it just does nothing, which is exactly what was happening here).
    const newTab = window.open('', '_blank', 'noopener,noreferrer');
    setBusyId(f.id);
    const res = await fetch(`/api/files/${f.id}`);
    setBusyId(null);
    if (res.ok) {
      const data = await res.json();
      if (newTab) {
        newTab.location.href = data.url;
      } else {
        // Pop-up was blocked outright (e.g. browser setting) - fall back
        // to navigating the current tab instead of doing nothing.
        window.location.href = data.url;
      }
    } else {
      newTab?.close();
      alert('Could not open that file. Try again.');
    }
  }

  async function remove(f: BusinessFile) {
    if (!confirm(`Delete "${f.name}"? This can't be undone.`)) return;
    setBusyId(f.id);
    const res = await fetch(`/api/files/${f.id}`, { method: 'DELETE' });
    setBusyId(null);
    if (res.ok) {
      router.refresh();
    } else {
      alert('Could not delete that file. Try again.');
    }
  }

  const activeFilterCount = (search ? 1 : 0) + categories.length;

  return (
    <div>
      <PageHeader
        title="Files"
        sub="Business paperwork, invoices, receipts, and bank info - accessible from anywhere"
        right={<UploadFileModal />}
      />

      <div className="flex flex-col gap-3 mb-4">
        <SearchBar value={search} onChange={setSearch} placeholder="Search file name..." />
        <div className="flex justify-between items-center gap-3">
          <div className="min-w-0">
            <FilterChips options={CATEGORIES} selected={categories} onToggle={toggleCategory} />
          </div>
          {activeFilterCount > 0 && (
            <button
              onClick={clearAll}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg px-2 h-8 text-xs font-semibold text-white/55 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Icon name="x" size={13} />
              Clear all ({activeFilterCount})
            </button>
          )}
        </div>
      </div>

      <Panel pad={false} className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.06] text-[11px] font-medium text-white/40">
          <span>
            {filtered.length} {filtered.length === 1 ? 'file' : 'files'}
          </span>
          <span className="hidden md:block">Actions</span>
        </div>
        {filtered.length === 0 && (
          <EmptyState icon="folder" title="No files match these filters." />
        )}
        {filtered.map((f) => {
          const ic = fileIcon(f.mime_type);
          const size = formatSize(f.size_bytes);
          const busy = busyId === f.id;
          return (
            <div
              key={f.id}
              className={`flex items-center justify-between gap-3 px-4 md:px-5 py-3 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.025] transition-colors ${
                busy ? 'opacity-60' : ''
              }`}
            >
              <button
                onClick={() => view(f)}
                disabled={busy}
                className="flex items-center gap-3 min-w-0 text-left"
              >
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${ic.cls}`}>
                  <Icon name={ic.icon} size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium truncate">{f.name}</span>
                  <span className="flex items-center gap-2 flex-wrap mt-1 text-xs text-white/45">
                    <StatPill tone={categoryTone(f.category)}>{f.category}</StatPill>
                    <span className="tabular">{shortDate(f.uploaded_at)}</span>
                    {size && <span className="tabular">{size}</span>}
                  </span>
                </span>
              </button>
              <div className="flex items-center gap-0.5 shrink-0">
                <IconButton icon="external" label="View" size={36} onClick={() => view(f)} disabled={busy} />
                <IconButton icon="trash" label="Delete" tone="danger" size={36} onClick={() => remove(f)} disabled={busy} />
              </div>
            </div>
          );
        })}
      </Panel>
    </div>
  );
}
