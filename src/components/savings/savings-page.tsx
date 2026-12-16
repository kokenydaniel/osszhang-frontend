'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/design';
import { Plus } from 'lucide-react';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useSavingsPageData } from '@/hooks/useSavingsPageData';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { canEditHousehold } from '@/utils/household-role';
import type { Investment } from '@/types';
import { NewAssetModal } from './new-asset-modal';
import { SavingsInvestmentEditModal } from './savings-investment-edit-modal';
import { SavingsAccountsSection } from './savings-accounts-section';
import { SavingsGoalsSection } from './savings-goals-section';
import { SavingsInvestmentsSection } from './savings-investments-section';
import { SavingsLedgerModal } from './savings-ledger-modal';
import { SavingsPageSkeleton } from './savings-page-skeleton';
import { SavingsTaxPanel } from './savings-tax-panel';
import { SavingsRealReturnPanel } from './savings-real-return-panel';
import { SavingsAnnualPanel } from './savings-annual-panel';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { computeAnnualSetAside, computeSavingsHeroTotal } from '@/calculations/savings-insights';
import { SavingsOverview } from './savings-overview';
import { savingsClient, type InflationRate } from '@/lib/api-client';
import { DEFAULT_INFLATION_ASSUMPTION_PERCENT } from '@/config/finance-insights';

type AssetKind = 'account' | 'goal' | 'investment';

export function SavingsPage() {
  const data = useSavingsPageData();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const { pending: assetSaving, run: runAssetSave } = useAsyncAction();

  const [newAssetOpen, setNewAssetOpen] = useState(false);
  const [newAssetKind, setNewAssetKind] = useState<AssetKind>('account');
  const [ledgerAccountId, setLedgerAccountId] = useState<number | null>(null);
  const [editingInvestment, setEditingInvestment] = useState<Investment | null>(null);
  // KSH inflation, fetched once for the whole page; manual override wins,
  // and when KSH is unreachable the labelled default is the fallback.
  const [kshInflation, setKshInflation] = useState<InflationRate | null>(null);
  const [inflationLoaded, setInflationLoaded] = useState(false);
  const [manualInflation, setManualInflation] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void savingsClient.getInflation().then((rate) => {
      if (cancelled) return;
      setKshInflation(rate);
      setInflationLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const inflationPercent =
    manualInflation ??
    kshInflation?.yearOverYearPercent ??
    DEFAULT_INFLATION_ASSUMPTION_PERCENT;

  const ledgerAccount = ledgerAccountId !== null ? data.getAccountById(ledgerAccountId) : null;
  const heroTotal = useMemo(
    () =>
      computeSavingsHeroTotal({
        accounts: data.savings,
        investments: data.investments,
        exchangeRates,
      }),
    [data.savings, data.investments, exchangeRates],
  );
  const annual = useMemo(
    () => computeAnnualSetAside(data.savings, data.selectedYear, exchangeRates),
    [data.savings, data.selectedYear, exchangeRates],
  );
  const pageReady = data.activeWalletId !== null && !data.loading;
  const hasExcludedAccounts = data.savings.some((account) => account.count_in_savings === false);
  const investmentRatioExcludedNote =
    data.investments.some((inv) => inv.countInSavings === false) &&
    heroTotal.countedInvestmentCount === 0;

  const showExcluded = () => {
    const targetId = data.accounts.some((account) => account.count_in_savings === false)
      ? 'savings-accounts'
      : data.goals.some((goal) => goal.count_in_savings === false)
        ? 'savings-goals'
        : 'savings-investments';
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openNewAsset = (kind: AssetKind = 'account') => {
    if (!canEditHousehold(data.user)) return;
    setNewAssetKind(kind);
    setNewAssetOpen(true);
  };

  const accountCardProps = {
    convertToHUF: data.convertToHUF,
    formatCurrencyAmount: data.formatCurrencyAmount,
    updateSavingsAccount: data.updateSavingsAccount,
    deleteSavingsAccount: async (id: number) => {
      try {
        await data.deleteSavingsAccount(id);
        addNotification('Számla törölve.', 'success');
      } catch {
        addNotification('A törlés nem sikerült.', 'error');
      }
    },
    requestDelete,
    onOpenLedger: setLedgerAccountId,
    isReader: data.isReader,
  };

  const goalCardProps = {
    updateSavingsAccount: data.updateSavingsAccount,
    deleteSavingsAccount: accountCardProps.deleteSavingsAccount,
    requestDelete,
    onOpenLedger: setLedgerAccountId,
    isReader: data.isReader,
    selectedMonth: data.selectedMonth,
    selectedYear: data.selectedYear,
  };

  const investmentCardProps = {
    getInvestmentValue: data.getInvestmentValue,
    updateInvestment: data.updateInvestment,
    deleteInvestment: async (id: number) => {
      try {
        await data.deleteInvestment(id);
        addNotification('Befektetés törölve.', 'success');
      } catch {
        addNotification('A törlés nem sikerült.', 'error');
      }
    },
    requestDelete,
    onEditInvestment: (inv: Investment) => setEditingInvestment(inv),
    isReader: data.isReader,
  };

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 pb-24 max-lg:px-0.5 max-sm:gap-3 lg:pb-0">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek' }, { label: 'Megtakarítások' }, { label: 'Széf' }]}
        title="Megtakarítások"
        description="Mennyi van összesen és miből, számlák, célok, befektetések, adó és reálhozam — kasszánként."
        meta={<WalletSwitcher />}
        actions={
          !data.isReader ? (
            <Button size="sm" className="min-h-11 w-full px-4 sm:min-h-8 sm:w-auto" onClick={() => openNewAsset()}>
              <Plus size={13} /> Új
            </Button>
          ) : undefined
        }
      />

      {!pageReady ? (
        <SavingsPageSkeleton />
      ) : (
        <>
          <SavingsOverview
            heroTotal={heroTotal}
            annual={annual}
            year={data.selectedYear}
            emergency={data.emergency}
            separateOwner={data.separateOwner}
            sumPersonal={data.sumPersonal}
            sumSeparateOwner={data.sumSeparateOwner}
            investmentRatioExcludedNote={investmentRatioExcludedNote}
            inflationPercent={inflationPercent}
            isReader={data.isReader}
            onAddGoal={() => openNewAsset('goal')}
            onShowExcluded={showExcluded}
          />

          <SavingsAccountsSection
            personalAccounts={data.personalAccounts}
            separateOwnerAccounts={data.separateOwnerAccounts}
            separateOwner={data.separateOwner}
            countedTotalHuf={heroTotal.accountsHuf}
            onAddAccount={data.isReader ? undefined : () => openNewAsset('account')}
            {...accountCardProps}
          />
          <SavingsGoalsSection
            goals={data.goals}
            inflationPercent={inflationPercent}
            countedTotalHuf={heroTotal.goalsHuf}
            convertToHUF={data.convertToHUF}
            onAddGoal={data.isReader ? undefined : () => openNewAsset('goal')}
            {...goalCardProps}
          />
          <SavingsInvestmentsSection
            investments={data.investments}
            countedTotalHuf={heroTotal.investmentsHuf}
            onAddInvestment={data.isReader ? undefined : () => openNewAsset('investment')}
            {...investmentCardProps}
          />

          <div className="grid items-start gap-4 max-sm:gap-3 xl:grid-cols-2">
            <SavingsTaxPanel
              accounts={data.savings}
              exchangeRates={exchangeRates}
              isReader={data.isReader}
              onChanged={data.refresh}
            />
            <SavingsRealReturnPanel
              investments={data.investments}
              inflationPercent={inflationPercent}
              kshInflation={kshInflation}
              inflationLoaded={inflationLoaded}
              manualInflation={manualInflation}
              onManualInflationChange={setManualInflation}
            />
          </div>

          <SavingsAnnualPanel
            accounts={data.savings}
            exchangeRates={exchangeRates}
            year={data.selectedYear}
            annual={annual}
            hasExcludedAccounts={hasExcludedAccounts}
          />
        </>
      )}

      <SavingsInvestmentEditModal
        investment={editingInvestment}
        savingsSettings={data.savingsSettings}
        onClose={() => setEditingInvestment(null)}
        saving={assetSaving}
        onSave={async (id, payload) => {
          await runAssetSave(async () => {
            await data.updateInvestment(id, payload);
            addNotification('Befektetés frissítve.', 'success');
            setEditingInvestment(null);
          });
        }}
      />

      <NewAssetModal
        isOpen={newAssetOpen}
        onClose={() => setNewAssetOpen(false)}
        initialKind={newAssetKind}
        savingsSettings={data.savingsSettings}
        saving={assetSaving}
        onAddSavingsAccount={async (payload) => {
          await runAssetSave(async () => {
            await data.addSavingsAccount({ ...payload, walletId: data.activeWalletId });
            addNotification(payload.type === 'goal' ? 'Cél létrehozva.' : 'Számla létrehozva.', 'success');
          });
        }}
        onAddInvestment={async (inv) => {
          await runAssetSave(async () => {
            await data.addInvestment(inv);
            addNotification('Befektetés létrehozva.', 'success');
          });
        }}
      />

      <SavingsLedgerModal
        open={ledgerAccountId !== null}
        account={ledgerAccount}
        isReader={data.isReader}
        formatCurrencyAmount={data.formatCurrencyAmount}
        onClose={() => setLedgerAccountId(null)}
        onSave={async (savingsId, entry, editingId) => {
          try {
            await data.saveLedgerEntry(savingsId, entry, editingId);
            addNotification(editingId ? 'Mozgás frissítve.' : 'Mozgás rögzítve.', 'success');
          } catch {
            addNotification('A mentés nem sikerült.', 'error');
            throw new Error();
          }
        }}
        onDeleteEntry={async (savingsId, entryId) => {
          try {
            await data.deleteLedgerEntry(savingsId, entryId);
            addNotification('Mozgás törölve.', 'success');
          } catch {
            addNotification('A törlés nem sikerült.', 'error');
          }
        }}
        requestDelete={requestDelete}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
