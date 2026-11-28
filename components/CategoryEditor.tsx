'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** Top-of-Inventory editor for the 3 category filter names on /order. */
export default function CategoryEditor({ names }: { names: string[] }) {
  const router = useRouter();
  const [values, setValues] = useState(names);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const dirty = values.some((v, i) => v.trim() !== names[i]);

  async function save() {
    setSaving(true);
    setMsg('');
    const res = await fetch('/api/order-categories', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: values }),
    });
    setSaving(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(d.error ?? 'Could Not Save.');
      return;
    }
    setValues(d.names);
    setMsg('Saved');
    router.refresh();
  }

  return (
    <div className="card p-4 mb-6">
      <div className="text-[11px] tracking-wide text-slate uppercase mb-2">Order Page Categories</div>
      <div className="flex flex-wrap items-end gap-2">
        {values.map((v, i) => (
          <input
            key={i}
            value={v}
            maxLength={30}
            onChange={(e) => setValues((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
            aria-label={`Category ${i + 1} Name`}
            className="flex-1 min-w-[120px] border border-line rounded px-2 py-1.5 text-sm"
          />
        ))}
        <button
          onClick={save}
          disabled={saving || !dirty}
          className="bg-jdred text-white rounded px-4 py-1.5 text-sm disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      {msg && <div className={`text-xs mt-2 ${msg === 'Saved' ? 'text-jdgreen' : 'text-jdred'}`}>{msg}</div>}
    </div>
  );
}
