'use client';

import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { IconPod, StatusPill } from '@/components/design';
import { Input } from '@/components/ui/input';
import { computeRealReturn } from '@/calculations/savings-insights';
import type { InflationRate } from '@/lib/api-client';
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

const MONTH_NAMES = [
  'január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december',
];

function periodLabel(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return year && month >= 1 && month <= 12
    ? `${year}. ${MONTH_NAMES[month - 1]}`
    : period;
}

/**
 * Reálhozam: nominal rate minus inflation. Inflation comes from KSH
 * automatically (source and reference month shown below); typing over
 * it switches the whole savings page to the manual value, and the KSH
 * value can be restored with one tap. When KSH is unreachable the
 * labelled default assumption is used and said so.
 */
export function SavingsRealReturnPanel({
  investments,
  inflationPercent,
  kshInflation,
  inflationLoaded,
  manualInflation,
  onManualInflationChange,
}: {
  investments: Investment[];
  inflationPercent: number;
  kshInflation: InflationRate | null;
  inflationLoaded: boolean;
  manualInflation: number | null;
  onManualInflationChange: (value: number | null) => void;
}) {
  const form = useForm<{ inflation: string }>({
    defaultValues: { inflation: String(inflationPercent) },
  });
  // Keep the input in sync when the KSH value arrives or is restored,
  // without fighting the user while they type a manual value.
  useEffect(() => {
    if (manualInflation === null) {
      form.setValue('inflation', String(inflationPercent));
    }
  }, [form, inflationPercent, manualInflation]);

  const result = useMemo(
    () => computeRealReturn(investments, inflationPercent),
    [investments, inflationPercent],
  );

  return (
    <SavingsSection
      icon={TrendingUp}
      title="Reálhozam"
      description="Kamat mínusz infláció, KSH adatból."
      headerAction={
        <span className="flex items-center gap-2 text-[13px] text-[#64748B]">
          <label className="flex items-center gap-2">
            <span className="max-sm:hidden">
              {manualInflation !== null ? 'Kézi infláció' : 'Infláció (KSH)'}
            </span>
            <span className="flex items-center gap-1">
              <Input
                type="number"
                step="0.1"
                min="0"
                className="h-11 w-20 tabular-nums sm:h-9"
                aria-label="Infláció százalékban, kézzel átírható"
                {...form.register('inflation', {
                  onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                    const parsed = Number(event.target.value.replace(',', '.'));
                    onManualInflationChange(Number.isFinite(parsed) ? parsed : null);
                  },
                })}
              />
              %/év
            </span>
          </label>
          {manualInflation !== null && kshInflation ? (
            <button
              type="button"
              onClick={() => onManualInflationChange(null)}
              className="inline-flex min-h-11 items-center font-extrabold text-[#1673C4] hover:text-[#0B3D6E] sm:min-h-8"
            >
              KSH érték
            </button>
          ) : null}
        </span>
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
        {kshInflation ? (
          <>
            Forrás:{' '}
            <a
              href={kshInflation.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-[#1673C4] underline-offset-2 hover:underline"
            >
              {kshInflation.source}
            </a>
            , {periodLabel(kshInflation.period)}: éves{' '}
            {formatUnsignedPercent(kshInflation.yearOverYearPercent)}
            {kshInflation.monthOverMonthPercent !== null
              ? `, havi ${formatUnsignedPercent(kshInflation.monthOverMonthPercent)}`
              : ''}
            {kshInflation.stale ? ' (utolsó ismert érték, a KSH most nem érhető el)' : ''}.{' '}
          </>
        ) : inflationLoaded ? (
          <>A KSH adat most nem érhető el, ezért kézi értékkel számolunk. </>
        ) : (
          <>KSH infláció betöltése… </>
        )}
        {manualInflation !== null
          ? 'Most a kézzel beírt értékkel számolunk az egész oldalon. '
          : 'Átírhatod kézi értékre, akkor az egész oldal azzal számol. '}
        Közelítés: nominális kamat − infláció, mintha az infláció így maradna.
        {result.unratedCount > 0
          ? ` ${result.unratedCount} befektetés kimaradt, mert nincs rögzített kamata.`
          : ''}
      </p>
    </SavingsSection>
  );
}
