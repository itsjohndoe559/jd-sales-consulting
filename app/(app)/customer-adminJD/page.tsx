import { getCustomerStats } from '@/lib/customerStats';
import CustomersClient from '@/components/CustomersClient';
import { getTrendOrders, type TrendOrder } from '@/lib/customerTrends';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function CustomerAdminPage() {
  let stats;
  try {
    stats = await getCustomerStats();
  } catch (e) {
    return (
      <div className="card p-6 max-w-xl">
        <h1 className="text-xl font-bold mb-2">Customer Admin</h1>
        <p className="text-sm text-slate">
          Couldn&apos;t load customers ({(e as Error).message}). If this is the first time, run{' '}
          <code>supabase/customers.sql</code> in the Supabase SQL Editor.
        </p>
      </div>
    );
  }
  let trends: TrendOrder[] = [];
  try {
    trends = await getTrendOrders(stats.customers.map((c) => ({ id: c.id, name: c.name, tier: c.tier })));
  } catch {}
  return <CustomersClient stats={stats} trends={trends} />;
}
