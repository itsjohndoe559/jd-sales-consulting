'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { money } from '@/lib/format';
import { CHART, axisProps, chartTip } from '@/components/admin/ui';

export default function RevenueChart({
  data,
}: {
  data: { label: string; total: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART.red} stopOpacity={0.35} />
            <stop offset="100%" stopColor={CHART.red} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="label"
          {...axisProps}
          interval={Math.max(0, Math.floor(data.length / 6) - 1)}
        />
        <YAxis {...axisProps} width={44} tickFormatter={(v) => `$${v}`} />
        <Tooltip {...chartTip} formatter={(v: number) => [money(v), 'Revenue']} />
        <Area
          type="monotone"
          dataKey="total"
          stroke={CHART.red}
          strokeWidth={2.2}
          fill="url(#rev)"
          dot={false}
          activeDot={{ r: 4, stroke: '#121417', strokeWidth: 2, fill: CHART.red }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
