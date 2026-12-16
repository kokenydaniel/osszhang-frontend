'use client';

import { useMemo, type ReactNode } from 'react';
import { formatDisplayInitials, formatDisplayName, formatGivenName } from '@/utils/person-name';
import { ModulePageSkeleton } from '@/components/design';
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
import { DashboardUtilitiesSnapshot } from './dashboard-utilities-snapshot';
import { DashboardSideColumn } from './dashboard-side-column';
import { DashboardBusinessChart } from './dashboard-business-chart';
import { AiCfoWidget } from './ai-cfo-widget';
import { DashboardNetWorthSection } from './dashboard-net-worth-section';
import { DashboardSettlementPanel } from './dashboard-settlement-panel';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useAuthStore } from '@/stores/useAuthStore';
import { aiFeatureLabel } from '@/config/ai-features';
import { toHuf } from '@/utils/money';

/**
 * Dashboard layout (approved preview): compact one-line header,
 * problem alerts only when something is wrong, four KPI cards,
 * miért ennyi + chart/forecast beside esedékesek + elszámolás,
 * vagyon és tartalék in one card, secondary cards in an auto-fit
 * row, and one collapsed AI panel at the bottom. The saved widget
 * order only swaps the two secondary sections; everything else is
 * fixed so decision figures cannot be pushed below the fold.
 */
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
    const overdueItems = state.unpaidItemsList.filter(
      (item) => item.dueDate.slice(0, 10) < state.todayStr.slice(0, 10),
    );
    const alerts = (
      <DashboardAlertBanners
        key="alerts"
        overdueItemsCount={overdueItems.length}
        overdueItemsTotal={Math.round(
          overdueItems.reduce(
            (sum, item) => sum + toHuf(item.amount, item.currency, state.exchangeRates),
            0,
          ),
        )}
        overdueUnpaidBills={state.overdueUnpaidBills}
        missedIncomeSummary={state.missedIncomeSummary}
        canUse={state.canUse}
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
    );

    // Weekly briefing lives inside the single AI panel; it only gets
    // its own collapsed panel when the monthly advisor is unavailable.
    const briefing =
      showAiBriefing && state.aiDashboardAdvice ? (
        <div key="ai_briefing" className="min-w-0 border-t border-[#D9E2EF] pt-3">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#13233B]">
            <Sparkles size={14} aria-hidden className="text-[#125E9F]" />
            {aiFeatureLabel('weekly_report')}
          </p>
          <p className="mt-1 min-w-0 break-words text-sm leading-relaxed text-[#13233B] [overflow-wrap:anywhere]">
            {state.aiDashboardAdvice}
          </p>
        </div>
      ) : null;
    const aiPanel = showAiCfo ? (
      <AiCfoWidget
        key="ai"
        context={state.aiCfoContext}
        financialDataReady={state.financialDataReady}
        extra={briefing}
      />
    ) : briefing ? (
      <DashboardCollapsiblePanel
        key="ai"
        id="ai-briefing"
        title="AI összegzés"
        summary={aiFeatureLabel('weekly_report')}
        icon={Sparkles}
      >
        {briefing}
      </DashboardCollapsiblePanel>
    ) : null;

    // Business revenue from the removed "További mutatók" strip moves
    // into the business card header; the rezsi balance is covered by
    // the settlement panel, so secondary_metrics resolves to null.
    const businessMetric = state.secondaryMetrics.find(
      (metric) => metric.hint === 'Tárgyhavi árbevétel',
    );
    const hasMainGrid =
      (!state.canUse('budget') && state.canUse('utilities')) ||
      (state.metersShowAnnualOnDashboard &&
        state.canUse('meters') &&
        state.consumptionData.length > 0) ||
      (state.canUse('savings') &&
        state.investments.length > 0 &&
        state.investmentPayouts.length > 0);
    const widgets: Partial<Record<DashboardWidgetId, ReactNode | null>> = {
      primary_metrics: null,
      secondary_metrics: null,
      main_grid: hasMainGrid ? (
        <div
          key="main_grid"
          className="grid grid-cols-1 items-stretch gap-4 max-sm:gap-3 sm:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]"
        >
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
      ) : null,
      business_chart: (
        <DashboardBusinessChart
          key="business_chart"
          businessEnabled={state.businessEnabled}
          chartData={state.chartData}
          currentMonthRevenue={
            businessMetric ? String(businessMetric.value) : undefined
          }
          businessName={businessMetric?.label}
        />
      ),
    };

    const secondary = state.dashboardWidgetOrder
      .map((id) => widgets[id])
      .filter((node): node is ReactNode => node != null);

    const netWorthSection = (
      <DashboardNetWorthSection
        key="net_worth"
        canUse={state.canUse}
        unpaidItems={state.unpaidItemsList}
        todayStr={state.todayStr}
        bankState={bankState}
        settlement={<DashboardSettlementPanel />}
        handlePayItem={state.handlePayItem}
        isReader={state.isReader}
      />
    );
    return [alerts, netWorthSection, ...secondary, aiPanel].filter(
      (node): node is ReactNode => node != null,
    );
  }, [state, showAiBriefing, showAiCfo, bankState]);

  const contentReady = isDashboardContentReady({
    financialDataReady: state.financialDataReady,
    canUse: state.canUse,
    activeWalletId: state.activeWalletId,
  });

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5 max-sm:gap-3">
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-[26px] font-extrabold leading-tight text-[#0B3D6E] max-sm:text-[22px]">
            Irányítópult
          </h1>
          <p className="inline-flex flex-wrap items-center gap-x-1.5 text-sm text-[#5A6B84]">
            <GreetingIcon size={14} aria-hidden className="shrink-0 text-[#125E9F]" />
            <span>
              {state.greeting}, {formatGivenName(state.user?.first_name) || 'Gazda'}
            </span>
            <span aria-hidden>·</span>
            <span className="capitalize">{state.todayFormatted}</span>
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {state.householdMembers.length > 0 ? (
            <div
              className="flex shrink-0 items-center"
              aria-label={`Család: ${state.householdName}`}
            >
              <div className="flex -space-x-1.5 py-0.5 pr-0.5">
                {state.householdMembers.slice(0, 5).map((member) => {
                  const mi = formatDisplayInitials(member.first_name, member.last_name);
                  return (
                    <div
                      key={member.id}
                      title={formatDisplayName(member.first_name, member.last_name)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E3EEF9] text-[0.6rem] font-bold text-[#125E9F] ring-2 ring-white"
                    >
                      {mi}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          <WalletSwitcher className="min-w-0" />
        </div>
      </header>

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
