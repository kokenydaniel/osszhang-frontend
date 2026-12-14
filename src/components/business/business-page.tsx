'use client';

import { useCallback, useMemo, useState } from 'react';
import { PageHeader, MetricStrip, SegmentedControl, ModulePageSkeleton, HeroCard } from '@/components/design';
import { List, BarChart3, FolderOpen, TrendingUp } from 'lucide-react';
import { useBusinessPageData } from '@/hooks/useBusinessPageData';
import { canEditHousehold } from '@/utils/household-role';
import type { BusinessOrder } from '@/types/business';
import { BusinessMonthlyTab } from './business-monthly-tab';
import { BusinessSummaryTab } from './business-summary-tab';
import { BusinessDocumentsTab } from './business-documents-tab';
import { BusinessVatEstimatePanel } from './business-vat-estimate-panel';
import { BusinessOrderModal } from './business-order-modal';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { canUseFeature } from '@/helpers/check-access';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useBusinessDocumentCoverage } from '@/hooks/useBusinessDocumentCoverage';
import { BusinessDocumentCoverageAlert } from './business-document-coverage-alert';
import { BusinessChannelPanel } from './business-channel-panel';
import { businessCalculations } from '@/calculations/business';
import { computeMonthlyTaxRevenue } from '@/utils/business-tax-revenue';
import { formatHUF } from '@/utils';

type OrderModalState = BusinessOrder | 'create' | null;

export function BusinessPage() {
  const data = useBusinessPageData();
  const { ConfirmDeleteModal } = data;

  const [activeTab, setActiveTab] = useState<'monthly' | 'summary' | 'documents'>('monthly');
  const [orderModal, setOrderModal] = useState<OrderModalState>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [realAiAdvice, setRealAiAdvice] = useState<string | null>(null);

  const attachmentsEnabled =
    isPlatformFeatureEnabled(data.user, 'enable_attachments') && canUseFeature(data.user, 'attachments');
  const { missingMonths, updateMonthCoverage } = useBusinessDocumentCoverage(attachmentsEnabled);
  const { setSelectedYear, setSelectedMonth } = usePeriodStore();

  const handleJumpToMonth = useCallback(
    (year: number, month: number) => {
      setSelectedYear(year);
      setSelectedMonth(month);
      setActiveTab('documents');
    },
    [setSelectedMonth, setSelectedYear],
  );

  const openForm = useCallback(
    (order?: BusinessOrder) => {
      if (!canEditHousehold(data.user)) return;
      setOrderModal(order ?? 'create');
    },
    [data.user],
  );

  const handleSyncShopify = useCallback(async () => {
    setIsSyncing(true);
    try {
      await data.syncShopify();
    } catch {

    } finally {
      setIsSyncing(false);
    }
  }, [data]);

  const handleAiAdvice = useCallback(async () => {
    setIsAiLoading(true);
    try {
      await data.requestAiAdvice(setRealAiAdvice);
    } finally {
      setIsAiLoading(false);
    }
  }, [data]);

  const monthSummary = useMemo(
    () => businessCalculations.summarizeOrders(data.filteredOrders),
    [data.filteredOrders],
  );
  const monthVat = useMemo(
    () =>
      businessCalculations.estimateVat(
        computeMonthlyTaxRevenue(data.orders, data.selectedYear, data.selectedMonth, data.bizOptions)
          .total,
        data.bizOptions,
      ),
    [data.bizOptions, data.orders, data.selectedMonth, data.selectedYear],
  );
  const yearOrders = useMemo(
    () => data.orders.filter((order) => order.date.startsWith(String(data.selectedYear))),
    [data.orders, data.selectedYear],
  );
  const yearVat = useMemo(
    () => businessCalculations.estimateVat(data.annualTaxRevenue.total, data.bizOptions),
    [data.annualTaxRevenue.total, data.bizOptions],
  );
  const monthChannels = useMemo(
    () => businessCalculations.channelBreakdown(data.filteredOrders),
    [data.filteredOrders],
  );

  const modalOrder = orderModal && orderModal !== 'create' ? orderModal : null;

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4">
      <PageHeader
        breadcrumbs={[{ label: 'Vállalkozás' }, { label: data.businessName }]}
        title={`${data.businessName} CRM`}
        description={`${data.selectedYear}. ${String(data.selectedMonth).padStart(2, '0')}. havi rendelések, kintlévőségek és éves trendek`}
        actions={
          <SegmentedControl
            value={activeTab}
            onChange={(value) => setActiveTab(value as 'monthly' | 'summary' | 'documents')}
            options={[
              { value: 'monthly', label: 'Rendelések', icon: List, count: data.filteredOrders.length },
              { value: 'summary', label: 'Éves trendek', icon: BarChart3 },
              { value: 'documents', label: 'Dokumentumok', icon: FolderOpen },
            ]}
          />
        }
      />

      {data.pageLoading ? (
        <ModulePageSkeleton />
      ) : (
        <>
          <BusinessDocumentCoverageAlert
            missingMonths={missingMonths}
            onJumpToMonth={handleJumpToMonth}
          />

          {activeTab === 'monthly' ? (
            <HeroCard
              label={`Havi forgalom · ${data.selectedYear}. ${String(data.selectedMonth).padStart(2, '0')}.`}
              value={formatHUF(monthSummary.total)}
              icon={TrendingUp}
              className={`max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight ${monthSummary.pendingTotal > 0 ? 'max-sm:[&_dl>div:nth-child(1)]:hidden max-sm:[&_dl>div:nth-child(4)]:hidden' : 'max-sm:[&_dl>div:nth-child(3)]:hidden max-sm:[&_dl>div:nth-child(4)]:hidden'}`}
              hint="A hónapra rögzített rendelések összege. Bevétel, nem nyereség: költségek nincsenek levonva."
              stats={[
                { label: 'Rendelések', value: String(monthSummary.count), hint: `${monthSummary.paidCount} fizetve` },
                { label: 'Beérkezett', value: formatHUF(monthSummary.paidTotal) },
                { label: 'Kintlévőség', value: formatHUF(monthSummary.pendingTotal) },
                {
                  label: 'ÁFA becslés',
                  value: formatHUF(monthVat.vatAmount),
                  hint:
                    monthVat.vatPercent > 0
                      ? `${monthVat.vatPercent}% · a bizonylatos bevétel alapján`
                      : 'Adómentes / nem ÁFA-köteles beállítás',
                },
              ]}
            >
              <div className="mb-1.5 mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:hidden" aria-hidden>
                <i
                  className="block h-full rounded-full bg-white"
                  style={{
                    width: `${monthSummary.total > 0 ? Math.min(100, (monthSummary.paidTotal / monthSummary.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </HeroCard>
          ) : null}

          {activeTab === 'summary' ? (
            <HeroCard
              label={
                data.bizOptions.tax_regime === 'aam'
                  ? `AAM bevétel · ${data.selectedYear}`
                  : `YTD forgalom · ${data.selectedYear}`
              }
              value={formatHUF(
                data.bizOptions.tax_regime === 'aam' ? data.annualTaxRevenue.total : data.totalYTD,
              )}
              icon={TrendingUp}
              className={`max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight ${yearVat.vatAmount > 0 ? 'max-sm:[&_dl>div:nth-child(1)]:hidden max-sm:[&_dl>div:nth-child(3)]:hidden' : 'max-sm:[&_dl>div:nth-child(3)]:hidden max-sm:[&_dl>div:nth-child(4)]:hidden'}`}
              hint={
                data.bizOptions.tax_regime === 'aam'
                  ? 'Bizonylatos tételek összege — ez számít az AAM kerethez. Bevétel, nem nyereség.'
                  : 'Minden rögzített rendelés összege az évben. Bevétel, nem nyereség: költségek nincsenek levonva.'
              }
              stats={[
                { label: 'Rendelések', value: String(yearOrders.length) },
                {
                  label: 'Átlagos rendelés',
                  value: formatHUF(yearOrders.length > 0 ? data.totalYTD / yearOrders.length : 0),
                },
                { label: 'Csatornák', value: String(data.channelData.length) },
                {
                  label: 'ÁFA becslés',
                  value: formatHUF(yearVat.vatAmount),
                  hint:
                    yearVat.vatPercent > 0
                      ? `${yearVat.vatPercent}% · éves bizonylatos bevétel alapján`
                      : 'Adómentes / nem ÁFA-köteles beállítás',
                },
              ]}
            />
          ) : null}

          {activeTab !== 'documents' ? (
            <div className={activeTab === 'monthly' ? 'max-sm:hidden' : undefined}>
            <MetricStrip
              items={activeTab === 'monthly' ? data.monthlyMetrics : data.summaryMetrics}
              columns={4}
              variant="separated"
              gridClassName="grid-cols-2 md:grid-cols-4"
            />
            </div>
          ) : null}

          {activeTab === 'monthly' && (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <BusinessMonthlyTab
                  selectedMonth={data.selectedMonth}
                  selectedYear={data.selectedYear}
                  filteredOrders={data.filteredOrders}
                  shopifyImportEnabled={data.shopifyImportEnabled}
                  isSyncing={isSyncing}
                  syncShopify={handleSyncShopify}
                  openForm={openForm}
                  deleteOrder={data.deleteOrder}
                  updateOrderStatus={data.updateOrderStatus}
                  requestDelete={data.requestDelete}
                  isReader={data.isReader}
                  bizOptions={data.bizOptions}
                />
              </div>
              <aside className="flex min-w-0 flex-col gap-4">
                <BusinessVatEstimatePanel
                  year={data.selectedYear}
                  month={data.selectedMonth}
                  orders={data.orders}
                  bizSettings={data.bizOptions}
                />
                <BusinessChannelPanel
                  title="Csatorna megoszlás"
                  description={`${data.selectedYear}. ${String(data.selectedMonth).padStart(2, '0')}. hónap · rendelésösszeg szerint`}
                  channels={monthChannels}
                  total={monthSummary.total}
                  emptyText="Még nincs rendelés ebben a hónapban."
                  collapsible
                />
              </aside>
            </div>
          )}
          {activeTab === 'documents' && (
            <BusinessDocumentsTab
              selectedYear={data.selectedYear}
              selectedMonth={data.selectedMonth}
              filteredOrders={data.filteredOrders}
              user={data.user}
              requestDelete={data.requestDelete}
              onDocumentCoverageChange={updateMonthCoverage}
            />
          )}
          {activeTab === 'summary' && (
            <BusinessSummaryTab
              businessName={data.businessName}
              selectedYear={data.selectedYear}
              realAiAdvice={realAiAdvice}
              isAiLoading={isAiLoading}
              requestAiAdvice={handleAiAdvice}
              aiAdvice={data.aiAdvice}
              chartData={data.chartData}
              channelData={data.channelData}
              totalYTD={data.totalYTD}
              orders={data.orders}
              bizSettings={data.bizOptions}
              channelTotal={
                data.bizOptions.tax_regime === 'aam'
                  ? data.annualTaxRevenue.totalAllOrdersNet
                  : data.totalYTD
              }
            />
          )}
        </>
      )}

      <BusinessOrderModal
        open={orderModal !== null}
        order={modalOrder}
        bizOptions={data.bizOptions}
        onClose={() => setOrderModal(null)}
        onSave={data.saveOrder}
      />
      <ConfirmDeleteModal />
    </div>
  );
}
