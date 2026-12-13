'use client';

import { formatNumber } from '@/utils';
import type { MeterChartPoint } from '@/calculations/meters';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    color?: string;
    dataKey?: string | number;
    payload?: MeterChartPoint;
  }>;
  label?: string;
}

export const CustomTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (active && payload && payload.length) {
    return (
      <div className="max-w-[calc(100vw-2rem)] rounded-md bg-popover border border-border px-3 py-2 shadow-md">
        <p className="text-[0.65rem] font-medium text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
        <div className="flex flex-col gap-1">
          {payload.map((entry, i) => {
            const point = entry.payload;
            const isCurrent = entry.dataKey === 'idei';
            const partial = point ? (isCurrent ? point.ideiPartial : point.tavalyiPartial) : false;
            const coveredDays = point
              ? isCurrent
                ? point.ideiCoveredDays
                : point.tavalyiCoveredDays
              : null;
            const estimated = point ? (isCurrent ? point.ideiEstimated : point.tavalyiEstimated) : false;
            const provisional = point
              ? isCurrent
                ? point.ideiProvisional
                : point.tavalyiProvisional
              : false;
            return (
              <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
                <span className="text-foreground/70">{entry.name}:</span>
                <span className="font-semibold tabular-nums" style={{ color: entry.color }}>
                  {partial || estimated ? '~' : ''}
                  {formatNumber(entry.value)}
                </span>
                {provisional && point && coveredDays !== null ? (
                  <span className="text-muted-foreground">
                    előzetes AI-becslés ({coveredDays}/{point.daysInMonth} nap)
                  </span>
                ) : partial && point && coveredDays !== null ? (
                  <span className="text-muted-foreground">
                    részleges ({coveredDays}/{point.daysInMonth} nap)
                  </span>
                ) : estimated ? (
                  <span className="text-muted-foreground">AI-minta alapján felosztva</span>
                ) : null}
              </div>
            );
          })}
        </div>
        <p className="mt-1 text-[0.65rem] text-muted-foreground">Naptári hónapra felosztott érték</p>
      </div>
    );
  }
  return null;
};
