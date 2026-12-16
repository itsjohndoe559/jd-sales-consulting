'use client';

import { useRef, useState } from 'react';
import { Button, Field, Icon, Input, Notice, Segmented, Switch, Textarea, inputSmCls } from './admin/ui';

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
    <div className="rounded-xl bg-black/20 border border-white/[0.06] p-3 md:p-4 mt-3">
      <div className="text-xs font-semibold text-white/70 mb-3 flex items-center gap-1.5">
        <Icon name="store" size={13} className="text-white/45" />
        Order page
      </div>
      <div className="flex flex-col md:flex-row gap-4 md:gap-5 items-start">
        {/* Photo */}
        <div className="flex md:flex-col items-center md:items-stretch gap-3 shrink-0">
          <div className="w-24 h-24 rounded-xl overflow-hidden bg-black/30 border border-white/[0.08] flex items-center justify-center shrink-0">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt={tagValue || name} className="w-full h-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-1 text-white/30">
                <Icon name="image" size={20} />
                <span className="text-[11px]">No Photo</span>
              </span>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
          <div className="flex flex-col gap-1.5 md:w-24">
            <Button
              size="sm"
              variant="secondary"
              icon="upload"
              onClick={() => fileRef.current?.click()}
              disabled={busy !== ''}
              className="h-9"
            >
              {busy === 'photo' ? 'Uploading...' : image ? 'Change Photo' : 'Add Photo'}
            </Button>
            {image && (
              <Button size="sm" variant="danger" icon="trash" onClick={removePhoto} disabled={busy !== ''} className="h-9">
                Remove
              </Button>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-3.5">
          <div className="rounded-xl border border-white/[0.06] divide-y divide-white/[0.06]">
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="text-sm">Show On /order</span>
              <Switch on={shown} onChange={() => setShown((v) => !v)} label="Show On /order" />
            </div>
            <div className="px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm">Show Under Deals</span>
                <Switch on={isDeal} onChange={() => setIsDeal((v) => !v)} label="Show Under Deals" />
              </div>
              {isDeal && (
                <Field label="Old Price (Shown Crossed Out)" className="mt-2.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={oldPriceValue}
                    onChange={(e) => setOldPriceValue(e.target.value)}
                    placeholder="e.g. 40"
                    className={`${inputSmCls} w-32 tabular`}
                  />
                </Field>
              )}
            </div>
            <div className="px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm">2 For Bundle</span>
                <Switch on={isBundle} onChange={() => setIsBundle((v) => !v)} label="2 For Bundle" />
              </div>
              {isBundle && (
                <Field label="Bundle Price (For 2)" className="mt-2.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={bundleValue}
                    onChange={(e) => setBundleValue(e.target.value)}
                    placeholder="e.g. 40"
                    className={`${inputSmCls} w-32 tabular`}
                  />
                </Field>
              )}
            </div>
          </div>

          <Field label="Order Page Tag">
            <Input value={tagValue} onChange={(e) => setTagValue(e.target.value)} placeholder={name} />
          </Field>

          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-xs font-medium text-white/50">Category</span>
            <Segmented
              size="sm"
              value={cat == null ? '' : String(cat)}
              onChange={(k) => setCat(k ? Number(k) : null)}
              options={[{ key: '', label: 'None' }, ...categories.map((n, i) => ({ key: String(i + 1), label: n }))]}
            />
          </div>

          <Field label="Flavors (One Per Line)">
            <Textarea
              value={flavorText}
              onChange={(e) => setFlavorText(e.target.value)}
              rows={4}
              placeholder={'Black\nWhite\nRed'}
            />
          </Field>

          {err && (
            <Notice tone="red" icon="alert">
              {err}
            </Notice>
          )}

          <div className="flex gap-2">
            <Button variant="primary" size="sm" onClick={saveTag} disabled={busy !== ''} className="h-9">
              {busy === 'tag' ? 'Saving...' : 'Save'}
            </Button>
            <Button variant="ghost" size="sm" onClick={onDone} className="h-9">
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
