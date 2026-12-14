'use client';

import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { TrendingUp } from 'lucide-react';
import { EmptyState, InsightPanel } from '@/components/design';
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
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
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
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-border bg-muted/20 px-2 py-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                  Nominális (súlyozott)
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                  {formatPercent(result.weightedNominalPercent)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/20 px-2 py-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                  Infláció (feltételezett)
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                  {formatPercent(result.inflationAssumptionPercent)}
                </p>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/[0.04] px-2 py-3">
                <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                  Reálhozam
                </p>
                <p
                  className={
                    result.weightedRealPercent >= 0
                      ? 'mt-1 text-base font-bold tabular-nums text-primary'
                      : 'mt-1 text-base font-bold tabular-nums text-rose-600'
                  }
                >
                  {formatPercent(result.weightedRealPercent)}
                </p>
              </div>
            </div>
          ) : null}
          <ul className="flex flex-col divide-y divide-border">
            {result.rows.map((row) => (
              <li
                key={row.investmentId}
                className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-xs"
              >
                <span className="min-w-0 font-medium text-foreground">
                  {row.name}
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    {formatHUF(row.principalHuf)} tőke
                  </span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {formatPercent(row.nominalPercent)} −{' '}
                  {formatPercent(result.inflationAssumptionPercent)} ={' '}
                  <span
                    className={
                      row.realPercent >= 0
                        ? 'font-semibold text-foreground'
                        : 'font-semibold text-rose-600'
                    }
                  >
                    {formatPercent(row.realPercent)} reál
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </InsightPanel>
  );
}
