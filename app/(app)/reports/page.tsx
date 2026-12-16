import ReportGenerator from '@/components/ReportGenerator';
import { PageHeader } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default function ReportsPage() {
  return (
    <div>
      <PageHeader title="Reports" sub="Generate and download a daily snapshot report" />
      <ReportGenerator />
    </div>
  );
}
