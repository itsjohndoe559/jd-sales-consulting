'use client';

import { useRef, useState } from 'react';

/** Shrinks a phone photo to a web-sized square-friendly JPEG before upload. */
async function resizeImage(file: File, max = 1000): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could Not Read That Photo.'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could Not Process Photo.'))), 'image/jpeg', 0.85)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Edit how an inventory item shows on the public /order page: tag + photo. */
export default function OrderPageForm({
  sku,
  name,
  tag,
  imageUrl,
  deal,
  oldPrice,
  bundlePrice,
  showOnOrder,
  category,
  categories,
  flavors,
  onDone,
}: {
  sku: string;
  name: string;
  tag: string | null | undefined;
  imageUrl: string | null | undefined;
  deal: boolean | null | undefined;
  oldPrice: number | null | undefined;
  bundlePrice: number | null | undefined;
  showOnOrder: boolean | null | undefined;
  category: number | null | undefined;
  categories: string[];
  flavors: string | null | undefined;
  onDone: () => void;
}) {
  const [tagValue, setTagValue] = useState(tag ?? '');
  const [image, setImage] = useState(imageUrl ?? null);
  const [isDeal, setIsDeal] = useState(!!deal);
  const [oldPriceValue, setOldPriceValue] = useState(oldPrice != null ? String(oldPrice) : '');
  const [isBundle, setIsBundle] = useState(bundlePrice != null);
  const [bundleValue, setBundleValue] = useState(bundlePrice != null ? String(bundlePrice) : '');
  const [shown, setShown] = useState(showOnOrder !== false);
  const [cat, setCat] = useState<number | null>(category ?? null);
  const [flavorText, setFlavorText] = useState(flavors ?? '');
  const [busy, setBusy] = useState<'' | 'tag' | 'photo'>('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function saveTag() {
    setBusy('tag');
    setErr('');
    const res = await fetch('/api/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku,
        tag: tagValue.trim() || null,
        deal: isDeal,
        old_price: oldPriceValue.trim() === '' ? null : Number(oldPriceValue),
        bundle_price: isBundle && bundleValue.trim() !== '' ? Number(bundleValue) : null,
        show_on_order: shown,
        category: cat,
        flavors: flavorText,
      }),
    });
    setBusy('');
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(d.error ?? 'Could Not Save.');
      return;
    }
    onDone();
  }

  async function upload(file: File) {
    setBusy('photo');
    setErr('');
    try {
      const blob = await resizeImage(file);
      const form = new FormData();
      form.append('sku', sku);
      form.append('file', blob, `${sku}.jpg`);
      const res = await fetch('/api/products/image', { method: 'POST', body: form });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? 'Upload Failed.');
      setImage(d.product.image_url);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removePhoto() {
    if (!window.confirm('Remove This Photo?')) return;
    setBusy('photo');
    const res = await fetch('/api/products/image', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku }),
    });
    setBusy('');
    if (res.ok) setImage(null);
    else setErr('Could Not Remove Photo.');
  }

  return (
    <div className="bg-paper rounded p-3 mt-2 flex flex-wrap gap-4 items-start">
      <div className="w-24 shrink-0">
        <div className="w-24 h-24 rounded-lg overflow-hidden bg-ink border border-line flex items-center justify-center">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={tagValue || name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-xs text-slate">No Photo</span>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy !== ''}
          className="text-xs text-jdred underline mt-1.5 block"
        >
          {busy === 'photo' ? 'Uploading...' : image ? 'Change Photo' : 'Add Photo'}
        </button>
        {image && (
          <button onClick={removePhoto} disabled={busy !== ''} className="text-xs text-slate underline mt-1 block">
            Remove
          </button>
        )}
      </div>
      <div className="flex-1 min-w-[180px]">
        <label className="flex items-center gap-2 mb-3 text-sm cursor-pointer">
          <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />
          Show On /order
        </label>
        <div className="text-xs text-slate mb-1">Order Page Tag</div>
        <input
          value={tagValue}
          onChange={(e) => setTagValue(e.target.value)}
          placeholder={name}
          className="w-full border border-line rounded px-2 py-1"
        />
        <label className="flex items-center gap-2 mt-2 text-sm cursor-pointer">
          <input type="checkbox" checked={isDeal} onChange={(e) => setIsDeal(e.target.checked)} />
          Show Under Deals
        </label>
        {isDeal && (
          <div className="mt-2">
            <div className="text-xs text-slate mb-1">Old Price (Shown Crossed Out)</div>
            <input
              type="number"
              inputMode="decimal"
              value={oldPriceValue}
              onChange={(e) => setOldPriceValue(e.target.value)}
              placeholder="e.g. 40"
              className="w-28 border border-line rounded px-2 py-1 tabular"
            />
          </div>
        )}
        <label className="flex items-center gap-2 mt-2 text-sm cursor-pointer">
          <input type="checkbox" checked={isBundle} onChange={(e) => setIsBundle(e.target.checked)} />
          2 For Bundle
        </label>
        {isBundle && (
          <div className="mt-2">
            <div className="text-xs text-slate mb-1">Bundle Price (For 2)</div>
            <input
              type="number"
              inputMode="decimal"
              value={bundleValue}
              onChange={(e) => setBundleValue(e.target.value)}
              placeholder="e.g. 40"
              className="w-28 border border-line rounded px-2 py-1 tabular"
            />
          </div>
        )}
        <div className="mt-3">
          <div className="text-xs text-slate mb-1">Category</div>
          <select
            value={cat ?? ''}
            onChange={(e) => setCat(e.target.value ? Number(e.target.value) : null)}
            className="border border-line rounded px-2 py-1 text-sm"
          >
            <option value="">None</option>
            {categories.map((n, i) => (
              <option key={i} value={i + 1}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3">
          <div className="text-xs text-slate mb-1">Flavors (One Per Line)</div>
          <textarea
            value={flavorText}
            onChange={(e) => setFlavorText(e.target.value)}
            rows={4}
            placeholder={'Black\nWhite\nRed'}
            className="w-full border border-line rounded px-2 py-1 text-sm"
          />
        </div>
        <div className="flex gap-2 mt-3">
          <button
            onClick={saveTag}
            disabled={busy !== ''}
            className="bg-jdred text-white rounded px-3 py-1.5 text-sm"
          >
            {busy === 'tag' ? 'Saving...' : 'Save'}
          </button>
          <button onClick={onDone} className="text-sm text-slate px-2">
            Close
          </button>
        </div>
        {err && <div className="text-xs text-jdred mt-2">{err}</div>}
      </div>
    </div>
  );
}
