'use client';

import {
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { money } from '@/lib/format';
import type { LedgerAccountRow } from '@/lib/financials';
import { CHART, LegendDot, axisProps, barCursor, chartTip } from '@/components/admin/ui';

const tooltip = { ...chartTip, formatter: (v: number) => money(v) };
const yMoney = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

function Legend({ items }: { items: { color: string; label: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 mb-3">
      {items.map((i) => (
        <LegendDot key={i.label} color={i.color} label={i.label} />
      ))}
    </div>
  );
}

type Point = Record<string, number | string>;

export function AccountBalancesChart({
  data,
  accounts,
}: {
  data: Point[];
  accounts: LedgerAccountRow[];
}) {
  return (
    <div>
      <Legend items={accounts.map((a) => ({ color: a.color, label: a.name }))} />
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axisProps} minTickGap={20} />
          <YAxis {...axisProps} tickFormatter={yMoney} width={64} />
          <Tooltip {...tooltip} />
          {accounts.map((a) => (
            <Line
              key={a.id}
              type="stepAfter"
              dataKey={a.name}
              stroke={a.color}
              strokeWidth={1.75}
              dot={false}
              activeDot={{ r: 3.5, strokeWidth: 0 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CashOnHandChart({ data }: { data: Point[] }) {
  return (
    <div>
      <Legend items={[{ color: CHART.green, label: 'Cash on hand' }]} />
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="cashOnHand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.green} stopOpacity={0.3} />
              <stop offset="100%" stopColor={CHART.green} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axisProps} minTickGap={20} />
          <YAxis {...axisProps} tickFormatter={yMoney} width={64} />
          <Tooltip {...tooltip} />
          <Area
            type="stepAfter"
            dataKey="total"
            name="Cash on hand"
            stroke={CHART.green}
            fill="url(#cashOnHand)"
            strokeWidth={1.75}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// Keyed by name, never array position (see CONTEXT.md - colors shifted when a slice was $0).
const MIX_COLORS: Record<string, string> = {
  Cash: CHART.green,
  Digital: CHART.blue,
  Other: CHART.orange,
};

export function SalesMixChart({ cash, digital, other }: { cash: number; digital: number; other: number }) {
  const data = [
    { name: 'Cash', value: cash },
    { name: 'Digital', value: digital },
    { name: 'Other', value: other },
  ].filter((d) => d.value > 0);
  return (
    <div>
      <Legend items={data.map((d) => ({ color: MIX_COLORS[d.name], label: d.name }))} />
      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
            {data.map((d) => (
              <Cell key={d.name} fill={MIX_COLORS[d.name]} stroke="none" />
            ))}
          </Pie>
          <Tooltip {...tooltip} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WeeklyBreakdownChart({ data }: { data: Point[] }) {
  return (
    <div>
      <Legend
        items={[
          { color: CHART.red, label: 'Revenue' },
          { color: CHART.blue, label: 'Actual Sales' },
          { color: CHART.green, label: 'Net Profit' },
        ]}
      />
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} tickFormatter={yMoney} width={64} />
          <Tooltip {...tooltip} cursor={barCursor} />
          <Bar dataKey="revenue" name="Revenue" fill={CHART.red} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="actualSales" name="Actual Sales" fill={CHART.blue} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="netProfit" name="Net Profit" fill={CHART.green} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
