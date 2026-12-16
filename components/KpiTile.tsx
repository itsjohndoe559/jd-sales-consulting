'use client';

import { Metric, type IconName } from './admin/ui';

// One stat. Put several inside <MetricsBar> (components/admin/ui.tsx) to get
// the one-row, hairline-divided bar; on its own it renders as a small panel.
export default function KpiTile({
  label,
  value,
  sub,
  accent,
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: 'red' | 'green' | 'none';
  icon?: IconName;
}) {
  return <Metric label={label} value={value} sub={sub} icon={icon} accent={accent === 'none' ? undefined : accent} />;
}
