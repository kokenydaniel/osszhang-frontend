'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PageHeader, MetricStrip } from '@/components/design';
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

  const ledgerAccount = ledgerAccountId !== null ? data.getAccountById(ledgerAccountId) : null;
  const pageReady = data.activeWalletId !== null && !data.loading;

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
    <div className="flex flex-col gap-5 sm:gap-7 w-full max-w-[1320px] mx-auto pb-24 lg:pb-0">
      <PageHeader
        breadcrumbs={[{ label: 'Megtakarítások' }, { label: 'Széf' }]}
        title="Megtakarítások · Széf"
        description="Számlák, megtakarítási célok és vagyon — kasszánként."
        meta={<WalletSwitcher />}
        actions={
          !data.isReader ? (
            <Button size="sm" className="min-h-11 px-4 sm:min-h-8" onClick={() => openNewAsset()}>
              <Plus size={13} /> Új
            </Button>
          ) : undefined
        }
      />

      {!pageReady ? (
        <SavingsPageSkeleton />
      ) : (
        <>
          {/* Mobile: 2-column denser KPI grid (shared MetricStrip defaults to 1 column). */}
          <div className="[&>*]:grid-cols-2 [&>*]:gap-2.5 sm:[&>*]:gap-3 lg:[&>*]:grid-cols-4 [&>*>*]:p-3 sm:[&>*>*]:p-4">
            <MetricStrip items={data.savingsMetrics} columns={4} variant="separated" />
            {data.investments.length > 0 &&
            data.savingsMetrics.some((m) => m.label === 'Befektetési arány' && m.value === '0%') ? (
              <p className="mt-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-xs leading-relaxed text-foreground/80">
                A befektetési arány azért 0%, mert csak az összesítőbe számító befektetések
                számítanak bele. A kártyákon kikapcsolt („nem számít az összesítőbe”) tételek
                kimaradnak az arányból is — az egyenlegük a kártyán ettől még látható.
              </p>
            ) : null}
          </div>
          <SavingsAccountsSection
            personalAccounts={data.personalAccounts}
            wifeAccounts={data.wifeAccounts}
            separateOwner={data.separateOwner}
            sumDisplayPersonalAccounts={data.sumDisplayPersonalAccounts}
            sumDisplayWifeAccounts={data.sumDisplayWifeAccounts}
            onAddAccount={data.isReader ? undefined : () => openNewAsset('account')}
            {...accountCardProps}
          />
          <SavingsGoalsSection
            goals={data.goals}
            sumDisplayGoals={data.sumDisplayGoals}
            onAddGoal={data.isReader ? undefined : () => openNewAsset('goal')}
            {...goalCardProps}
          />
          <SavingsTaxPanel
            accounts={data.savings}
            exchangeRates={exchangeRates}
            isReader={data.isReader}
            onChanged={data.refresh}
          />
          <SavingsRealReturnPanel investments={data.investments} />
          <SavingsAnnualPanel
            accounts={data.savings}
            exchangeRates={exchangeRates}
            year={data.selectedYear}
          />
          <SavingsInvestmentsSection
            investments={data.investments}
            sumDisplayAllInvestments={data.sumDisplayAllInvestments}
            onAddInvestment={data.isReader ? undefined : () => openNewAsset('investment')}
            {...investmentCardProps}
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
