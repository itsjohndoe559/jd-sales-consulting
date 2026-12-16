'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Receipt from './Receipt';
import { Button } from './admin/ui';
import { downloadElementAsPdf } from '@/lib/pdf';
import type { Invoice } from '@/lib/types';

export default function InvoiceDetail({ invoice }: { invoice: Invoice }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);

  async function togglePaid() {
    setBusy(true);
    await fetch('/api/invoices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: invoice.id, paid: !invoice.paid_at }),
    });
    setBusy(false);
    router.refresh();
  }

  async function downloadPdf() {
    if (!ref.current) return;
    await downloadElementAsPdf(ref.current, `${invoice.invoice_number}.pdf`);
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {/* The printable invoice stays a light document. */}
      <div ref={ref}>
        <Receipt
          invoiceNumber={invoice.invoice_number}
          createdAt={invoice.created_at}
          items={invoice.items}
          subtotal={invoice.subtotal}
          shipping={invoice.shipping}
          total={invoice.total}
          paymentMethod={invoice.payment_method}
          customerName={invoice.customer_name}
          customerContact={invoice.customer_contact}
          paid={!!invoice.paid_at}
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5 w-full max-w-[420px]">
        <Button
          variant="secondary"
          size="lg"
          icon={invoice.paid_at ? 'undo' : 'check'}
          onClick={togglePaid}
          disabled={busy}
        >
          {invoice.paid_at ? 'Mark Unpaid' : 'Mark Paid'}
        </Button>
        <Button variant="primary" size="lg" icon="download" onClick={downloadPdf}>
          Download PDF
        </Button>
      </div>
    </div>
  );
}
