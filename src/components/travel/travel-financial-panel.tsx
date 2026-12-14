'use client';

import classNames from 'classnames';
import { DisclosureSection } from './travel-disclosure';
import { IconPod, ProgressBar, StatusPill, type IconPodTone } from '@/components/design';
import { Landmark, PiggyBank, Target, TrendingUp, type LucideIcon } from 'lucide-react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { HELP } from '@/config/help';
import { formatCurrency, formatHUF } from '@/utils';
import type {
  AiTravelEligibleSavingsItem,
  AiTravelExcludedSavingsItem,
  AiTravelFinancialFit,
} from '@/types/ai';
import type { ReactNode } from 'react';

type TravelFinancialPanelProps = {
  financialFit?: AiTravelFinancialFit;
};

type FinancialFitCardProps = {
  label: string;
  info: ReactNode;
  value: ReactNode;
  valueClassName?: string;
  children?: ReactNode;
};

function FinancialFitCard({ label, info, value, valueClassName, children }: FinancialFitCardProps) {
  return (
    <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-4">
      <div className="flex items-center gap-1 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
        <span>{label}</span>
        <InfoTooltip content={info} label={`${label} – további információ`} />
      </div>
      <p className={classNames('mt-1 text-[17px] font-extrabold tabular-nums text-[#211D33]', valueClassName)}>
        {value}
      </p>
      {children}
    </div>
  );
}

function savingsKindLabel(kind: AiTravelEligibleSavingsItem['kind']): string {
  switch (kind) {
    case 'goal':
      return 'cél';
    case 'investment':
      return 'befektetés';
    default:
      return 'számla';
  }
}

function savingsKindVisual(kind: AiTravelEligibleSavingsItem['kind']): {
  icon: LucideIcon;
  tone: IconPodTone;
} {
  switch (kind) {
    case 'goal':
      return { icon: Target, tone: 'primary' };
    case 'investment':
      return { icon: TrendingUp, tone: 'success' };
    default:
      return { icon: Landmark, tone: 'info' };
  }
}

function exclusionReasonLabel(reason: AiTravelExcludedSavingsItem['reason']): string {
  switch (reason) {
    case 'state_treasury':
      return 'Államkincstár';
    case 'separate_owner':
      return 'külön csoport';
    default:
      return 'kimarad';
  }
}

function formatSavingsItemAmount(item: AiTravelEligibleSavingsItem): string {
  const currency = (item.currency ?? 'HUF').toUpperCase();
  if (currency !== 'HUF' && item.amount_native != null) {
    return `${formatCurrency(item.amount_native, currency)} ≈ ${formatHUF(item.amount_huf)}`;
  }

  return formatHUF(item.amount_huf);
}

function savingsItemKey(item: AiTravelEligibleSavingsItem, index: number): string {
  if (item.id) return item.id;

  return `${item.kind}-${item.label}-${item.currency ?? 'HUF'}-${item.amount_native ?? item.amount_huf}-${index}`;
}

function compactFinancialSummary(financialFit: AiTravelFinancialFit): string {
  const tripCost = financialFit.trip_cost_huf ?? 0;
  const available = financialFit.available_for_trip_huf ?? 0;
  const verdict = financialFit.fits_current_budget ? 'Belefér' : 'Nem fér bele';

  return `${verdict} · Hátralévő ${formatHUF(tripCost)} · Rendelkezésre ${formatHUF(available)}`;
}

export function TravelFinancialPanel({ financialFit }: TravelFinancialPanelProps) {
  if (!financialFit) return null;

  const showMonthlySavings =
    financialFit.has_savings_schedule !== false &&
    financialFit.required_monthly_savings_huf != null &&
    !financialFit.can_pay_now;

  const travelSavings = financialFit.travel_eligible_savings_huf ?? 0;
  const savingsItems = financialFit.travel_eligible_savings_items ?? [];
  const countInSavingsTotal = financialFit.count_in_savings_total_huf ?? 0;
  const excludedItems = financialFit.travel_excluded_savings_items ?? [];
  const excludedTotal = financialFit.travel_excluded_savings_huf ?? 0;
  const monthlyCapacity = financialFit.monthly_savings_capacity_huf ?? 0;
  const monthlyBreakdown = financialFit.monthly_surplus_breakdown ?? [];

  return (
    <DisclosureSection
      id="financial-fit"
      title="Belefér?"
      statusLabel={financialFit.fits_current_budget ? 'Belefér' : 'Nem fér bele'}
      statusTone={financialFit.fits_current_budget ? 'success' : 'warning'}
      summary={formatHUF(financialFit.trip_cost_huf ?? 0)}
      description={compactFinancialSummary(financialFit)}
      className={financialFit.fits_current_budget ? 'border-[#1E9E6A]/40' : 'border-[#E8890C]/50'}
    >
      <div className="flex items-center gap-1 text-xs text-muted-foreground -mt-1 mb-2">
        <span>Részletes kimutatás</span>
        <InfoTooltip content={HELP.travel.financialFit} label="Belefér – további információ" />
      </div>

      <p className="text-sm leading-relaxed text-[#6E6A82]">{financialFit.summary}</p>

      <div className="mt-3 rounded-[10px] border border-[#E6E3F2] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#211D33]">
            <IconPod icon={PiggyBank} tone={financialFit.fits_current_budget ? 'success' : 'warning'} />
            Fedezet a hátralévő költségre
          </span>
          <StatusPill status={financialFit.fits_current_budget ? 'success' : 'warning'} dot>
            {financialFit.fits_current_budget ? 'Belefér' : 'Nem fér bele'}
          </StatusPill>
        </div>
        <ProgressBar
          value={financialFit.available_for_trip_huf ?? 0}
          max={financialFit.trip_cost_huf ?? 0}
          size="md"
          tone="thresholds"
          className="mt-3"
        />
        <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[13px] text-[#6E6A82]">
          <span>Rendelkezésre: {formatHUF(financialFit.available_for_trip_huf ?? 0)}</span>
          <span>Hátralévő költség: {formatHUF(financialFit.trip_cost_huf ?? 0)}</span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <FinancialFitCard
          label="Marad"
          info={HELP.travel.financialFitDisposable}
          value={formatHUF(financialFit.disposable_remaining_huf ?? 0)}
          valueClassName={(financialFit.disposable_remaining_huf ?? 0) < 0 ? 'text-[#DE3B4B]' : undefined}
        />
        <FinancialFitCard
          label="Utazásra számítható megtakarítás"
          info={HELP.travel.financialFitTravelSavings}
          value={formatHUF(travelSavings)}
        >
          {countInSavingsTotal > 0 ? (
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              Bekapcsolva: {formatHUF(countInSavingsTotal)}
              {excludedTotal > 0 ? ` · kimarad: ${formatHUF(excludedTotal)}` : ''}
            </p>
          ) : null}
          {savingsItems.length > 0 ? (
            <ul className="mt-2 flex flex-col border-t border-[#E6E3F2] pt-1 text-[13px]">
              {savingsItems.map((item, index) => {
                const visual = savingsKindVisual(item.kind);
                return (
                  <li
                    key={savingsItemKey(item, index)}
                    className="flex items-center gap-2.5 border-b border-[#E6E3F2] py-2 last:border-0"
                  >
                    <IconPod icon={visual.icon} tone={visual.tone} />
                    <span className="min-w-0 flex-1 truncate text-[#211D33]">
                      {item.label}
                      <span className="ml-1 text-[#6E6A82]">({savingsKindLabel(item.kind)})</span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-[#211D33]">
                      {formatSavingsItemAmount(item)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {excludedItems.length > 0 ? (
            <ul className="mt-2 space-y-1.5 border-t border-dashed border-[#E6E3F2] pt-2 text-[13px]">
              <li>
                <StatusPill status="neutral">Kimarad</StatusPill>
              </li>
              {excludedItems.map((item, index) => (
                <li key={`ex-${savingsItemKey(item, index)}`} className="flex flex-wrap justify-between gap-x-2 gap-y-1">
                  <span className="min-w-0 truncate text-muted-foreground">
                    {item.label}
                    <span className="ml-1">({exclusionReasonLabel(item.reason)})</span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap tabular-nums text-[#6E6A82]">
                    {formatSavingsItemAmount(item)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </FinancialFitCard>
        <FinancialFitCard
          label="Rendelkezésre áll összesen"
          info={HELP.travel.financialFitAvailable}
          value={formatHUF(financialFit.available_for_trip_huf ?? 0)}
        />
        <FinancialFitCard
          label="Hátralévő utazási költség"
          info={HELP.travel.financialFitTripCost}
          value={formatHUF(financialFit.trip_cost_huf ?? 0)}
        >
          {showMonthlySavings ? (
            <p className="mt-1 flex items-center gap-1 text-[13px] font-medium text-[#9A5F04]">
              <span>
                Havi félretétel ({financialFit.months} hó):{' '}
                {formatHUF(financialFit.required_monthly_savings_huf ?? 0)}
              </span>
              <InfoTooltip
                content={HELP.travel.financialFitMonthlyRequired}
                label="Havi félretétel – további információ"
              />
            </p>
          ) : null}
        </FinancialFitCard>
      </div>

      {showMonthlySavings || monthlyCapacity > 0 ? (
        <div className="mt-3 rounded-[10px] border border-[#E6E3F2] bg-white p-4 text-sm">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>Becsült havi kapacitás</span>
            <InfoTooltip
              content={HELP.travel.financialFitMonthlyCapacity}
              label="Becsült havi kapacitás – további információ"
            />
          </div>
          <p className="mt-1 text-[17px] font-extrabold tabular-nums text-[#211D33]">{formatHUF(monthlyCapacity)}</p>
          {monthlyBreakdown.length > 0 ? (
            <ul className="mt-2 space-y-1.5 border-t border-border/60 pt-2 text-xs">
              {monthlyBreakdown.map((month) => (
                <li key={month.label} className="flex flex-wrap justify-between gap-x-2 gap-y-1">
                  <span className="text-muted-foreground">{month.label}</span>
                  <span className="shrink-0 whitespace-nowrap tabular-nums">
                    {formatHUF(month.income_huf)} − {formatHUF(month.expense_huf)} ={' '}
                    <span
                      className={classNames(
                        'font-medium',
                        month.surplus_huf < 0 ? 'text-[#DE3B4B]' : 'text-[#211D33]',
                      )}
                    >
                      {formatHUF(month.surplus_huf)}
                    </span>
                  </span>
                </li>
              ))}
              <li className="flex flex-wrap justify-between gap-x-2 gap-y-1 border-t border-[#E6E3F2] pt-1 font-medium">
                <span>Átlag</span>
                <span className="tabular-nums">{formatHUF(monthlyCapacity)}</span>
              </li>
            </ul>
          ) : null}
        </div>
      ) : null}
    </DisclosureSection>
  );
}
