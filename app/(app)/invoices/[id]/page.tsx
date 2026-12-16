import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getInvoiceById } from '@/lib/data';
import InvoiceDetail from '@/components/InvoiceDetail';
import { Icon, PageHeader, StatPill } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function InvoicePage({
  params,
}: {
  params: { id: string };
}) {
  const invoice = await getInvoiceById(params.id);
  if (!invoice) notFound();

  return (
    <div>
      <Link
        href="/invoices"
        className="inline-flex items-center gap-1.5 h-9 -ml-1 px-1 mb-3 text-sm font-medium text-white/55 hover:text-white transition-colors"
      >
        <Icon name="arrowLeft" size={16} />
        All invoices
      </Link>
      <PageHeader
        title={`Invoice #${invoice.invoice_number}`}
        sub={
          invoice.paid_at ? (
            <StatPill tone="green">Paid</StatPill>
          ) : (
            <StatPill tone="red">Unpaid</StatPill>
          )
        }
      />
      <InvoiceDetail invoice={invoice} />
    </div>
  );
}
