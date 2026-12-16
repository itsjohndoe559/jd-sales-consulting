'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/format';
import { rankBySkuThenName } from '@/lib/search';
import type { Product, LineItem } from '@/lib/types';
import { Button, Field, Icon, Input, Modal, SearchInput } from './admin/ui';

export default function CreateInvoice() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [shipping, setShipping] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && products.length === 0) {
      fetch('/api/products')
        .then((r) => r.json())
        .then((d) => setProducts(d.products ?? []));
    }
  }, [open, products.length]);

  const suggestions = rankBySkuThenName(
    products,
    query,
    (p) => p.sku,
    (p) => p.name,
    4
  );

  function addItem(p: Product) {
    setItems((prev) => {
      const existing = prev.find((i) => i.sku === p.sku);
      if (existing) {
        return prev.map((i) =>
          i.sku === p.sku ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { sku: p.sku, name: p.name, price: p.price, qty: 1 }];
    });
    setQuery('');
  }

  function reset() {
    setItems([]);
    setCustomerName('');
    setCustomerContact('');
    setShipping('0');
    setQuery('');
  }

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);

  async function submit() {
    if (items.length === 0) return;
    setSubmitting(true);
    const res = await fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: customerName || undefined,
        customer_contact: customerContact || undefined,
        items,
        shipping: Number(shipping) || 0,
      }),
    });
    setSubmitting(false);
    if (res.ok) {
      reset();
      setOpen(false);
      router.refresh();
    } else {
      alert('Could not create the invoice. Try again.');
    }
  }

  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>
        Create Invoice
      </Button>

      {open && (
        <Modal
          onClose={() => setOpen(false)}
          title="Create Invoice"
          sub="Add the customer and items, then save it as a draft."
          icon="receipt"
          size="md"
          footer={
            <Button
              variant="primary"
              size="lg"
              full
              onClick={submit}
              disabled={items.length === 0 || submitting}
            >
              {submitting ? 'Creating...' : 'Save Draft'}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Customer">
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer name"
                />
              </Field>
              <Field label="Contact">
                <Input
                  value={customerContact}
                  onChange={(e) => setCustomerContact(e.target.value)}
                  placeholder="Phone / Snapchat"
                />
              </Field>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/50">Items</span>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Add item by SKU or name"
              />
              {suggestions.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
                  {suggestions.map((p) => (
                    <button
                      key={p.sku}
                      type="button"
                      onClick={() => addItem(p)}
                      className="w-full flex items-center gap-3 text-left px-3.5 py-2.5 text-sm hover:bg-white/[0.06] border-b border-white/[0.06] last:border-0 transition-colors"
                    >
                      <Icon name="plus" size={14} className="text-white/40" />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="text-white/45 tabular">{p.sku}</span> — {p.name}
                      </span>
                      <span className="tabular text-white/70">({money(p.price)})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="rounded-xl border border-white/[0.06] overflow-hidden">
                {items.map((i) => (
                  <div
                    key={i.sku}
                    className="flex justify-between gap-3 px-3.5 py-2.5 text-sm border-b border-white/[0.05] last:border-0"
                  >
                    <span className="min-w-0">
                      {i.name} <span className="text-white/45">× {i.qty}</span>
                    </span>
                    <span className="tabular font-medium">{money(i.price * i.qty)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-white/55">Shipping</span>
              <Input
                small
                type="number"
                value={shipping}
                onChange={(e) => setShipping(e.target.value)}
                className="w-24 text-right tabular"
                aria-label="Shipping"
              />
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-white/[0.06]">
              <span className="text-sm text-white/55">Subtotal</span>
              <span className="text-xl font-semibold tabular tracking-tight">{money(subtotal)}</span>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
