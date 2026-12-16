'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, Modal, Notice } from './admin/ui';

export default function AddSkuForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function reset() {
    setSku('');
    setName('');
    setPrice('');
    setCost('');
    setError('');
  }

  async function submit() {
    setError('');
    if (!sku.trim() || !name.trim() || !price) {
      setError('SKU, name, and price are required.');
      return;
    }
    setSaving(true);
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        price: Number(price),
        cost: cost ? Number(cost) : undefined,
      }),
    });
    setSaving(false);
    if (res.ok) {
      reset();
      setOpen(false);
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Could not add that SKU.');
    }
  }

  function close() {
    reset();
    setOpen(false);
  }

  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>
        Add SKU
      </Button>

      {open && (
        <Modal
          onClose={close}
          title="New SKU"
          sub="Adds an item to inventory."
          icon="box"
          size="md"
          footer={
            <>
              <Button variant="secondary" size="lg" onClick={close} className="flex-1">
                Cancel
              </Button>
              <Button variant="primary" size="lg" onClick={submit} disabled={saving} className="flex-1">
                {saving ? 'Adding...' : 'Add SKU'}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-[7rem_1fr] gap-3">
              <Field label="SKU">
                <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU (e.g. NB)" />
              </Field>
              <Field label="Item name">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price">
                <Input
                  type="number"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Price"
                  className="tabular"
                />
              </Field>
              <Field label="Cost">
                <Input
                  type="number"
                  inputMode="decimal"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="Cost (optional)"
                  className="tabular"
                />
              </Field>
            </div>
            {error && (
              <Notice tone="red" icon="alert">
                {error}
              </Notice>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
