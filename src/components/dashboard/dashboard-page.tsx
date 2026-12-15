'use client';

import { useMemo, type ReactNode } from 'react';
import classNames from 'classnames';
import { formatDisplayInitials, formatDisplayName, formatGivenName } from '@/utils/person-name';
import { PageHeader, MetricStrip, ModulePageSkeleton } from '@/components/design';
import { useDashboardBankStatus } from './dashboard-bank-balance';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import {
  canLoadDashboardAiCfo,
  canShowDashboardAiBriefing,
  isDashboardContentReady,
} from '@/helpers/dashboard-access';
import { Sparkles } from 'lucide-react';
import { useDashboardPageData } from '@/hooks/useDashboardPageData';
import type { DashboardWidgetId } from '@/settings/dashboard';
import { DashboardAlertBanners } from './dashboard-alert-banners';
import { DashboardUnpaidSection } from './dashboard-unpaid-section';
import { DashboardUtilitiesSnapshot } from './dashboard-utilities-snapshot';
import { DashboardSideColumn } from './dashboard-side-column';
import { DashboardBusinessChart } from './dashboard-business-chart';
import { AiCfoWidget } from './ai-cfo-widget';
import { DashboardTravelWidget } from './dashboard-travel-widget';
import { DashboardNetWorthSection } from './dashboard-net-worth-section';
import { DashboardSettlementPanel } from './dashboard-settlement-panel';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useAuthStore } from '@/stores/useAuthStore';
import { aiFeatureLabel } from '@/config/ai-features';

function isZeroMetricValue(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const digits = value.replace(/[^\d]/g, '');
  return digits.length > 0 && /^0+$/.test(digits);
}

export function DashboardPage() {
  const state = useDashboardPageData();
  const user = useAuthStore((s) => s.user);
  const { GreetingIcon } = state;
  const showAiCfo = canLoadDashboardAiCfo(user);
  const showAiBriefing = canShowDashboardAiBriefing(user);
  // Live bank-sync status for the decision section, so it names the
  // same balance source as the budget page. Refetched on wallet change.
  const bankState = useDashboardBankStatus(true, state.activeWalletId);

  const orderedWidgets = useMemo(() => {
    const widgets: Record<DashboardWidgetId, ReactNode | null> = {
      alerts: (
        <DashboardAlertBanners
          key="alerts"
          overdueUnpaidBills={state.overdueUnpaidBills}
          missedIncomeSummary={state.missedIncomeSummary}
          canUse={state.canUse}
          utilitySplitEnabled={state.utilitySplitEnabled}
          rezsiBalance={state.rezsiBalance}
          counterpartyLabel={state.counterpartyLabel}
          receivablesOutstanding={state.receivablesOutstanding}
          receivablesOpenContactCount={state.receivablesOpenContactCount}
          insuranceUpcoming={state.insuranceUpcoming}
          insuranceReminderDays={state.insuranceReminderDays}
          rentalOverdueRents={state.rentalOverdueRents}
          rentalOverdueGraceDays={state.rentalOverdueGraceDays}
          pocketMoneyInterestAlert={state.pocketMoneyInterestAlert}
          businessTaxAlert={state.businessTaxAlert}
          aiUtilityAnomalies={state.aiUtilityAnomalies}
          canLoadUtilityAnomalies={state.canLoadUtilityAnomalies}
          financialDataReady={state.financialDataReady}
          missingMeters={state.missingMeters}
        />
      ),
      ai_cfo: showAiCfo ? (
        <AiCfoWidget
          key="ai_cfo"
          context={state.aiCfoContext}
          financialDataReady={state.financialDataReady}
        />
      ) : null,
      travel_plans: <DashboardTravelWidget key="travel_plans" />,
      // Balance/pending/remaining/overdue and wealth/debt figures
      // live once in the decision section above; the old primary
      // "További mutatók" strip only repeated them, so it is gone.
      // The id stays so saved widget orders keep resolving.
      primary_metrics: null,
      secondary_metrics:
        state.secondaryMetrics.length > 0 ? (
          <DashboardCollapsiblePanel
            key="secondary_metrics"
            id="secondary-metrics"
            title="További mutatók"
            // Zero stats say nothing on mobile: demote them (and the
            // whole panel when every stat is zero); sm+ keeps all.
            className={
              state.secondaryMetrics.every((m) => isZeroMetricValue(m.value))
                ? 'max-sm:hidden'
                : undefined
            }
            summary={
              state.secondaryMetrics[0]
                ? `${state.secondaryMetrics[0].label}: ${String(state.secondaryMetrics[0].value)}`
                : undefined
            }
            description="Vállalkozás és rezsi — ami a döntési számokban nincs benne"
          >
            <MetricStrip
              items={state.secondaryMetrics.map((m) =>
                isZeroMetricValue(m.value) ? { ...m, className: 'max-sm:hidden' } : m,
              )}
              columns={Math.min(4, Math.max(2, state.secondaryMetrics.length)) as 2 | 3 | 4}
              variant="separated"
              gridClassName="grid-cols-2 lg:grid-cols-4"
            />
          </DashboardCollapsiblePanel>
        ) : null,
      main_grid: (
        <div
          key="main_grid"
          className={classNames(
            'grid grid-cols-1 items-start gap-4 max-sm:gap-3',
            state.canUse('budget') || state.canUse('utilities')
              ? 'lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]'
              : '',
          )}
        >
          {state.canUse('budget') && (
            <DashboardUnpaidSection
              unpaidItemsList={state.unpaidItemsList}
              todayStr={state.todayStr}
              exchangeRates={state.exchangeRates}
              handlePayItem={state.handlePayItem}
              isReader={state.isReader}
            />
          )}

          {!state.canUse('budget') && state.canUse('utilities') && (
            <DashboardUtilitiesSnapshot
              monthBills={state.monthBills}
              todayStr={state.todayStr}
              utilitySplitEnabled={state.utilitySplitEnabled}
            />
          )}

          <DashboardSideColumn
            canUse={state.canUse}
            consumptionData={state.consumptionData}
            investments={state.investments}
            investmentPayouts={state.investmentPayouts}
            showMetersConsumption={state.metersShowAnnualOnDashboard}
          />
        </div>
      ),
      business_chart: (
        <DashboardBusinessChart key="business_chart" businessEnabled={state.businessEnabled} chartData={state.chartData} />
      ),
      ai_briefing:
        showAiBriefing && state.aiDashboardAdvice ? (
          <DashboardCollapsiblePanel
            key="ai_briefing"
            id="ai-briefing"
            title={aiFeatureLabel('weekly_report')}
            summary="Összegzés"
            description="Az aktuális adatokra szabott összegzés"
            icon={Sparkles}
          >
            <div className="min-w-0 break-words text-sm leading-relaxed text-[#211D33] [overflow-wrap:anywhere]">
              {state.aiDashboardAdvice}
            </div>
          </DashboardCollapsiblePanel>
        ) : null,
    };

    const ordered = state.dashboardWidgetOrder
      .map((id) => ({ id, node: widgets[id] }))
      .filter((entry): entry is { id: DashboardWidgetId; node: ReactNode } => entry.node != null);

    // Exceptions first: overdue/missed/expired banners outrank the
    // decision figures; everything else keeps the saved widget order
    // below them. (The alerts node renders null when nothing is wrong.)
    const alerts = widgets.alerts;
    const rest = ordered.filter((entry) => entry.id !== 'alerts');

    // Decision section first: még elkölthető/forecast/liquidity,
    // fizetendők, net worth, emergency + set-aside, goal order. The
    // saved widget order only governs the existing widgets below it,
    // so a custom order (alerts/AI/travel first) can no longer push
    // the decision figures below the fold. Every widget and the saved
    // order itself are preserved.
    const netWorthSection = (
      <DashboardNetWorthSection
        key="net_worth"
        canUse={state.canUse}
        unpaidItems={state.unpaidItemsList}
        todayStr={state.todayStr}
        bankState={bankState}
      />
    );
    // Settlement ("ki tartozik kinek") is daily-use information, so it
    // lives here under the decision figures — collapsed, and hidden
    // entirely for fully shared households with nothing to settle.
    const settlementPanel = <DashboardSettlementPanel key="settlement" />;
    return [alerts, netWorthSection, settlementPanel, ...rest.map((entry) => entry.node)];
  }, [state, showAiBriefing, showAiCfo, bankState]);

  const contentReady = isDashboardContentReady({
    financialDataReady: state.financialDataReady,
    canUse: state.canUse,
    activeWalletId: state.activeWalletId,
  });

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[
          { label: 'Háztartás' },
          { label: state.householdName },
          { label: 'Irányítópult' },
        ]}
        title="Irányítópult"
        description={
          <span className="flex flex-col gap-0.5">
            <span>Még elkölthető, fizetendők, vagyon és tartalék – minden szám egyszer, a képletével</span>
            <span className="inline-flex flex-wrap items-center gap-2">
              <GreetingIcon size={14} className="shrink-0 text-[#5748D6]" />
              <span>
                {state.greeting}, {formatGivenName(state.user?.first_name) || 'Gazda'}
              </span>
              <span aria-hidden>·</span>
              <span className="capitalize">{state.todayFormatted}</span>
            </span>
          </span>
        }
        meta={
          <div className="flex w-full flex-row flex-wrap items-center gap-2 sm:w-auto sm:flex-col sm:items-end">
            <WalletSwitcher className="min-w-0 flex-1 sm:w-auto sm:flex-none" />
            {state.householdMembers.length > 0 ? (
              <div className="flex shrink-0 items-center gap-2 sm:self-end">
                <span className="hidden text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82] sm:inline">Család</span>
                <div className="flex -space-x-1.5 py-0.5 pr-0.5">
                  {state.householdMembers.slice(0, 5).map((member) => {
                    const mi = formatDisplayInitials(member.first_name, member.last_name);
                    return (
                      <div
                        key={member.id}
                        title={formatDisplayName(member.first_name, member.last_name)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFEDFD] text-[0.6rem] font-bold text-[#5748D6] ring-2 ring-white"
                      >
                        {mi}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        }
      />

      {contentReady ? (
        orderedWidgets
      ) : (
        <div role="status" aria-busy="true" aria-label="Betöltés">
          <ModulePageSkeleton metrics={4} tableRows={6} />
        </div>
      )}
    </div>
  );
}
