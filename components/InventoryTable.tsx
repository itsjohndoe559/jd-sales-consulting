'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/format';
import type { Product } from '@/lib/types';
import OrderPageForm from './OrderPageForm';
import { Button, Field, Icon, StatPill, inputSmCls, tableCls, tdCls, thCls, trCls } from './admin/ui';

type Row = Product & { onHand: number };

/** Inline sub-panel that opens under an item (stock in, rename, order page). */
const subCls = 'rounded-xl bg-black/20 border border-white/[0.06] p-3 md:p-4 mt-3';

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
    <div className={subCls}>
      <div className="text-xs font-semibold text-white/70 mb-2.5 flex items-center gap-1.5">
        <Icon name="plus" size={13} className="text-white/45" />
        Add stock
      </div>
      <div className="grid grid-cols-2 md:flex md:flex-wrap md:items-end gap-2.5">
        <Field label="Qty in">
          <input
            type="number"
            inputMode="numeric"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className={`${inputSmCls} w-full md:w-24 tabular`}
          />
        </Field>
        <Field label="Unit cost">
          <input
            type="number"
            inputMode="decimal"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            className={`${inputSmCls} w-full md:w-28 tabular`}
          />
        </Field>
        <Field label="Supplier note" className="col-span-2 md:flex-1 md:min-w-[160px]">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={`${inputSmCls} w-full`}
          />
        </Field>
      </div>
      <div className="flex gap-2 mt-3">
        <Button variant="primary" size="sm" onClick={() => onSave(qty, unitCost, note)} disabled={saving} className="h-9">
          {saving ? 'Saving...' : 'Save'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel} className="h-9">
          Cancel
        </Button>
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
    <div className={subCls}>
      <div className="text-xs font-semibold text-white/70 mb-2.5 flex items-center gap-1.5">
        <Icon name="edit" size={13} className="text-white/45" />
        Edit SKU / name
      </div>
      <div className="grid grid-cols-[7rem_1fr] md:flex md:flex-wrap md:items-end gap-2.5">
        <Field label="SKU">
          <input
            type="text"
            value={skuValue}
            onChange={(e) => setSkuValue(e.target.value.toUpperCase())}
            className={`${inputSmCls} w-full md:w-28 font-mono`}
          />
        </Field>
        <Field label="Item name" className="md:flex-1 md:min-w-[160px]">
          <input
            type="text"
            value={nameValue}
            onChange={(e) => setNameValue(e.target.value)}
            className={`${inputSmCls} w-full`}
          />
        </Field>
      </div>
      <div className="text-[11px] text-white/40 mt-2.5 flex items-start gap-1.5">
        <Icon name="info" size={13} className="mt-px" />
        <span>
          Renaming the SKU updates every past sale and invoice to match, so
          history stays linked to this item under its new code.
        </span>
      </div>
      <div className="flex gap-2 mt-3">
        <Button variant="primary" size="sm" onClick={() => onSave(skuValue.trim(), nameValue.trim())} disabled={saving} className="h-9">
          {saving ? 'Saving...' : 'Save'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel} className="h-9">
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** On-hand count: plain when healthy, amber pill when low, red when out. */
function OnHand({ n, suffix }: { n: number; suffix?: string }) {
  if (n <= 0) {
    return (
      <StatPill tone="red" className="tabular">
        {n}
        {suffix}
      </StatPill>
    );
  }
  if (n <= 10) {
    return (
      <StatPill tone="amber" className="tabular">
        {n}
        {suffix}
      </StatPill>
    );
  }
  return (
    <span className="text-sm font-semibold tabular text-white/85 whitespace-nowrap">
      {n}
      {suffix && <span className="font-normal text-white/45">{suffix}</span>}
    </span>
  );
}

function SkuChip({ sku }: { sku: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-white/[0.06] border border-white/[0.06] px-1.5 py-px text-[11px] font-mono font-medium text-white/70 whitespace-nowrap">
      {sku}
    </span>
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

  const toggleStock = (sku: string) => setEditingStockSku(editingStockSku === sku ? null : sku);
  const toggleInfo = (sku: string) => setEditingInfoSku(editingInfoSku === sku ? null : sku);
  const toggleOrder = (sku: string) => setEditingOrderSku(editingOrderSku === sku ? null : sku);

  const orderForm = (p: Row) => (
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
  );
  const stockForm = (p: Row) => (
    <StockForm
      sku={p.sku}
      saving={saving}
      onCancel={() => setEditingStockSku(null)}
      onSave={(qty, unitCost, note) => addStock(p.sku, qty, unitCost, note)}
    />
  );
  const infoForm = (p: Row) => (
    <EditInfoForm
      sku={p.sku}
      name={p.name}
      saving={renaming}
      onCancel={() => setEditingInfoSku(null)}
      onSave={(newSku, newName) => renameProduct(p.sku, newSku, newName)}
    />
  );

  return (
    <div className="panel overflow-hidden">
      {/* Mobile: compact item rows split by hairlines */}
      <div className="md:hidden divide-y divide-white/[0.06]">
        {rows.map((p) => (
          <div key={p.sku} className="p-4">
            <div className="flex items-start gap-3">
              <Thumb src={p.image_url} placeholder />
              <div className="flex-1 min-w-0">
                <div className="font-medium leading-snug break-words">{p.name}</div>
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  <SkuChip sku={p.sku} />
                  {p.tag && <span className="text-xs text-white/45 truncate max-w-[140px]">{p.tag}</span>}
                  {p.show_on_order === false && (
                    <StatPill tone="red" dot={false}>
                      Hidden
                    </StatPill>
                  )}
                </div>
              </div>
              <div className="shrink-0 pt-0.5">
                <OnHand n={p.onHand} suffix=" on hand" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-white/45">Cost</span>
                <input
                  key={`cost-${p.sku}-${p.cost}`}
                  type="number"
                  inputMode="decimal"
                  defaultValue={p.cost ?? ''}
                  placeholder="—"
                  onBlur={(e) => saveField(p.sku, 'cost', e.target.value)}
                  className={`${inputSmCls} w-full h-9 tabular`}
                />
              </label>
              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-white/45">Price</span>
                <input
                  key={`price-${p.sku}-${p.price}`}
                  type="number"
                  inputMode="decimal"
                  defaultValue={p.price}
                  onBlur={(e) => saveField(p.sku, 'price', e.target.value)}
                  className={`${inputSmCls} w-full h-9 tabular`}
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-2.5">
              <Button
                size="sm"
                variant={editingStockSku === p.sku ? 'white' : 'secondary'}
                icon="plus"
                onClick={() => toggleStock(p.sku)}
                className="h-9 px-2"
              >
                Stock
              </Button>
              <Button
                size="sm"
                variant={editingInfoSku === p.sku ? 'white' : 'secondary'}
                icon="edit"
                onClick={() => toggleInfo(p.sku)}
                className="h-9 px-2"
              >
                SKU/Name
              </Button>
              <Button
                size="sm"
                variant={editingOrderSku === p.sku ? 'white' : 'secondary'}
                icon="store"
                onClick={() => toggleOrder(p.sku)}
                className="h-9 px-2"
              >
                Order Page
              </Button>
            </div>

            {editingStockSku === p.sku && stockForm(p)}
            {editingInfoSku === p.sku && infoForm(p)}
            {editingOrderSku === p.sku && orderForm(p)}
          </div>
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block overflow-x-auto no-scrollbar">
        <table className={`${tableCls} min-w-[760px]`}>
          <thead>
            <tr>
              <th className={thCls}>Item</th>
              <th className={thCls}>SKU</th>
              <th className={thCls}>Tag</th>
              <th className={thCls}>Cost</th>
              <th className={thCls}>Price</th>
              <th className={`${thCls} !text-right`}>On hand</th>
              <th className={`${thCls} !text-right`}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const open = editingStockSku === p.sku || editingInfoSku === p.sku || editingOrderSku === p.sku;
              return (
                <Fragment key={p.sku}>
                  <tr className={`${trCls} ${open ? '!border-b-0 bg-white/[0.025]' : ''}`}>
                    <td className={tdCls}>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Thumb src={p.image_url} />
                        <span className="font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td className={tdCls}>
                      <SkuChip sku={p.sku} />
                    </td>
                    <td className={`${tdCls} text-white/55`}>
                      {p.show_on_order === false ? (
                        <StatPill tone="red" dot={false}>
                          Hidden
                        </StatPill>
                      ) : (
                        p.tag || <span className="text-white/25">—</span>
                      )}
                    </td>
                    <td className={tdCls}>
                      <input
                        key={`cost-${p.sku}-${p.cost}`}
                        type="number"
                        defaultValue={p.cost ?? ''}
                        placeholder="—"
                        onBlur={(e) => saveField(p.sku, 'cost', e.target.value)}
                        className={`${inputSmCls} w-24 tabular`}
                      />
                    </td>
                    <td className={tdCls}>
                      <input
                        key={`price-${p.sku}-${p.price}`}
                        type="number"
                        defaultValue={p.price}
                        onBlur={(e) => saveField(p.sku, 'price', e.target.value)}
                        className={`${inputSmCls} w-24 tabular`}
                      />
                    </td>
                    <td className={`${tdCls} text-right`}>
                      <OnHand n={p.onHand} />
                    </td>
                    <td className={`${tdCls} text-right`}>
                      <div className="flex gap-1.5 justify-end">
                        <Button
                          size="xs"
                          variant={editingStockSku === p.sku ? 'white' : 'secondary'}
                          icon="plus"
                          onClick={() => toggleStock(p.sku)}
                        >
                          Stock
                        </Button>
                        <Button
                          size="xs"
                          variant={editingInfoSku === p.sku ? 'white' : 'ghost'}
                          icon="edit"
                          onClick={() => toggleInfo(p.sku)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="xs"
                          variant={editingOrderSku === p.sku ? 'white' : 'ghost'}
                          icon="store"
                          onClick={() => toggleOrder(p.sku)}
                        >
                          Order Page
                        </Button>
                      </div>
                    </td>
                  </tr>
                  {editingStockSku === p.sku && (
                    <tr className="bg-white/[0.025] border-b border-white/[0.05]">
                      <td colSpan={7} className="px-5 pb-4 pt-0">
                        {stockForm(p)}
                      </td>
                    </tr>
                  )}
                  {editingInfoSku === p.sku && (
                    <tr className="bg-white/[0.025] border-b border-white/[0.05]">
                      <td colSpan={7} className="px-5 pb-4 pt-0">
                        {infoForm(p)}
                      </td>
                    </tr>
                  )}
                  {editingOrderSku === p.sku && (
                    <tr className="bg-white/[0.025] border-b border-white/[0.05]">
                      <td colSpan={7} className="px-5 pb-4 pt-0">
                        {orderForm(p)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Thumb({ src, placeholder }: { src?: string | null; placeholder?: boolean }) {
  if (!src) {
    if (!placeholder) return null;
    return (
      <span className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-white/30 shrink-0">
        <Icon name="box" size={16} />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`${placeholder ? 'w-10 h-10' : 'w-8 h-8'} rounded-lg object-cover shrink-0 bg-white/5`} />;
}
