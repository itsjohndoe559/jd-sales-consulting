'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/format';
import type { Product } from '@/lib/types';
import OrderPageForm from './OrderPageForm';

type Row = Product & { onHand: number };

function StockForm({
  sku,
  onSave,
  onCancel,
  saving,
}: {
  sku: string;
  onSave: (qty: string, unitCost: string, note: string) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [note, setNote] = useState('');

  return (
    <div className="bg-paper rounded p-3 mt-2">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <div className="text-xs text-slate mb-1">Qty in</div>
          <input
            type="number"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-20 border border-line rounded px-2 py-1"
          />
        </div>
        <div>
          <div className="text-xs text-slate mb-1">Unit cost</div>
          <input
            type="number"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            className="w-24 border border-line rounded px-2 py-1"
          />
        </div>
        <div className="flex-1 min-w-[120px]">
          <div className="text-xs text-slate mb-1">Supplier note</div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full border border-line rounded px-2 py-1"
          />
        </div>
      </div>
      <div className="flex gap-2 mt-2">
        <button
          onClick={() => onSave(qty, unitCost, note)}
          disabled={saving}
          className="bg-jdred text-white rounded px-3 py-1.5 text-sm"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
        <button onClick={onCancel} className="text-sm text-slate px-2">
          Cancel
        </button>
      </div>
    </div>
  );
}

function EditInfoForm({
  sku,
  name,
  onSave,
  onCancel,
  saving,
}: {
  sku: string;
  name: string;
  onSave: (newSku: string, newName: string) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [skuValue, setSkuValue] = useState(sku);
  const [nameValue, setNameValue] = useState(name);

  return (
    <div className="bg-paper rounded p-3 mt-2">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <div className="text-xs text-slate mb-1">SKU</div>
          <input
            type="text"
            value={skuValue}
            onChange={(e) => setSkuValue(e.target.value.toUpperCase())}
            className="w-28 border border-line rounded px-2 py-1"
          />
        </div>
        <div className="flex-1 min-w-[160px]">
          <div className="text-xs text-slate mb-1">Item name</div>
          <input
            type="text"
            value={nameValue}
            onChange={(e) => setNameValue(e.target.value)}
            className="w-full border border-line rounded px-2 py-1"
          />
        </div>
      </div>
      <div className="text-xs text-slate mt-2">
        Renaming the SKU updates every past sale and invoice to match, so
        history stays linked to this item under its new code.
      </div>
      <div className="flex gap-2 mt-2">
        <button
          onClick={() => onSave(skuValue.trim(), nameValue.trim())}
          disabled={saving}
          className="bg-jdred text-white rounded px-3 py-1.5 text-sm"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
        <button onClick={onCancel} className="text-sm text-slate px-2">
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function InventoryTable({ rows, categories }: { rows: Row[]; categories: string[] }) {
  const router = useRouter();
  const [editingStockSku, setEditingStockSku] = useState<string | null>(null);
  const [editingInfoSku, setEditingInfoSku] = useState<string | null>(null);
  const [editingOrderSku, setEditingOrderSku] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [renaming, setRenaming] = useState(false);

  async function saveField(sku: string, field: 'price' | 'cost', value: string) {
    const num = value === '' ? null : Number(value);
    if (num !== null && Number.isNaN(num)) return;
    await fetch('/api/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, [field]: num }),
    });
    router.refresh();
  }

  async function addStock(sku: string, qty: string, unitCost: string, note: string) {
    if (!qty || Number(qty) <= 0) return;
    setSaving(true);
    await fetch('/api/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku,
        quantity: Number(qty),
        unit_cost: unitCost ? Number(unitCost) : undefined,
        note: note || undefined,
      }),
    });
    setSaving(false);
    setEditingStockSku(null);
    router.refresh();
  }

  async function renameProduct(sku: string, newSku: string, newName: string) {
    if (!newSku || !newName) return;
    setRenaming(true);
    const res = await fetch('/api/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, newSku, newName }),
    });
    setRenaming(false);
    if (res.ok) {
      setEditingInfoSku(null);
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? 'Could not save those changes.');
    }
  }

  return (
    <div className="card p-4">
      {/* Mobile: stacked cards */}
      <div className="flex flex-col gap-3 md:hidden">
        {rows.map((p) => (
          <div
            key={p.sku}
            className={`rounded border border-line p-3 ${
              p.onHand <= 10 ? 'bg-jdred/5' : ''
            }`}
          >
            <div className="flex justify-between items-start mb-2">
              <div className="flex gap-2 items-center">
                <Thumb src={p.image_url} />
                <div>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-slate">
                    {p.sku}
                    {p.tag ? ` · ${p.tag}` : ''}
                    {p.show_on_order === false && <span className="text-jdred"> · Hidden</span>}
                  </div>
                </div>
              </div>
              <div
                className={`text-sm font-medium ${
                  p.onHand <= 10 ? 'text-jdred' : ''
                }`}
              >
                {p.onHand} on hand
              </div>
            </div>
            <div className="flex gap-2 mb-2">
              <div className="flex-1">
                <div className="text-xs text-slate mb-1">Cost</div>
                <input
                  key={`cost-${p.sku}-${p.cost}`}
                  type="number"
                  defaultValue={p.cost ?? ''}
                  placeholder="—"
                  onBlur={(e) => saveField(p.sku, 'cost', e.target.value)}
                  className="w-full border border-line rounded px-2 py-1.5 tabular"
                />
              </div>
              <div className="flex-1">
                <div className="text-xs text-slate mb-1">Price</div>
                <input
                  key={`price-${p.sku}-${p.price}`}
                  type="number"
                  defaultValue={p.price}
                  onBlur={(e) => saveField(p.sku, 'price', e.target.value)}
                  className="w-full border border-line rounded px-2 py-1.5 tabular"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() =>
                  setEditingStockSku(editingStockSku === p.sku ? null : p.sku)
                }
                className="text-xs text-jdred underline"
              >
                + Stock
              </button>
              <button
                onClick={() =>
                  setEditingInfoSku(editingInfoSku === p.sku ? null : p.sku)
                }
                className="text-xs text-slate underline"
              >
                Edit SKU/Name
              </button>
              <button
                onClick={() =>
                  setEditingOrderSku(editingOrderSku === p.sku ? null : p.sku)
                }
                className="text-xs text-slate underline"
              >
                Order Page
              </button>
            </div>
            {editingStockSku === p.sku && (
              <StockForm
                sku={p.sku}
                saving={saving}
                onCancel={() => setEditingStockSku(null)}
                onSave={(qty, unitCost, note) => addStock(p.sku, qty, unitCost, note)}
              />
            )}
            {editingInfoSku === p.sku && (
              <EditInfoForm
                sku={p.sku}
                name={p.name}
                saving={renaming}
                onCancel={() => setEditingInfoSku(null)}
                onSave={(newSku, newName) => renameProduct(p.sku, newSku, newName)}
              />
            )}
            {editingOrderSku === p.sku && (
              <OrderPageForm
                sku={p.sku}
                name={p.name}
                tag={p.tag}
                imageUrl={p.image_url}
                deal={p.deal}
                oldPrice={p.old_price}
                bundlePrice={p.bundle_price}
                showOnOrder={p.show_on_order}
                category={p.category}
                categories={categories}
                flavors={p.flavors}
                onDone={() => {
                  setEditingOrderSku(null);
                  router.refresh();
                }}
              />
            )}
          </div>
        ))}
      </div>

      {/* Desktop: table */}
      <table className="w-full text-sm hidden md:table">
        <thead>
          <tr className="text-[11px] text-slate uppercase text-left border-b border-line">
            <th className="pb-2">Item</th>
            <th className="pb-2">SKU</th>
            <th className="pb-2">Tag</th>
            <th className="pb-2">Cost</th>
            <th className="pb-2">Price</th>
            <th className="pb-2 text-right">On Hand</th>
            <th className="pb-2 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <Fragment key={p.sku}>
              <tr
                className={`border-b border-line last:border-0 ${
                  p.onHand <= 10 ? 'bg-jdred/5' : ''
                }`}
              >
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <Thumb src={p.image_url} />
                    {p.name}
                  </div>
                </td>
                <td className="py-2 text-slate">{p.sku}</td>
                <td className="py-2 text-slate">
                  {p.show_on_order === false ? <span className="text-jdred">Hidden</span> : p.tag || '—'}
                </td>
                <td className="py-2">
                  <input
                    key={`cost-${p.sku}-${p.cost}`}
                    type="number"
                    defaultValue={p.cost ?? ''}
                    placeholder="—"
                    onBlur={(e) => saveField(p.sku, 'cost', e.target.value)}
                    className="w-20 border border-line rounded px-2 py-1 tabular"
                  />
                </td>
                <td className="py-2">
                  <input
                    key={`price-${p.sku}-${p.price}`}
                    type="number"
                    defaultValue={p.price}
                    onBlur={(e) => saveField(p.sku, 'price', e.target.value)}
                    className="w-20 border border-line rounded px-2 py-1 tabular"
                  />
                </td>
                <td
                  className={`py-2 text-right font-medium tabular ${
                    p.onHand <= 10 ? 'text-jdred' : ''
                  }`}
                >
                  {p.onHand}
                </td>
                <td className="py-2 text-right">
                  <div className="flex gap-3 justify-end">
                    <button
                      onClick={() =>
                        setEditingStockSku(
                          editingStockSku === p.sku ? null : p.sku
                        )
                      }
                      className="text-xs text-jdred underline"
                    >
                      + Stock
                    </button>
                    <button
                      onClick={() =>
                        setEditingInfoSku(
                          editingInfoSku === p.sku ? null : p.sku
                        )
                      }
                      className="text-xs text-slate underline"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() =>
                        setEditingOrderSku(
                          editingOrderSku === p.sku ? null : p.sku
                        )
                      }
                      className="text-xs text-slate underline"
                    >
                      Order Page
                    </button>
                  </div>
                </td>
              </tr>
              {editingStockSku === p.sku && (
                <tr className="bg-paper">
                  <td colSpan={7} className="py-3">
                    <StockForm
                      sku={p.sku}
                      saving={saving}
                      onCancel={() => setEditingStockSku(null)}
                      onSave={(qty, unitCost, note) =>
                        addStock(p.sku, qty, unitCost, note)
                      }
                    />
                  </td>
                </tr>
              )}
              {editingInfoSku === p.sku && (
                <tr className="bg-paper">
                  <td colSpan={7} className="py-3">
                    <EditInfoForm
                      sku={p.sku}
                      name={p.name}
                      saving={renaming}
                      onCancel={() => setEditingInfoSku(null)}
                      onSave={(newSku, newName) => renameProduct(p.sku, newSku, newName)}
                    />
                  </td>
                </tr>
              )}
              {editingOrderSku === p.sku && (
                <tr className="bg-paper">
                  <td colSpan={7} className="py-3">
                    <OrderPageForm
                      sku={p.sku}
                      name={p.name}
                      tag={p.tag}
                      imageUrl={p.image_url}
                deal={p.deal}
                oldPrice={p.old_price}
                bundlePrice={p.bundle_price}
                showOnOrder={p.show_on_order}
                category={p.category}
                categories={categories}
                flavors={p.flavors}
                      onDone={() => {
                        setEditingOrderSku(null);
                        router.refresh();
                      }}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Thumb({ src }: { src?: string | null }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="w-8 h-8 rounded object-cover shrink-0" />;
}
