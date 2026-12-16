'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatHUF, formatNumber, shortMonthName } from '@/utils';
import { ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, AreaChart, Area } from 'recharts';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { BarChart3, ChevronRight } from 'lucide-react';
import type { DashboardChartPoint } from '@/helpers/dashboard-types';

type Props = {
  businessEnabled: boolean;
  chartData: DashboardChartPoint[];
  /** Current-month revenue (from the old secondary-metrics strip). */
  currentMonthRevenue?: string;
  businessName?: string;
};

type DisplayPoint = { name: string; amount: number | null };

/** "2026.12" -> "2026. dec." ; unparseable names pass through unchanged. */
function formatMonthLabel(name: string): string {
  const match = /^(\d{4})[.-](\d{1,2})$/.exec(name.trim());
  if (!match) return name;
  const short = shortMonthName(Number(match[2]));
  return short ? `${match[1]}. ${short.toLowerCase()}.` : name;
}

/** Axis ticks with explicit currency unit, HU decimal comma. */
function formatAxisHuf(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${formatNumber(Math.round((value / 1_000_000) * 10) / 10)} M Ft`;
  if (abs >= 1_000) return `${formatNumber(Math.round(value / 1_000))} e Ft`;
  return `${formatNumber(value)} Ft`;
}

/**
 * Display-only: insert explicit null points for calendar months missing between
 * the first and last point, so the line breaks instead of implying a trend
 * across a month with no data. Values themselves are untouched.
 */
function withMissingMonths(data: DashboardChartPoint[]): { points: DisplayPoint[]; hasGap: boolean } {
  const parsed = data.map((point) => {
    const match = /^(\d{4})[.-](\d{1,2})$/.exec(point.name.trim());
    return { index: match ? Number(match[1]) * 12 + (Number(match[2]) - 1) : null, point };
  });
  if (parsed.some((entry) => entry.index === null) || parsed.length < 2) {
    return { points: data.map((point) => ({ name: point.name, amount: point.amount })), hasGap: false };
  }
  const byIndex = new Map(parsed.map((entry) => [entry.index as number, entry.point]));
  const first = Math.min(...byIndex.keys());
  const last = Math.max(...byIndex.keys());
  const points: DisplayPoint[] = [];
  let hasGap = false;
  for (let index = first; index <= last; index += 1) {
    const existing = byIndex.get(index);
    if (existing) {
      points.push({ name: existing.name, amount: existing.amount });
    } else {
      hasGap = true;
      const year = Math.floor(index / 12);
      const month = (index % 12) + 1;
      points.push({ name: `${year}.${String(month).padStart(2, '0')}`, amount: null });
    }
  }
  return { points, hasGap };
}

export function DashboardBusinessChart({ businessEnabled, chartData, currentMonthRevenue, businessName }: Props) {
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)');
    const update = () => setIsNarrow(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const { points, hasGap } = useMemo(() => withMissingMonths(chartData), [chartData]);

  if (!businessEnabled || chartData.length === 0) {
    return null;
  }

  const latest = chartData[chartData.length - 1];
  return (
    <DashboardCollapsiblePanel
      id="business-chart"
      defaultOpen
      collapseOnMobile
      title={businessName || 'Vállalkozás'}
      summary={
        currentMonthRevenue ??
        (latest ? `${formatMonthLabel(latest.name)}: ${formatHUF(latest.amount)}` : undefined)
      }
      description="Tárgyhavi árbevétel · utolsó 6 hónap"
      icon={BarChart3}
      tone="info"
      action={
        <Link
          href="/business"
          className="-my-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 px-2 text-[13px] font-bold text-[#125E9F] hover:underline"
        >
          Vállalkozás <ChevronRight size={13} aria-hidden />
        </Link>
      }
    >
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#5A6B84]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#13233B]">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#1673C4' }} aria-hidden />
            Havi árbevétel (Ft)
          </span>
          {hasGap ? <span>Hiányzó hónapnál a vonal megszakad — arra a hónapra nincs adat.</span> : null}
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <AreaChart data={points} margin={{ top: 4, right: 8, bottom: isNarrow ? 8 : 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#D9E2EF" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              interval={0}
              tickFormatter={formatMonthLabel}
              angle={isNarrow ? -35 : 0}
              textAnchor={isNarrow ? 'end' : 'middle'}
              height={isNarrow ? 44 : 30}
              tick={{ fontSize: 11, fill: '#5A6B84' }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={isNarrow ? 64 : 76}
              tick={{ fontSize: 11, fill: '#5A6B84' }}
              tickFormatter={formatAxisHuf}
            />
            <Tooltip
              wrapperStyle={{ maxWidth: 'calc(100vw - 4rem)', outline: 'none' }}
              contentStyle={{
                background: '#FFFFFF',
                border: '1px solid #D9E2EF',
                borderRadius: 10,
                fontSize: 12,
              }}
              labelFormatter={(label) => formatMonthLabel(String(label ?? ''))}
              formatter={(val) =>
                val === null || val === undefined
                  ? ['Nincs adat erre a hónapra', 'Bevétel']
                  : [formatHUF(Number(val)), 'Bevétel']
              }
            />
            <Area
              type="monotone"
              dataKey="amount"
              name="Bevétel"
              connectNulls={false}
              stroke="#1673C4"
              strokeWidth={2}
              fillOpacity={1}
              fill="#E3EEF9"
              dot={{ r: 3, fill: '#1673C4' }}
              activeDot={{ r: 5, fill: '#1673C4' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </DashboardCollapsiblePanel>
  );
}
