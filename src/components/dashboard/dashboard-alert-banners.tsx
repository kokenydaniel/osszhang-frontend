'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import classNames from 'classnames';
import { AlertCircle, AlertTriangle, ChevronRight, Info } from 'lucide-react';
import { formatHUF } from '@/utils';
import { formatPocketMoneyInterestAlertTotal } from '@/helpers/dashboard-pocket-money-alert';
import { pocketMoneyCalculations } from '@/calculations/pocket-money';
import type { UtilityBill, Meter } from '@/types';
import type { DashboardModuleAccess } from '@/helpers/dashboard-types';
import type { MissedIncomeSummary } from '@/calculations/budget-income';
import { DashboardMissedIncomeBanner } from '@/components/budget/budget-missed-income-banner';
import type { DashboardPocketMoneyInterestAlert } from '@/helpers/dashboard-pocket-money-alert';
import type { DashboardBusinessTaxAlert } from '@/helpers/dashboard-business-tax-alert';
import type { InsuranceUpcomingReminder } from '@/types/insurance';
import type { RentalOverdueRent } from '@/types/rental';
import type { AiUtilityAnomalies } from '@/types';

type Props = {
  /** Overdue unpaid items of the month (budget view); count + HUF total. */
  overdueItemsCount: number;
  overdueItemsTotal: number;
  overdueUnpaidBills: UtilityBill[];
  missedIncomeSummary: MissedIncomeSummary | null;
  canUse: DashboardModuleAccess;
  receivablesOutstanding: number;
  receivablesOpenContactCount: number;
  insuranceUpcoming: InsuranceUpcomingReminder[];
  insuranceReminderDays: number;
  rentalOverdueRents: RentalOverdueRent[];
  rentalOverdueGraceDays: number;
  pocketMoneyInterestAlert: DashboardPocketMoneyInterestAlert | null;
  businessTaxAlert: DashboardBusinessTaxAlert | null;
  aiUtilityAnomalies: AiUtilityAnomalies | null;
  canLoadUtilityAnomalies: boolean;
  financialDataReady: boolean;
  missingMeters: Meter[];
};

type Severity = 'danger' | 'warning' | 'info';

const SEVERITY_STYLES: Record<
  Severity,
  { row: string; dot: string; icon: typeof AlertCircle }
> = {
  danger: { row: 'border-[#F3C6C6] bg-[#FDECEC] text-[#7A1F1F]', dot: 'bg-[#C62828]', icon: AlertCircle },
  warning: { row: 'border-[#F0DDB8] bg-[#FFF3E0] text-[#7C4A03]', dot: 'bg-[#D97706]', icon: AlertTriangle },
  info: { row: 'border-[#D9E2EF] bg-[#E3EEF9] text-[#0B3D6E]', dot: 'bg-[#1673C4]', icon: Info },
};

/**
 * One compact line per problem (details expand in place), severity
 * order: danger, then warning, then info. Rendered only when
 * something is actually wrong. The rezsi debt is not repeated here —
 * it lives once in the settlement panel.
 */
function AlertRow({
  severity,
  children,
  href,
  linkLabel,
  detail,
}: {
  severity: Severity;
  children: ReactNode;
  href: string;
  linkLabel: string;
  detail?: ReactNode;
}) {
  const style = SEVERITY_STYLES[severity];
  const Icon = style.icon;
  const line = (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
      <span
        aria-hidden
        className={classNames(
          'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-white',
          style.dot,
        )}
      >
        <Icon size={13} strokeWidth={2.5} />
      </span>
      <span className="min-w-0 text-sm">{children}</span>
    </span>
  );
  const link = (
    <Link
      href={href}
      className="inline-flex min-h-11 shrink-0 items-center gap-0.5 px-1 text-[13px] font-extrabold text-[#125E9F] hover:underline"
    >
      {linkLabel} <ChevronRight size={13} aria-hidden />
    </Link>
  );

  if (!detail) {
    return (
      <div
        className={classNames(
          'flex min-w-0 items-center gap-2 rounded-[12px] border px-3.5 py-1.5',
          style.row,
        )}
      >
        {line}
        {link}
      </div>
    );
  }
  return (
    <details className={classNames('min-w-0 rounded-[12px] border px-3.5 py-1.5', style.row)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        {line}
        <span className="shrink-0 text-[13px] font-extrabold text-[#125E9F]">Részletek</span>
      </summary>
      <div className="pb-2 pl-[32px] text-sm leading-relaxed">
        {detail}
        <div>{link}</div>
      </div>
    </details>
  );
}

export function DashboardAlertBanners({
  overdueItemsCount,
  overdueItemsTotal,
  overdueUnpaidBills,
  missedIncomeSummary,
  canUse,
  receivablesOutstanding,
  receivablesOpenContactCount,
  insuranceUpcoming,
  insuranceReminderDays,
  rentalOverdueRents,
  rentalOverdueGraceDays,
  pocketMoneyInterestAlert,
  businessTaxAlert,
  aiUtilityAnomalies,
  canLoadUtilityAnomalies,
  financialDataReady,
  missingMeters,
}: Props) {
  if (!financialDataReady) {
    return null;
  }

  const showOverdueItems = overdueItemsCount > 0 && canUse('budget');
  const showUtilitiesOverdue =
    overdueUnpaidBills.length > 0 && canUse('utilities') && !canUse('budget');
  const showMissingMeters = missingMeters.length > 0 && canUse('utilities');
  const showRentalOverdue = rentalOverdueRents.length > 0 && canUse('rental');
  const showMissedIncome = !!missedIncomeSummary && canUse('budget');
  const showReceivables = receivablesOutstanding > 0.005 && canUse('receivables');
  const insuranceOverdue = insuranceUpcoming.filter((item) => item.overdue);
  const showInsurance = insuranceUpcoming.length > 0 && canUse('insurance');
  const showBusinessTax = !!businessTaxAlert && canUse('business');
  const showMetersAnomalies =
    canLoadUtilityAnomalies && !!aiUtilityAnomalies?.anomalies?.length;
  const showPocketMoney = !!pocketMoneyInterestAlert && canUse('pocket_money');

  const hasAny =
    showOverdueItems ||
    showUtilitiesOverdue ||
    showMissingMeters ||
    showRentalOverdue ||
    showMissedIncome ||
    showReceivables ||
    showInsurance ||
    showBusinessTax ||
    showMetersAnomalies ||
    showPocketMoney;
  if (!hasAny) {
    return null;
  }

  return (
    <section aria-label="Figyelmeztetések" className="flex min-w-0 flex-col gap-2">
      {/* Danger */}
      {showOverdueItems ? (
        <AlertRow severity="danger" href="/budget" linkLabel="Megnézem">
          <b>
            {overdueItemsCount} lejárt tétel:{' '}
            <span className="whitespace-nowrap tabular-nums">{formatHUF(overdueItemsTotal)}</span>
          </b>
        </AlertRow>
      ) : null}
      {showUtilitiesOverdue ? (
        <AlertRow severity="danger" href="/rezsi-es-kozmuvek?view=bills" linkLabel="Rezsi és közművek">
          <b>{overdueUnpaidBills.length} lejárt, kifizetetlen rezsi-tétel</b>
        </AlertRow>
      ) : null}
      {showMissingMeters ? (
        <AlertRow
          severity="danger"
          href="/rezsi-es-kozmuvek?view=meters"
          linkLabel="Mérőórák"
          detail={
            <ul className="list-disc space-y-1 pl-5">
              {missingMeters.map((meter) => (
                <li key={meter.id}>
                  <b>{meter.name}</b> ({meter.location || 'Nincs helyszín'})
                </li>
              ))}
            </ul>
          }
        >
          <b>Aktuális leolvasások esedékesek:</b> {missingMeters.length} órához hiányzik a
          tárgyhavi állás
        </AlertRow>
      ) : null}
      {showRentalOverdue ? (
        <AlertRow
          severity="danger"
          href="/rental"
          linkLabel="Bérbeadás"
          detail={
            <>
              <p>
                Esedékesség után (
                {rentalOverdueGraceDays > 0
                  ? `${rentalOverdueGraceDays} nap türelmi idő után`
                  : 'azonnal'}
                ) hiányzik a teljes összeg; részleges befizetésnél a hátralék továbbra is
                figyelmeztet.
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {rentalOverdueRents.map((item) => (
                  <li key={`${item.propertyId}-${item.incomeEntryId ?? item.dueDate}`}>
                    {item.name}
                    {item.tenantName ? ` · ${item.tenantName}` : ''} · {item.daysOverdue} napja
                    lejárt
                  </li>
                ))}
              </ul>
            </>
          }
        >
          <b>Lejárt bérleti díj:</b> {rentalOverdueRents.length} tétel
        </AlertRow>
      ) : null}

      {/* Warning */}
      {showMissedIncome ? <DashboardMissedIncomeBanner summary={missedIncomeSummary} /> : null}
      {showReceivables ? (
        <AlertRow severity="warning" href="/receivables" linkLabel="Részletek">
          <b>
            Kintlévőség:{' '}
            <span className="whitespace-nowrap tabular-nums">
              {formatHUF(receivablesOutstanding)}
            </span>
          </b>{' '}
          ·{' '}
          {receivablesOpenContactCount === 1
            ? '1 személynél van hátralék'
            : `${receivablesOpenContactCount} személynél van hátralék`}
        </AlertRow>
      ) : null}
      {showInsurance && insuranceOverdue.length > 0 ? (
        <AlertRow
          severity="warning"
          href="/insurance"
          linkLabel="Részletek"
          detail={
            <>
              <p>A következő {insuranceReminderDays} napban esedékes események (beállítások szerint):</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {[...insuranceUpcoming]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((item) => (
                    <li key={`${item.policyId}-${item.kind}-${item.date}`}>
                      {item.policyName} · {item.kindLabel} · {item.date.replace(/-/g, '.')}
                      {item.overdue ? ' · lejárt' : ` · ${item.daysUntil} nap múlva`}
                    </li>
                  ))}
              </ul>
            </>
          }
        >
          <b>
            {insuranceOverdue.length > 0
              ? `Lejárt biztosítási esemény: ${insuranceOverdue.length} db`
              : 'Közelgő biztosítási megújítások és lejáratok'}
          </b>{' '}
          · {insuranceUpcoming.length} esemény
        </AlertRow>
      ) : null}
      {showBusinessTax && businessTaxAlert?.tone === 'warning' ? (
        <AlertRow
          severity="warning"
          href="/business"
          linkLabel="Vállalkozás"
          detail={<p>{businessTaxAlert.description}</p>}
        >
          <b>{businessTaxAlert.title}</b>
        </AlertRow>
      ) : null}
      {showMetersAnomalies && aiUtilityAnomalies ? (
        <AlertRow
          severity="warning"
          href="/rezsi-es-kozmuvek?view=meters"
          linkLabel="Mérőórák"
          detail={
            <ul className="list-disc space-y-1 pl-5">
              {(aiUtilityAnomalies.anomalies ?? []).map((anomaly) => (
                <li key={`${anomaly.meter_id}-${anomaly.actual}`}>
                  <b>{anomaly.meter_name}</b>: {anomaly.reason}
                </li>
              ))}
            </ul>
          }
        >
          <b>Szokatlan fogyasztási érték:</b> {aiUtilityAnomalies.anomalies?.length ?? 0} db ezen
          a hónapon
        </AlertRow>
      ) : null}

      {/* Info */}
      {showInsurance && insuranceOverdue.length === 0 ? (
        <AlertRow
          severity="info"
          href="/insurance"
          linkLabel="Részletek"
          detail={
            <>
              <p>A következő {insuranceReminderDays} napban esedékes események (beállítások szerint):</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {[...insuranceUpcoming]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((item) => (
                    <li key={`${item.policyId}-${item.kind}-${item.date}`}>
                      {item.policyName} · {item.kindLabel} · {item.date.replace(/-/g, '.')}
                      {item.overdue ? ' · lejárt' : ` · ${item.daysUntil} nap múlva`}
                    </li>
                  ))}
              </ul>
            </>
          }
        >
          <b>
            {insuranceOverdue.length > 0
              ? `Lejárt biztosítási esemény: ${insuranceOverdue.length} db`
              : 'Közelgő biztosítási megújítások és lejáratok'}
          </b>{' '}
          · {insuranceUpcoming.length} esemény
        </AlertRow>
      ) : null}
      {showBusinessTax && businessTaxAlert?.tone === 'info' ? (
        <AlertRow
          severity="info"
          href="/business"
          linkLabel="Vállalkozás"
          detail={<p>{businessTaxAlert.description}</p>}
        >
          <b>{businessTaxAlert.title}</b>
        </AlertRow>
      ) : null}
      {showPocketMoney && pocketMoneyInterestAlert ? (
        <AlertRow
          severity="info"
          href="/pocket-money"
          linkLabel="Zsebpénz"
          detail={
            <ul className="list-disc space-y-1 pl-5">
              {pocketMoneyInterestAlert.members.map((member) => (
                <li key={member.label}>
                  {member.label}:{' '}
                  {pocketMoneyCalculations.formatAmount(member.amount, member.currency)}
                  {member.reason ? ` — ${member.reason}` : ''}
                </li>
              ))}
            </ul>
          }
        >
          <b>Kiosztható zsebpénz kamat:</b> {pocketMoneyInterestAlert.periodLabel} ·{' '}
          {pocketMoneyInterestAlert.eligibleCount} gyereknek összesen{' '}
          {formatPocketMoneyInterestAlertTotal(pocketMoneyInterestAlert)}
        </AlertRow>
      ) : null}
    </section>
  );
}
