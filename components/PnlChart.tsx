'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { money } from '@/lib/format';
import { CHART, chartTip, barCursor, axisProps, LegendDot } from '@/components/admin/ui';

export default function PnlChart({
  data,
}: {
  data: { label: string; revenue: number; profit: number | null }[];
}) {
  return (
    <div>
      <div className="flex items-center gap-4 mb-3">
        <LegendDot color={CHART.red} label="Revenue" />
        <LegendDot color={CHART.green} label="Profit" />
      </div>
      <div className="-ml-2">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} barGap={3} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis {...axisProps} width={56} tickFormatter={(v) => `$${v}`} />
            <Tooltip {...chartTip} cursor={barCursor} formatter={(v: number) => money(v)} />
            <Bar dataKey="revenue" name="Revenue" fill={CHART.red} radius={[4, 4, 0, 0]} maxBarSize={36} />
            <Bar dataKey="profit" name="Profit" fill={CHART.green} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
