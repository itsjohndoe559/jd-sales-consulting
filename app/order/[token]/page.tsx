import OrderStatusView from '@/components/order/OrderStatusView';

export const dynamic = 'force-dynamic';

export default function OrderStatusPage({ params }: { params: { token: string } }) {
  return <OrderStatusView token={params.token} />;
}
