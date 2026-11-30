import OrderStatusView from '@/components/order/OrderStatusView';

export const dynamic = 'force-dynamic';

export default function OrderStatusPage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams: { a?: string };
}) {
  // ?a=1 = opened from the account card (maybe on another device).
  return <OrderStatusView token={params.token} fromAccount={searchParams.a === '1'} />;
}
