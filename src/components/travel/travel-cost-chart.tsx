'use client';

import { ResponsiveContainer, PieChart, Pie, Cell, Label, Tooltip } from 'recharts';
import type { LabelProps } from 'recharts';
import { ProgressBar } from '@/components/design';
import type { AiTravelCostBreakdown } from '@/types/ai';
import { travelCostChartData } from '@/calculations/travel';
import { formatHUF } from '@/utils';

const COLORS = ['#6D5DF6', '#2E7CD6', '#1E9E6A', '#E8890C', '#DE3B4B', '#5748D6'];

const INNER_RADIUS = 58;
const OUTER_RADIUS = 80;

type TravelCostChartProps = {
  breakdown: AiTravelCostBreakdown;
  total: number;
};

function DonutCenterLabel({ viewBox, total }: Pick<LabelProps, 'viewBox'> & { total: number }) {
  if (!viewBox || !('cx' in viewBox) || !('cy' in viewBox)) return null;

  const cx = viewBox.cx ?? 0;
  const cy = viewBox.cy ?? 0;
  const totalLabel = formatHUF(total);
  const fontSize = totalLabel.length > 14 ? 11 : 13;

  return (
    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
      <tspan x={cx} dy="-0.6em" fill="#6E6A82" fontSize={11} fontWeight={600}>
        Összesen
      </tspan>
      <tspan x={cx} dy="1.35em" fill="#211D33" fontSize={fontSize} fontWeight={800}>
        {totalLabel}
      </tspan>
    </text>
  );
}

export function TravelCostChart({ breakdown, total }: TravelCostChartProps) {
  const data = travelCostChartData(breakdown, total)
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  if (!data.length) return null;

  const chartTotal = data.reduce((sum, row) => sum + row.amount, 0) || total;

  return (
    <div
      className="flex flex-col items-stretch gap-4 sm:gap-5"
      role="img"
      aria-label={`Költségmegoszlás: ${data.map((row) => `${row.label} ${chartTotal > 0 ? Math.round((row.amount / chartTotal) * 100) : 0}%`).join(', ')}`}
    >
      <div className="mx-auto aspect-square w-full max-w-[13.5rem]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <Tooltip
              formatter={(value) => formatHUF(Number(value ?? 0))}
              labelFormatter={(label) => String(label)}
              contentStyle={{
                borderRadius: 10,
                fontSize: 12,
                border: '1px solid #E6E3F2',
                backgroundColor: '#FFFFFF',
                color: '#211D33',
              }}
            />
            <Pie
              data={data}
              dataKey="amount"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={INNER_RADIUS}
              outerRadius={OUTER_RADIUS}
              paddingAngle={2}
              stroke="transparent"
              isAnimationActive={false}
            >
              {data.map((entry, index) => (
                <Cell key={entry.key} fill={COLORS[index % COLORS.length]} />
              ))}
              <Label
                content={(props: LabelProps) => <DonutCenterLabel viewBox={props.viewBox} total={chartTotal} />}
                position="center"
              />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="flex w-full min-w-0 flex-col gap-2.5">
        {data.map((row, index) => {
          const color = COLORS[index % COLORS.length];
          const percentage = chartTotal > 0 ? Math.round((row.amount / chartTotal) * 100) : 0;

          return (
            <div key={row.key} className="flex min-w-0 flex-col gap-1.5">
              <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1 text-[0.8125rem]">
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-bold text-[#211D33]">
                  <span className="mt-0.5 h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
                  <span className="leading-snug">{row.label}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-right font-extrabold tabular-nums leading-snug text-[#211D33]">
                  <span className="block">{percentage.toLocaleString('hu-HU')}%</span>
                  <span className="block text-xs font-medium text-[#6E6A82]">{formatHUF(row.amount)}</span>
                </span>
              </div>
              <ProgressBar value={row.amount} max={chartTotal} size="md" barStyle={{ backgroundColor: color }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
