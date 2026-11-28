import { getOrders } from '@/lib/ordersData';
import OrdersClient from '@/components/OrdersClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function OrdersPage() {
  let orders;
  try {
    orders = await getOrders();
  } catch (e) {
    return (
      <div className="card p-6 max-w-xl">
        <h1 className="text-xl font-bold mb-2">Order Admin</h1>
        <p className="text-sm text-slate">
          Couldn't load orders ({(e as Error).message}). If this is the first time, run{' '}
          <code>supabase/orders.sql</code> in the Supabase SQL Editor.
        </p>
      </div>
    );
  }
  return <OrdersClient orders={orders} />;
}
