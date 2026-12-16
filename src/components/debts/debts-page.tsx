'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HeroCard, IconPod, PageHeader, ModulePageSkeleton } from '@/components/design';
import { AlertTriangle, Check, History, Plus, TrendingDown } from 'lucide-react';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useDebtsStore } from '@/stores/debtsStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { budgetClient, debtsClient } from '@/lib/api-client';
import {
  debtFromPaymentResult,
  paymentResultErrorMessage,
} from '@/lib/api-client/clients/debts-client';
import { StatusCodes } from '@/types/api';
import { debtsCalculations } from '@/calculations/debts';
import { computeTotalDebtCost } from '@/calculations/debt-cost';
import { today } from '@/utils/dates';
import { resolveDebtsSettings } from '@/settings/debts';
import { isHouseholdReader, canEditHousehold } from '@/utils/household-role';
import { formatDate, formatHUF } from '@/utils';
import { isStoreLoading } from '@/utils/loadable-status';
import {
  duplicateInstallmentPeriods,
  findNextDebtDue,
  findSuspectedDuplicateDebtPayments,
  formatInstallmentPeriodLabel,
  paymentKindLabel,
} from '@/helpers/debt-installment-payments';
import type { CashTransaction, Debt } from '@/types';
import { DebtsTable } from './debts-table';
import { DebtsStrategySection } from './debts-strategy-section';
import { DebtFormModal } from './debt-form-modal';
import { DebtPayModal, type DebtPaidMeta } from './debt-pay-modal';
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
  const [dismissingWarningKey, setDismissingWarningKey] = useState<string | null>(null);
  // Real budget expenses of the active wallet, only to flag leftovers
  // of the old separate budget recording. Nothing is deleted from here.
  const [budgetTransactionsState, setBudgetTransactionsState] = useState<{
    walletId: number | null;
    transactions: CashTransaction[];
  }>({ walletId: null, transactions: [] });
  const budgetTransactions = useMemo(
    () =>
      budgetTransactionsState.walletId === activeWalletId
        ? budgetTransactionsState.transactions
        : [],
    [activeWalletId, budgetTransactionsState],
  );

  useEffect(() => {
    if (activeWalletId === null) return;
    let cancelled = false;
    void budgetClient
      .getAll(activeWalletId, { silent: true })
      .then((res) => {
        if (cancelled) return;
        setBudgetTransactionsState({
          walletId: activeWalletId,
          transactions:
            res && res[0] === StatusCodes.Http200 ? res[1].transactions : [],
        });
      })
      .catch(() => {
        if (!cancelled) {
          setBudgetTransactionsState({ walletId: activeWalletId, transactions: [] });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeWalletId]);

  const isReader = isHouseholdReader(user);
  const debtsSettings = useMemo(() => resolveDebtsSettings(user?.household), [user?.household]);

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
  const nextDue = useMemo(() => findNextDebtDue(debts, todayIso), [debts, todayIso]);

  const suspectedDuplicates = useMemo(
    () =>
      debts.flatMap((debt) =>
        findSuspectedDuplicateDebtPayments(debt, budgetTransactions),
      ),
    [budgetTransactions, debts],
  );
  const duplicatePeriods = useMemo(
    () =>
      debts.flatMap((debt) =>
        duplicateInstallmentPeriods(debt).map((row) => ({ debt, ...row })),
      ),
    [debts],
  );
  const duplicateWarningCount = suspectedDuplicates.length + duplicatePeriods.length;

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
    (updated: Debt, meta: DebtPaidMeta) => {
      if (!activeWalletId) return;
      setDebts(
        debts.map((d) => (d.id === updated.id ? updated : d)),
        activeWalletId,
      );
      setHistoryDebt((current) => (current?.id === updated.id ? updated : current));
      addNotification(
        `${paymentKindLabel(meta.kind)} ${meta.edited ? 'frissítve' : 'rögzítve'}: ${formatHUF(meta.amount)} · ${meta.periodLabel} · befizetve ${formatDate(meta.paidAt)}. A költségvetésben is ez az egy befizetés látszik.`,
        'success',
      );
    },
    [activeWalletId, addNotification, debts, setDebts],
  );

  const handleDismissDuplicateWarning = useCallback(
    async (debtId: number, warningKey: string) => {
      if (!activeWalletId || isReader) return;
      setDismissingWarningKey(warningKey);
      try {
        const result = await debtsClient.dismissDuplicateWarning(debtId, warningKey);
        const updated = debtFromPaymentResult(result);
        if (!updated) {
          addNotification(paymentResultErrorMessage(result), 'error');
          return;
        }
        setDebts(
          debts.map((d) => (d.id === updated.id ? updated : d)),
          activeWalletId,
        );
        setHistoryDebt((current) => (current?.id === updated.id ? updated : current));
        addNotification('Rendben, nem duplikációként jelölve. Az adatok változatlanul maradnak.', 'success');
      } finally {
        setDismissingWarningKey(null);
      }
    },
    [activeWalletId, addNotification, debts, isReader, setDebts],
  );

  const pageLoading = activeWalletId !== null && isStoreLoading(status);
  // The history modal always shows the freshest copy of its debt.
  const historyDebtFresh = historyDebt
    ? (debts.find((d) => d.id === historyDebt.id) ?? historyDebt)
    : null;

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek' }, { label: 'Tartozások' }]}
        title="Tartozások"
        description="Egy befizetés, egy nyilvántartás — akár a Költségvetésből, akár innen rögzíted."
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
          <HeroCard
            label="Hátralévő tartozás összesen"
            icon={TrendingDown}
            value={formatHUF(summary.totalDebt)}
            hint={
              activeDebtsWithPayoff.length > 0
                ? `${activeDebtsWithPayoff.length} aktív tartozás · eredetiből visszafizetve ${summary.progressPercent}%`
                : 'Nincs aktív tartozás'
            }
            stats={[
              {
                label: 'Havi kötelező',
                value: formatHUF(summary.monthlyMinimum),
                hint: `${activeDebtsWithPayoff.length} aktív tartozás részlete`,
              },
              {
                label: 'Következő esedékes',
                value: nextDue ? formatDate(nextDue.dueDate) : '—',
                hint: nextDue
                  ? `${nextDue.debtName} · ${formatHUF(nextDue.amount)}${nextDue.overdue ? ' · lejárt' : ''}`
                  : 'esedékesség napja rögzítésével látszik',
              },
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
                label: 'Teljes kifutás',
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

          {duplicateWarningCount > 0 ? (
            <section
              aria-label="Gyanús duplikációk"
              className="rounded-[10px] border border-[#F2DCAE] bg-[#FFF8EC] p-4 max-sm:p-3.5"
            >
              <div className="flex items-start gap-3">
                <IconPod icon={AlertTriangle} tone="warning" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-bold leading-tight text-[#13233B]">
                    Gyanús duplikáció: {duplicateWarningCount} eset
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#5A6B84]">
                    Semmit nem töröltünk automatikusan, és a számításokban minden befizetés
                    csak egyszer szerepel. Ha így jó, nyomd meg a „Nem duplikáció, maradjon”
                    gombot: csak a figyelmeztetés tűnik el, adat nem törlődik.
                  </p>
                  <ul className="mt-2.5 flex flex-col gap-2">
                    {suspectedDuplicates.map((row) => (
                      <li
                        key={`suspected-${row.debtId}-${String(row.transaction.id)}`}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[8px] border border-[#F2DCAE] bg-white px-3 py-2 text-[13px] text-[#13233B]"
                      >
                        <span className="min-w-0 flex-1">
                          <b>{row.debtName}</b> · {formatInstallmentPeriodLabel(row.period)} ·{' '}
                          {formatHUF(Math.abs(row.transaction.amount))} külön költségvetési
                          tételként is szerepel („{row.transaction.description}”)
                        </span>
                        {!isReader ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 shrink-0"
                            disabled={dismissingWarningKey === row.warningKey}
                            onClick={() => void handleDismissDuplicateWarning(row.debtId, row.warningKey)}
                          >
                            <Check size={13} aria-hidden /> Nem duplikáció, maradjon
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11 shrink-0"
                          onClick={() =>
                            setHistoryDebt(debts.find((d) => d.id === row.debtId) ?? null)
                          }
                        >
                          <History size={13} aria-hidden /> Előzmények
                        </Button>
                      </li>
                    ))}
                    {duplicatePeriods.map((row) => (
                      <li
                        key={`duplicate-${row.debt.id}-${row.period}`}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[8px] border border-[#F2DCAE] bg-white px-3 py-2 text-[13px] text-[#13233B]"
                      >
                        <span className="min-w-0 flex-1">
                          <b>{row.debt.name}</b> · {formatInstallmentPeriodLabel(row.period)} ·{' '}
                          {row.payments.length} részlet ugyanarra a hónapra (
                          {row.payments.map((p) => formatHUF(p.amount)).join(' + ')})
                        </span>
                        {!isReader ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 shrink-0"
                            disabled={dismissingWarningKey === row.warningKey}
                            onClick={() => void handleDismissDuplicateWarning(row.debt.id, row.warningKey)}
                          >
                            <Check size={13} aria-hidden /> Nem duplikáció, maradjon
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11 shrink-0"
                          onClick={() => setHistoryDebt(row.debt)}
                        >
                          <History size={13} aria-hidden /> Előzmények
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : null}

          {/* Aktív tartozások elöl; a stratégia és a valódi költség utánuk jön. */}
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

          {activeDebtsWithPayoff.length > 0 ? (
            <DebtsStrategySection
              walletId={activeWalletId}
              debtsSettings={debtsSettings}
              debtsWithPayoff={activeDebtsWithPayoff}
              aiDebtPlan={aiDebtPlan}
              onAiPlanChange={setAiDebtPlan}
              farthestPayoff={summary.farthestPayoff}
              totalInterestRemaining={summary.totalInterestRemaining}
            />
          ) : null}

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
        open={historyDebtFresh !== null}
        debt={historyDebtFresh}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        canEdit={!isReader}
        suspectedDuplicates={
          historyDebtFresh
            ? suspectedDuplicates.filter((row) => row.debtId === historyDebtFresh.id)
            : []
        }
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
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onClose={() => setPayDebt(null)}
        onPaid={handlePaid}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
