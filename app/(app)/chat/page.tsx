import ChatPanel from '@/components/ChatPanel';
import { PageHeader } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default function ChatPage() {
  return (
    <div>
      <PageHeader title="JD Sales Bot" sub="Ask questions about your sales, products, and inventory" />
      <ChatPanel />
    </div>
  );
}
