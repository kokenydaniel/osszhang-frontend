'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatHUF, formatNumber, shortMonthName } from '@/utils';
import { ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, AreaChart, Area } from 'recharts';
import { Section } from '@/components/design';
import { ChevronRight } from 'lucide-react';
import type { DashboardChartPoint } from '@/helpers/dashboard-types';

type Props = {
  businessEnabled: boolean;
  chartData: DashboardChartPoint[];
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

export function DashboardBusinessChart({ businessEnabled, chartData }: Props) {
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

  return (
    <Section
      title="Árbevétel · utolsó 6 hónap"
      description="Vállalkozás havi forgalom trend"
      action={
        <Link
          href="/business"
          className="text-xs font-medium text-primary hover:underline shrink-0 inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 px-2 -my-2"
        >
          Vállalkozás <ChevronRight size={11} />
        </Link>
      }
    >
      <div className="rounded-lg border border-border bg-card p-3 sm:p-4">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'oklch(0.55 0.22 275)' }} aria-hidden />
            Havi bevétel (Ft)
          </span>
          <span>Érintésre / kattintásra a pontos havi összeg jelenik meg.</span>
          {hasGap ? <span>Hiányzó hónapnál a vonal megszakad — arra a hónapra nincs adat.</span> : null}
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={points} margin={{ top: 4, right: 8, bottom: isNarrow ? 8 : 0, left: 0 }}>
            <defs>
              <linearGradient id="aG" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="oklch(0.55 0.22 275)" stopOpacity={0.18} />
                <stop offset="95%" stopColor="oklch(0.55 0.22 275)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(0.92 0.004 250)" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              interval={0}
              tickFormatter={formatMonthLabel}
              angle={isNarrow ? -35 : 0}
              textAnchor={isNarrow ? 'end' : 'middle'}
              height={isNarrow ? 44 : 30}
              tick={{ fontSize: isNarrow ? 10 : 11, fill: 'oklch(0.50 0.012 260)' }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={isNarrow ? 64 : 76}
              tick={{ fontSize: 11, fill: 'oklch(0.50 0.012 260)' }}
              tickFormatter={formatAxisHuf}
            />
            <Tooltip
              contentStyle={{
                background: 'oklch(0.995 0.002 250)',
                border: '1px solid oklch(0.92 0.004 250)',
                borderRadius: 8,
                fontSize: 12,
                boxShadow: '0 4px 12px rgb(0 0 0 / 0.06)',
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
              stroke="oklch(0.55 0.22 275)"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#aG)"
              dot={{ r: 3, fill: 'oklch(0.55 0.22 275)' }}
              activeDot={{ r: 5, fill: 'oklch(0.55 0.22 275)' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}
