'use client';

import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { EmptyState, IconPod, InsightPanel, StatusPill } from '@/components/design';
import { Input } from '@/components/ui/input';
import { computeRealReturn } from '@/calculations/savings-insights';
import { DEFAULT_INFLATION_ASSUMPTION_PERCENT } from '@/config/finance-insights';
import { formatHUF } from '@/utils';
import type { Investment } from '@/types';

function formatPercent(value: number): string {
  return `${value.toLocaleString('hu-HU', { maximumFractionDigits: 2 })}%`;
}

/**
 * Reálhozam: nominal rate minus a labelled, editable inflation
 * assumption. The assumption is never presented as measured data.
 */
export function SavingsRealReturnPanel({ investments }: { investments: Investment[] }) {
  const form = useForm<{ inflation: string }>({
    defaultValues: { inflation: String(DEFAULT_INFLATION_ASSUMPTION_PERCENT) },
  });
  const inflationRaw = useWatch({ control: form.control, name: 'inflation' });
  const inflation = Number(String(inflationRaw).replace(',', '.'));
  const inflationAssumption = Number.isFinite(inflation) ? inflation : 0;

  const result = useMemo(
    () => computeRealReturn(investments, inflationAssumption),
    [investments, inflationAssumption],
  );

  return (
    <InsightPanel
      title="Reálhozam"
      description="Nominális kamat mínusz feltételezett infláció — ennyivel nő a pénzed vásárlóereje."
      icon={TrendingUp}
      action={
        <label className="flex items-center gap-2 text-[13px] text-[#6E6A82]">
          Feltételezett infláció
          <span className="flex items-center gap-1">
            <Input
              type="number"
              step="0.1"
              min="0"
              className="h-9 w-20 tabular-nums"
              aria-label="Feltételezett infláció százalékban"
              {...form.register('inflation')}
            />
            %/év
          </span>
        </label>
      }
      footer={
        <>
          Az infláció feltételezés, nem mért adat — írd át a saját becslésedre. A
          reálhozam közelítés: nominális kamat − infláció.
          {result.unratedCount > 0
            ? ` ${result.unratedCount} befektetés kimaradt, mert nincs rögzített kamata.`
            : ''}
        </>
      }
    >
      {result.rows.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="Nincs kamattal rögzített befektetés"
          description="Ha állampapírt rögzítesz éves kamattal, itt látod a reálhozamát."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {result.weightedNominalPercent !== null &&
          result.weightedRealPercent !== null ? (
            <div className="grid grid-cols-3 gap-2 text-center [&>*]:min-w-0 [&_p]:break-words">
              <div className="rounded-[10px] border border-[#E6E3F2] bg-white px-1.5 py-3 sm:px-2">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                  Nominális (súlyozott)
                </p>
                <p className="mt-1 text-[21px] max-sm:text-lg font-extrabold tabular-nums text-[#211D33]">
                  {formatPercent(result.weightedNominalPercent)}
                </p>
              </div>
              <div className="rounded-[10px] border border-[#E6E3F2] bg-white px-1.5 py-3 sm:px-2">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                  Infláció (feltételezett)
                </p>
                <p className="mt-1 text-[21px] max-sm:text-lg font-extrabold tabular-nums text-[#211D33]">
                  {formatPercent(result.inflationAssumptionPercent)}
                </p>
              </div>
              <div className="rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD] px-1.5 py-3 sm:px-2">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                  Reálhozam
                </p>
                <p
                  className={
                    result.weightedRealPercent >= 0
                      ? 'mt-1 text-[21px] max-sm:text-lg font-extrabold tabular-nums text-[#5748D6]'
                      : 'mt-1 text-[21px] max-sm:text-lg font-extrabold tabular-nums text-[#DE3B4B]'
                  }
                >
                  {formatPercent(result.weightedRealPercent)}
                </p>
              </div>
            </div>
          ) : null}
          <ul className="flex flex-col divide-y divide-[#E6E3F2]">
            {result.rows.map((row) => (
              <li
                key={row.investmentId}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5 text-[13px]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconPod
                    icon={row.realPercent >= 0 ? TrendingUp : TrendingDown}
                    tone={row.realPercent >= 0 ? 'success' : 'danger'}
                  />
                  <span className="min-w-0 font-bold text-[#211D33]">
                    {row.name}
                    <span className="ml-1.5 font-normal text-[#6E6A82]">
                      {formatHUF(row.principalHuf)} tőke
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-2 tabular-nums text-[#6E6A82]">
                  {formatPercent(row.nominalPercent)} −{' '}
                  {formatPercent(result.inflationAssumptionPercent)} =
                  <StatusPill status={row.realPercent >= 0 ? 'success' : 'danger'}>
                    {formatPercent(row.realPercent)} reál
                  </StatusPill>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </InsightPanel>
  );
}
