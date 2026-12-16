'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money, dateTime } from '@/lib/format';
import { downloadElementAsPdf } from '@/lib/pdf';
import { rankBySkuThenName } from '@/lib/search';
import { useAddSale } from './AddSaleContext';
import type { Product, LineItem, PaymentMethod } from '@/lib/types';
import Receipt from './Receipt';
import { Button, Icon, IconButton, Modal, inputCls } from './admin/ui';

const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Zelle',
  'Apple Pay',
  'Cash App',
  'Square',
  'PayPal',
  'Other',
];

type Result = {
  invoice: {
    invoice_number: string;
    created_at: string;
    items: LineItem[];
    subtotal: number;
    shipping: number;
    total: number;
    payment_method: string;
  };
};

export default function AddSale() {
  const router = useRouter();
  const { open, setOpen } = useAddSale();
  const [step, setStep] = useState<'form' | 'receipt'>('form');
  const [openedAt, setOpenedAt] = useState<Date | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && products.length === 0) {
      fetch('/api/products')
        .then((r) => r.json())
        .then((d) => setProducts(d.products ?? []));
    }
  }, [open, products.length]);

  // Reset the form fresh every time the modal opens, regardless of which
  // button triggered it (mobile header, desktop header - both just flip
  // `open` via context now, rather than calling a dedicated launch()).
  useEffect(() => {
    if (open) {
      setStep('form');
      setOpenedAt(new Date());
      setItems([]);
      setMethod(null);
      setQuery('');
      setResult(null);
    }
  }, [open]);

  function close() {
    setOpen(false);
  }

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

  function removeItem(sku: string) {
    setItems((prev) => prev.filter((i) => i.sku !== sku));
  }

  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const canSubmit = method !== null && items.length > 0 && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: method, items }),
    });
    setSubmitting(false);
    if (res.ok) {
      const data = await res.json();
      setResult(data);
      setStep('receipt');
      router.refresh();
    } else {
      alert('Something went wrong logging the sale. Try again.');
    }
  }

  async function downloadPdf() {
    if (!receiptRef.current) return;
    await downloadElementAsPdf(
      receiptRef.current,
      `${result?.invoice.invoice_number ?? 'receipt'}.pdf`
    );
  }

  if (!open) return null;

  return (
    <Modal
      onClose={close}
      size="md"
      icon={step === 'form' ? 'receipt' : 'checkCircle'}
      iconTone={step === 'form' ? 'red' : 'green'}
      title={step === 'form' ? 'Add Sale' : 'Sale Logged'}
      sub={step === 'form' ? (openedAt ? dateTime(openedAt.toISOString()) : undefined) : result?.invoice.invoice_number}
      footer={
        step === 'form' ? (
          <Button variant="primary" size="lg" full onClick={submit} disabled={!canSubmit}>
            {submitting ? 'Logging...' : 'Log Sale'}
            {!submitting && total > 0 && <span className="tabular opacity-80">· {money(total)}</span>}
          </Button>
        ) : step === 'receipt' && result ? (
          <>
            <Button size="lg" icon="download" className="flex-1" onClick={downloadPdf}>
              Download PDF
            </Button>
            <Button variant="primary" size="lg" className="flex-1" onClick={close}>
              Done
            </Button>
          </>
        ) : undefined
      }
    >
      {step === 'form' && (
        <div className="flex flex-col gap-5">
          <div>
            <div className="text-xs font-medium text-white/50 mb-2">Payment method</div>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  aria-pressed={method === m}
                  className={`px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors ${
                    method === m ? 'bg-white text-ink border-white' : 'border-white/10 text-white/65 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="text-xs font-medium text-white/50 mb-2">Add item</div>
            <label className="relative block">
              <Icon name="search" size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a SKU or item name (e.g. FR)"
                className={`${inputCls} pl-10`}
              />
            </label>
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 z-10 rounded-xl border border-white/10 bg-[#23272D] shadow-[0_16px_40px_-8px_rgba(0,0,0,.7)] p-1.5">
                {suggestions.map((p) => (
                  <button
                    key={p.sku}
                    onClick={() => addItem(p)}
                    className="flex w-full items-center gap-2.5 text-left px-2.5 py-2 text-sm rounded-lg hover:bg-white/[0.06]"
                  >
                    <span className="text-[11px] font-bold tabular text-white/70 bg-white/[0.07] rounded-md px-1.5 py-0.5">{p.sku}</span>
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-white/50 tabular text-xs">{money(p.price)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-black/20">
            {items.map((i) => (
              <div key={i.sku} className="flex items-center justify-between gap-3 text-sm px-3.5 py-2.5 border-b border-white/[0.05] last:border-b-0">
                <div className="min-w-0">
                  <div className="font-medium truncate">{i.name}</div>
                  <div className="text-xs text-white/45 tabular">
                    {i.sku} × {i.qty}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="tabular font-medium">{money(i.price * i.qty)}</span>
                  <IconButton icon="x" label={`Remove ${i.name}`} tone="danger" size={28} onClick={() => removeItem(i.sku)} />
                </div>
              </div>
            ))}
            {items.length === 0 && <div className="text-sm text-white/35 text-center py-5">No items yet.</div>}
          </div>

          <div className="flex justify-between items-baseline">
            <span className="text-sm text-white/50">Total</span>
            <span className="text-2xl font-semibold tabular tracking-tight">{money(total)}</span>
          </div>
        </div>
      )}

      {step === 'receipt' && result && (
        <div className="flex flex-col items-center">
          <div ref={receiptRef}>
            <Receipt
              invoiceNumber={result.invoice.invoice_number}
              createdAt={result.invoice.created_at}
              items={result.invoice.items}
              subtotal={result.invoice.subtotal}
              shipping={result.invoice.shipping}
              total={result.invoice.total}
              paymentMethod={result.invoice.payment_method}
              paid
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
