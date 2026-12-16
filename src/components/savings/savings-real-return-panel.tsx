'use client';

import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { IconPod, StatusPill } from '@/components/design';
import { Input } from '@/components/ui/input';
import { computeRealReturn } from '@/calculations/savings-insights';
import { DEFAULT_INFLATION_ASSUMPTION_PERCENT } from '@/config/finance-insights';
import { formatHUF } from '@/utils';
import type { Investment } from '@/types';
import { SavingsEmptyRow, SavingsSection } from './savings-section-header';

function formatPercent(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toLocaleString('hu-HU', { maximumFractionDigits: 2 })}%`;
}

function formatUnsignedPercent(value: number): string {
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
    <SavingsSection
      icon={TrendingUp}
      title="Reálhozam"
      description="Kamat mínusz feltételezett infláció."
      headerAction={
        <label className="flex items-center gap-2 text-[13px] text-[#64748B]">
          <span className="max-sm:hidden">Feltételezett infláció</span>
          <span className="flex items-center gap-1">
            <Input
              type="number"
              step="0.1"
              min="0"
              className="h-11 w-20 tabular-nums sm:h-9"
              aria-label="Feltételezett infláció százalékban"
              {...form.register('inflation')}
            />
            %/év
          </span>
        </label>
      }
    >
      {result.rows.length === 0 ? (
        <SavingsEmptyRow>
          Nincs kamattal rögzített befektetés. Ha állampapírt rögzítesz éves kamattal, itt
          látod a reálhozamát.
        </SavingsEmptyRow>
      ) : (
        <>
          {result.weightedNominalPercent !== null && result.weightedRealPercent !== null ? (
            <p className="border-t border-[#DCE6F2] py-2.5 text-[13px] leading-relaxed text-[#64748B]">
              Súlyozott nominális{' '}
              <b className="tabular-nums text-[#13233A]">
                {formatUnsignedPercent(result.weightedNominalPercent)}
              </b>{' '}
              − infláció{' '}
              <b className="tabular-nums text-[#13233A]">
                {formatUnsignedPercent(result.inflationAssumptionPercent)}
              </b>{' '}
              = reálhozam{' '}
              <b
                className={
                  result.weightedRealPercent >= 0
                    ? 'tabular-nums text-[#15803D]'
                    : 'tabular-nums text-[#C62828]'
                }
              >
                {formatPercent(result.weightedRealPercent)}
              </b>
            </p>
          ) : null}
          <ul>
            {result.rows.map((row) => (
              <li
                key={row.investmentId}
                className="flex min-w-0 items-center gap-3 border-t border-[#DCE6F2] py-2.5 max-sm:gap-2.5"
              >
                <IconPod
                  icon={row.realPercent >= 0 ? TrendingUp : TrendingDown}
                  tone={row.realPercent >= 0 ? 'success' : 'danger'}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-extrabold leading-tight text-[#13233A]" title={row.name}>
                    {row.name}
                  </span>
                  <span className="mt-1 block text-[12.5px] leading-snug text-[#64748B]">
                    Nominális {formatUnsignedPercent(row.nominalPercent)} − infláció{' '}
                    {formatUnsignedPercent(result.inflationAssumptionPercent)} ·{' '}
                    {formatHUF(row.principalHuf)} tőke
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <b
                    className={
                      row.realPercent >= 0
                        ? 'block whitespace-nowrap text-base font-extrabold tabular-nums text-[#15803D] max-sm:text-[15px]'
                        : 'block whitespace-nowrap text-base font-extrabold tabular-nums text-[#C62828] max-sm:text-[15px]'
                    }
                  >
                    {formatPercent(row.realPercent)}
                  </b>
                  <span className="mt-1 block">
                    <StatusPill status={row.realPercent >= 0 ? 'success' : 'danger'}>
                      {row.realPercent >= 0 ? 'Vásárlóerő nő' : 'Vásárlóerő csökken'}
                    </StatusPill>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-2 text-[12.5px] leading-relaxed text-[#64748B]">
        Az infláció feltételezés, nem mért adat — írd át a saját becslésedre. Ez közelítés:
        nominális kamat − infláció.
        {result.unratedCount > 0
          ? ` ${result.unratedCount} befektetés kimaradt, mert nincs rögzített kamata.`
          : ''}
      </p>
    </SavingsSection>
  );
}
