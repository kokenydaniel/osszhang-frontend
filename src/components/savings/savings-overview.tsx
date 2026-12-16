'use client';

import { ChevronRight, Plus } from 'lucide-react';
import classNames from 'classnames';
import type {
  AnnualSetAside,
  NamedEmergencyReserve,
  SavingsHeroTotal,
} from '@/calculations/savings-insights';
import {
  computePurchasingPower,
  emergencyMonthsAfterInflation,
  emergencyTargetAfterInflationHuf,
} from '@/calculations/savings-insights';
import type { EmergencyFund } from '@/calculations/net-worth';
import { formatHUF } from '@/utils';

export interface SavingsEmergencyKpi {
  reserve: NamedEmergencyReserve | null;
  fund: EmergencyFund | null;
  /** Budget/utilities data behind monthly fixed costs is still loading. */
  loading: boolean;
  /** False when the user cannot use the budget module at all. */
  hasFixedCostSource: boolean;
}

function signedHuf(amount: number): string {
  if (amount > 0) return `+${formatHUF(amount)}`;
  if (amount < 0) return `−${formatHUF(Math.abs(amount))}`;
  return formatHUF(0);
}

function monthsLabel(months: number): string {
  const value = months.toLocaleString('hu-HU', { maximumFractionDigits: 1 });
  return `${value} hónap`;
}

function Kpi({
  label,
  value,
  formula,
  valueClassName,
  className,
  action,
}: {
  label: string;
  value: string;
  formula: React.ReactNode;
  valueClassName?: string;
  className?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={classNames(
        'min-w-0 rounded-[12px] border border-[#DCE6F2] bg-[#FBFCFE] p-3 max-sm:p-2.5',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-[0.04em] text-[#64748B]">
          {label}
        </p>
        {action}
      </div>
      <p
        className={classNames(
          'mt-1 break-words text-[21px] font-extrabold leading-tight tabular-nums text-[#0B3D6E] max-sm:text-lg',
          valueClassName,
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 text-[12.5px] leading-snug text-[#64748B]">{formula}</p>
    </div>
  );
}

/**
 * Approved savings overview: the total appears once, with its formula
 * and composition, then three decision KPIs (emergency months,
 * investment ratio, net set aside) — each with its own formula in the
 * user's numbers. Excluded items are named only when they exist.
 */
export function SavingsOverview({
  heroTotal,
  annual,
  year,
  emergency,
  separateOwner,
  sumPersonal,
  sumSeparateOwner,
  investmentRatioExcludedNote,
  inflationPercent,
  isReader,
  onAddGoal,
  onShowExcluded,
}: {
  heroTotal: SavingsHeroTotal;
  annual: AnnualSetAside;
  year: number;
  emergency: SavingsEmergencyKpi;
  separateOwner: string;
  sumPersonal: number;
  sumSeparateOwner: number;
  investmentRatioExcludedNote: boolean;
  /** Effective yearly inflation % (KSH or manual override). */
  inflationPercent: number;
  isReader: boolean;
  onAddGoal: () => void;
  onShowExcluded: () => void;
}) {
  const segments = [
    { label: 'Számlák', amount: heroTotal.accountsHuf, color: 'bg-[#1673C4]' },
    { label: 'Célok', amount: heroTotal.goalsHuf, color: 'bg-[#7FB3DE]' },
    { label: 'Befektetések', amount: heroTotal.investmentsHuf, color: 'bg-[#0B3D6E]' },
  ];
  const positiveTotal = segments.reduce((sum, segment) => sum + Math.max(0, segment.amount), 0);
  const share = (amount: number) =>
    positiveTotal > 0 ? Math.round((Math.max(0, amount) / positiveTotal) * 100) : 0;
  const investmentRatio =
    heroTotal.totalHuf > 0
      ? Math.round((heroTotal.investmentsHuf / heroTotal.totalHuf) * 100)
      : 0;
  const lockedHuf = heroTotal.goalsHuf + heroTotal.investmentsHuf;
  const currentYear = new Date().getFullYear();

  const emergencyKpi = (() => {
    if (!emergency.reserve) {
      return {
        value: 'Nincs cél',
        formula: 'Nincs vésztartalék cél rögzítve, ezért hónapot sem számolunk.',
        action:
          !isReader ? (
            <button
              type="button"
              onClick={onAddGoal}
              aria-label="Vésztartalék cél hozzáadása"
              title="Vésztartalék cél hozzáadása"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#1673C4] text-white transition-colors hover:bg-[#0B3D6E] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] sm:h-8 sm:w-8"
            >
              <Plus size={16} aria-hidden />
            </button>
          ) : undefined,
      };
    }
    if (emergency.loading) {
      return {
        value: '—',
        formula: `${formatHUF(emergency.reserve.amountHuf)} tartalék · a havi fix kiadás betöltése folyamatban.`,
        action: undefined,
      };
    }
    if (!emergency.fund || emergency.fund.monthsCovered === null) {
      return {
        value: formatHUF(emergency.reserve.amountHuf),
        formula: emergency.hasFixedCostSource
          ? 'Tartalék rögzítve, de havi fix kiadás nincs, ezért a hónapok száma nem számolható.'
          : 'Tartalék rögzítve, de a havi fix kiadás nem érhető el, ezért a hónapok száma nem számolható.',
        action: undefined,
      };
    }
    const fund = emergency.fund;
    return {
      value: monthsLabel(fund.monthsCovered ?? 0),
      formula: (
        <>
          {formatHUF(fund.reserve)} ÷ {formatHUF(fund.monthlyFixedCosts)} havi fix kiadás · cél{' '}
          {fund.targetMonths} hónap
          {fund.missingAmount !== null && fund.missingAmount > 0
            ? ` · hiányzik még ${formatHUF(fund.missingAmount)}`
            : ' · cél elérve'}
          {emergency.reserve.accountNames.length > 1
            ? ` · ${emergency.reserve.accountNames.join(' + ')}`
            : ''}
          {inflationPercent > 0 ? (
            <>
              {' '}· {inflationPercent.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%
              inflációval egy év múlva{' '}
              {monthsLabel(
                emergencyMonthsAfterInflation(fund.monthsCovered ?? 0, inflationPercent),
              )}{' '}
              ér, a {fund.targetMonths} hónapos cél akkor{' '}
              {formatHUF(
                emergencyTargetAfterInflationHuf(
                  fund.targetMonths,
                  fund.monthlyFixedCosts,
                  inflationPercent,
                ),
              )}
            </>
          ) : null}
        </>
      ),
      action: undefined,
    };
  })();

  return (
    <section
      aria-label="Megtakarítás összesen"
      className="rounded-[14px] border border-[#DCE6F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,61,110,0.04)] max-sm:p-3.5"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-6">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-[#64748B]">
            Megtakarítás összesen
          </p>
          <p className="mt-1 whitespace-nowrap text-[38px] font-extrabold leading-none tabular-nums text-[#0B3D6E] max-sm:text-[30px]">
            {formatHUF(heroTotal.totalHuf)}
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
            Számlák {formatHUF(heroTotal.accountsHuf)} + célok {formatHUF(heroTotal.goalsHuf)} +
            befektetések {formatHUF(heroTotal.investmentsHuf)}, forintra számolva. Csak a
            beszámító tételek.
          </p>
          {separateOwner ? (
            <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
              Saját és közös {formatHUF(sumPersonal)} · {separateOwner}{' '}
              {formatHUF(sumSeparateOwner)}
            </p>
          ) : null}
          {heroTotal.totalHuf > 0 && inflationPercent > 0
            ? (() => {
                const power = computePurchasingPower(heroTotal.totalHuf, inflationPercent);
                return (
                  <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
                    Vásárlóerő:{' '}
                    {inflationPercent.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%
                    inflációval, ha egy évig nem nő, mai áron{' '}
                    <b className="tabular-nums text-[#13233A]">
                      {formatHUF(power.valueAfterYearInTodayMoneyHuf)}
                    </b>{' '}
                    ér (−{formatHUF(power.lossHuf)}).
                  </p>
                );
              })()
            : null}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-[#64748B]">
            Összetétel
          </p>
          {positiveTotal > 0 ? (
            <>
              <div
                className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-[#E8EFF7]"
                role="img"
                aria-label={`Összetétel: ${segments
                  .map((segment) => `${segment.label} ${formatHUF(segment.amount)} (${share(segment.amount)}%)`)
                  .join(', ')}`}
              >
                {segments.map((segment) =>
                  segment.amount > 0 ? (
                    <span
                      key={segment.label}
                      className={classNames('h-full', segment.color)}
                      style={{ width: `${(segment.amount / positiveTotal) * 100}%` }}
                    />
                  ) : null,
                )}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#64748B]">
                {segments.map((segment) => (
                  <li key={segment.label} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={classNames('h-2.5 w-2.5 rounded-[3px]', segment.color)}
                    />
                    {segment.label} <b className="tabular-nums text-[#13233A]">{share(segment.amount)}%</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
              Még nincs beszámító tétel — amint rögzítesz számlát, célt vagy befektetést, itt
              jelenik meg a megoszlás.
            </p>
          )}
          <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
            Azonnal elérhető (számlák):{' '}
            <b className="tabular-nums text-[#13233A]">{formatHUF(heroTotal.accountsHuf)}</b> ·
            célhoz kötött vagy befektetett:{' '}
            <b className="tabular-nums text-[#13233A]">{formatHUF(lockedHuf)}</b>
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 max-sm:gap-2.5 lg:grid-cols-3">
        <Kpi label="Vésztartalék" value={emergencyKpi.value} formula={emergencyKpi.formula} action={emergencyKpi.action} />
        <Kpi
          label="Befektetési arány"
          value={`${investmentRatio}%`}
          formula={
            <>
              {formatHUF(heroTotal.investmentsHuf)} ÷ {formatHUF(heroTotal.totalHuf)}
              {investmentRatioExcludedNote
                ? ' · csak a beszámító befektetések számítanak bele'
                : ''}
            </>
          }
        />
        <Kpi
          label={year === currentYear ? 'Idén nettó félretett' : `${year} nettó félretett`}
          value={signedHuf(annual.totalNetHuf)}
          valueClassName={
            annual.totalNetHuf > 0
              ? 'text-[#15803D]'
              : annual.totalNetHuf < 0
                ? 'text-[#C62828]'
                : undefined
          }
          formula={`Elrakva ${formatHUF(annual.totalDepositedHuf)} − kivéve ${formatHUF(annual.totalWithdrawnHuf)}`}
          className="max-lg:col-span-2"
        />
      </div>

      {heroTotal.excludedCount > 0 || heroTotal.missingFxCurrencies.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] leading-relaxed text-[#64748B]">
          <p>
            {heroTotal.excludedCount > 0
              ? `${heroTotal.excludedCount} tétel nem számít bele (${formatHUF(heroTotal.excludedHuf)}).`
              : null}
            {heroTotal.excludedCount > 0 && heroTotal.missingFxCurrencies.length > 0 ? ' ' : null}
            {heroTotal.missingFxCurrencies.length > 0
              ? `Árfolyam hiányában kimaradt: ${heroTotal.missingFxCurrencies.join(', ')}.`
              : null}
          </p>
          {heroTotal.excludedCount > 0 ? (
            <button
              type="button"
              onClick={onShowExcluded}
              className="inline-flex min-h-11 items-center gap-0.5 font-extrabold text-[#1673C4] hover:text-[#0B3D6E] sm:min-h-8"
            >
              Melyik? <ChevronRight size={15} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
