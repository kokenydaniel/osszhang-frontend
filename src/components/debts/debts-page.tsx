'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HeroCard, IconPod, PageHeader, MetricStrip, ModulePageSkeleton } from '@/components/design';
import { Plus, Info, TrendingDown } from 'lucide-react';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useDebtsStore } from '@/stores/debtsStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { debtsClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { debtsCalculations } from '@/calculations/debts';
import { computeTotalDebtCost } from '@/calculations/debt-cost';
import { today } from '@/utils/dates';
import { resolveDebtsSettings } from '@/settings/debts';
import { isHouseholdReader, canEditHousehold } from '@/utils/household-role';
import { formatDate, formatHUF } from '@/utils';
import { isStoreLoading } from '@/utils/loadable-status';
import type { Debt } from '@/types';
import { DebtsTable } from './debts-table';
import { DebtsStrategySection } from './debts-strategy-section';
import { DebtFormModal } from './debt-form-modal';
import { DebtPayModal } from './debt-pay-modal';
import { DebtDocumentsModal } from './debt-documents-modal';
import { DebtPaymentHistoryModal } from './debt-payment-history-modal';
import { DebtTrueCostPanel } from './debt-true-cost-panel';

export function DebtsPage() {
  const activeWalletId = useWalletStore((s) => s.activeWalletId);
  const user = useAuthStore((s) => s.user);
  const { selectedYear, selectedMonth } = usePeriodStore();
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  const debts = useDebtsStore((s) => s.debts);
  const aiDebtPlan = useDebtsStore((s) => s.aiDebtPlan);
  const status = useDebtsStore((s) => s.status);
  const setDebts = useDebtsStore((s) => s.setDebts);
  const setAiDebtPlan = useDebtsStore((s) => s.setAiDebtPlan);

  useEffect(() => {
    void useDebtsStore.getState().fetch(activeWalletId);
  }, [activeWalletId]);

  const [formDebt, setFormDebt] = useState<Debt | 'create' | null>(null);
  const [payDebt, setPayDebt] = useState<Debt | null>(null);
  const [documentsDebt, setDocumentsDebt] = useState<Debt | null>(null);
  const [historyDebt, setHistoryDebt] = useState<Debt | null>(null);

  const isReader = isHouseholdReader(user);
  const debtsSettings = useMemo(() => resolveDebtsSettings(user?.household), [user?.household]);
  const categories = user?.household?.categories?.length
    ? user.household.categories
    : ['Fizetés', 'Élelmiszer', 'Rezsi'];

  const debtsWithPayoff = useMemo(() => debtsCalculations.enrichWithPayoff(debts), [debts]);
  const activeDebtsWithPayoff = useMemo(
    () => debtsWithPayoff.filter((d) => d.remaining > 0),
    [debtsWithPayoff],
  );
  const completedDebtsWithPayoff = useMemo(
    () => debtsWithPayoff.filter((d) => d.remaining <= 0),
    [debtsWithPayoff],
  );
  const summary = useMemo(
    () => debtsCalculations.buildSummaryMetrics(debts, activeDebtsWithPayoff),
    [debts, activeDebtsWithPayoff],
  );
  const metrics = useMemo(
    () => debtsCalculations.buildMetricStrip(summary, activeDebtsWithPayoff.length),
    [summary, activeDebtsWithPayoff.length],
  );
  const todayIso = today();
  const totalCost = useMemo(
    () => computeTotalDebtCost(activeDebtsWithPayoff, todayIso),
    [activeDebtsWithPayoff, todayIso],
  );
  const longestCost = totalCost.costs.reduce<(typeof totalCost.costs)[number] | null>(
    (best, cost) => (cost.months !== null && (best === null || cost.months > (best.months ?? 0)) ? cost : best),
    null,
  );
  const incompleteCostCount = totalCost.excluded.length + totalCost.underwater.length;

  const handleDebtSaved = useCallback(
    (saved: Debt, mode: 'create' | 'update') => {
      if (!activeWalletId) return;
      if (mode === 'create') {
        setDebts([...debts, saved], activeWalletId);
        addNotification('Tartozás létrehozva.', 'success');
      } else {
        setDebts(
          debts.map((d) => (d.id === saved.id ? saved : d)),
          activeWalletId,
        );
        addNotification('Tartozás frissítve.', 'success');
      }
    },
    [activeWalletId, addNotification, debts, setDebts],
  );

  const handleDelete = useCallback(
    async (id: number) => {
      if (!activeWalletId) return;
      try {
        const res = await debtsClient.delete(id);
        if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
          throw new Error('API Error');
        }
        setDebts(
          debts.filter((d) => d.id !== id),
          activeWalletId,
        );
        addNotification('Tartozás törölve.', 'success');
      } catch {
        addNotification('A tartozás törlése nem sikerült.', 'error');
      }
    },
    [activeWalletId, addNotification, debts, setDebts],
  );

  const handlePaid = useCallback(
    (updated: Debt, payAddToBudget: boolean, meta?: { paidAt: string; periodLabel: string; amount: number }) => {
      if (!activeWalletId) return;
      setDebts(
        debts.map((d) => (d.id === updated.id ? updated : d)),
        activeWalletId,
      );
      const paidOn = meta?.paidAt ? formatDate(meta.paidAt) : null;
      const detail = meta
        ? `${formatHUF(meta.amount)} · ${meta.periodLabel}${paidOn ? ` · befizetve ${paidOn}` : ''}`
        : '';
      addNotification(
        detail
          ? `Törlesztés rögzítve: ${detail}${payAddToBudget ? ' (költségvetésben is)' : ''}.`
          : `Törlesztés rögzítve${payAddToBudget ? ' (költségvetésben is)' : ''}.`,
        'success',
      );
    },
    [activeWalletId, addNotification, debts, setDebts],
  );

  const pageLoading = activeWalletId !== null && isStoreLoading(status);

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek' }, { label: 'Tartozások' }]}
        title="Tartozások"
        description="A tartozás valódi költsége és az előtörlesztés haszna — hitelek, kölcsönök pontos lejárattal és költségvetés-integrációval."
        meta={<WalletSwitcher />}
        actions={
          !isReader ? (
            <Button size="sm" onClick={() => setFormDebt('create')} className="min-h-11 w-full sm:w-auto" aria-label="Új tartozás rögzítése">
              <Plus size={13} aria-hidden /> Új tartozás
            </Button>
          ) : undefined
        }
      />

      {pageLoading ? (
        <ModulePageSkeleton />
      ) : (
        <>
          {/* Design: hero grid 1.4fr/1fr — solid deep-blue hero + how-to card. */}
          <div className="grid gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <HeroCard
              label="Hátralévő tartozás összesen"
              icon={TrendingDown}
              className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
              value={formatHUF(summary.totalDebt)}
              hint={
                activeDebtsWithPayoff.length > 0
                  ? `${activeDebtsWithPayoff.length} aktív tartozás fennálló tőkéje`
                  : 'Nincs aktív tartozás'
              }
              stats={[
                {
                  label: 'Még fizetendő kamat',
                  value:
                    incompleteCostCount > 0 && totalCost.totalRemainingInterest === 0
                      ? 'nem számolható'
                      : formatHUF(totalCost.totalRemainingInterest),
                  hint:
                    incompleteCostCount > 0
                      ? `${incompleteCostCount} tartozásnál hiányzó adat vagy fedezetlen részlet miatt nem teljes`
                      : 'a jelenlegi részletekkel',
                },
                {
                  label: 'Havi törlesztés',
                  value: formatHUF(summary.monthlyMinimum),
                  hint: 'aktív tartozások minimuma',
                },
                {
                  label: 'Kifutás jelenlegi ütemben',
                  value: longestCost?.payoffDate
                    ? debtsCalculations.formatPayoffDate(longestCost.payoffDate)
                    : '—',
                  hint: longestCost
                    ? `${debtsCalculations.formatTerm(longestCost.months)} · a leghosszabb tartozás`
                    : 'kamat és részlet rögzítésével számolható',
                },
              ]}
            >
              <div className="mb-1.5 mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:mt-2 max-sm:h-1.5">
                <i
                  className="block h-full rounded-full bg-white"
                  style={{ width: `${summary.progressPercent}%` }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-x-2.5 gap-y-1 text-[13px] max-sm:text-xs [&_span]:[overflow-wrap:anywhere]">
                <span>Visszafizetve eddig: {formatHUF(summary.totalPaid)}</span>
                <span>
                  Eredeti összesen: {formatHUF(summary.totalTarget)} · {summary.progressPercent}%
                </span>
              </div>
            </HeroCard>

            {activeDebtsWithPayoff.length > 0 ? (
              <details className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3">
                <summary className="flex min-h-11 cursor-pointer items-center gap-3">
                  <IconPod icon={Info} tone="primary" />
                  <span className="text-[17px] font-bold leading-tight text-[#13233B]">Hogyan használd?</span>
                </summary>
                <p className="mt-2 text-[13px] leading-relaxed text-[#5A6B84]">
                  A „Lejár” érték a havi részlet és a kamat alapján mutatja, mikor fut ki a
                  hitel. A tartozás kinyitása után a „Befizetés” gombbal egyszerre tudod
                  csökkenteni a tartozást, és a havi törlesztést rögzíteni a költségvetésbe is.
                </p>
              </details>
            ) : (
              <section className="rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9] p-[22px] max-sm:hidden">
                <div className="flex items-start gap-3">
                  <IconPod icon={Info} tone="primary" />
                  <div className="min-w-0">
                    <h2 className="text-[17px] font-bold leading-tight text-[#13233B]">
                      Nincs aktív tartozás
                    </h2>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A6B84]">
                      {isReader
                        ? 'Még nincs rögzítve tartozás.'
                        : 'Adj hozzá egy hitelt vagy kölcsönt az „Új tartozás” gombbal, kamattal és havi részlettel — akkor a valódi költségét is számoljuk.'}
                    </p>
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* Mobilon egymás alatt, 16px paddinggal; lg-től 4 oszlop. */}
          <div className="max-sm:hidden">
            <MetricStrip
              items={metrics}
              columns={4}
              variant="separated"
              gridClassName="grid-cols-2 lg:grid-cols-4"
            />
          </div>

          {activeDebtsWithPayoff.length > 0 ? (
            <div className="max-sm:order-1">
            <DebtsStrategySection
              walletId={activeWalletId}
              debtsSettings={debtsSettings}
              debtsWithPayoff={activeDebtsWithPayoff}
              aiDebtPlan={aiDebtPlan}
              onAiPlanChange={setAiDebtPlan}
              farthestPayoff={summary.farthestPayoff}
              totalInterestRemaining={summary.totalInterestRemaining}
            />
            </div>
          ) : null}

          {/* Design: grid 1.65fr/1fr — debts main, true-cost sidebar. */}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <DebtsTable
                debtsWithPayoff={activeDebtsWithPayoff}
                totalDebt={summary.totalDebt}
                monthlyMinimum={summary.monthlyMinimum}
                isReader={isReader}
                variant="active"
                onPay={(debt) => {
                  if (!canEditHousehold(user)) return;
                  setPayDebt(debt);
                }}
                onEdit={(debt) => {
                  if (!canEditHousehold(user)) return;
                  setFormDebt(debt);
                }}
                onViewDocuments={(debt) => setDocumentsDebt(debt)}
                onViewPaymentHistory={(debt) => setHistoryDebt(debt)}
                onDelete={handleDelete}
                requestDelete={requestDelete}
              />
            </div>
            <DebtTrueCostPanel debts={debts} total={totalCost} />
          </div>

          {completedDebtsWithPayoff.length > 0 ? (
            <DebtsTable
              debtsWithPayoff={completedDebtsWithPayoff}
              totalDebt={0}
              monthlyMinimum={0}
              isReader={isReader}
              variant="completed"
              onPay={() => {}}
              onEdit={(debt) => {
                if (!canEditHousehold(user)) return;
                setFormDebt(debt);
              }}
              onViewDocuments={(debt) => setDocumentsDebt(debt)}
              onViewPaymentHistory={(debt) => setHistoryDebt(debt)}
              onDelete={handleDelete}
              requestDelete={requestDelete}
            />
          ) : null}
        </>
      )}

      <DebtFormModal
        open={formDebt !== null}
        debt={formDebt === 'create' ? null : formDebt}
        walletId={activeWalletId}
        onClose={() => setFormDebt(null)}
        onSaved={handleDebtSaved}
      />

      <DebtPaymentHistoryModal
        open={historyDebt !== null}
        debt={historyDebt}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        canEdit={!isReader}
        onClose={() => setHistoryDebt(null)}
        onDebtUpdated={(updated) => setHistoryDebt(updated)}
      />

      <DebtDocumentsModal
        open={documentsDebt !== null}
        debt={documentsDebt}
        canEdit={!isReader}
        onClose={() => setDocumentsDebt(null)}
        onCountChange={(debtId, count) => {
          if (!activeWalletId) return;
          setDebts(
            debts.map((d) => (d.id === debtId ? { ...d, attachmentCount: count } : d)),
            activeWalletId,
          );
          setDocumentsDebt((current) =>
            current?.id === debtId ? { ...current, attachmentCount: count } : current,
          );
        }}
      />

      <DebtPayModal
        open={payDebt !== null}
        debt={payDebt}
        walletId={activeWalletId}
        user={user}
        categories={categories}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onClose={() => setPayDebt(null)}
        onPaid={(updated, payAddToBudget) => handlePaid(updated, payAddToBudget)}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
